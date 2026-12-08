# ZOON DEV-DB-01 — Artifact Identity & Immutable Release DDL Design v1

**Status:** Proposed physical design; NOT an applied migration  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Design baseline:** `22e13734f6f5aa3480b4fa3633f0f9afe70162f1`  
**Target database:** Independent ZOON Supabase project only  
**Scope:** `developer.artifacts` and `developer.artifact_releases`  
**No production/live database changes are performed by this document.**

## 1. Decision

DEV-DB-01 creates only the stable developer artifact identity and its immutable signed releases.

- The Developer Organization owns an Artifact.
- A Project is optional origin/provenance, not the artifact's owner and not the ultimate access boundary.
- A single Artifact may be referenced from multiple projects of the same organization later through an explicit project-artifact relation; do not duplicate the Artifact to reuse it.
- A Release is a signed, immutable snapshot. Draft editing/build attempts are not release rows; a row is inserted only after a complete manifest/package has been built and signed.
- Certification and distribution listing are separate platform-owned records and are not included in DEV-DB-01.
- Customer installation, configuration, acceptance and Connect grants are not included in DEV-DB-01.
- No `latest_release_id` mutable pointer is stored. A release selection always resolves to an exact release ID and digest.
- No customer tenant, credential, connector installation or grant identifier is allowed in developer-owned manifests.

## 2. Verified live prerequisites

Read-only inspection of the independent ZOON database confirmed:

- `identity.organizations(id)` is the organization primary key.
- `identity.organizations.organization_type` allows `FREELANCER`, `DEVELOPER_COMPANY`, `CUSTOMER`, `PLATFORM`.
- `identity.projects` has `UNIQUE (id, organization_id)`.
- `identity.organization_memberships` has `UNIQUE (id, organization_id)`.
- `identity.project_memberships` already uses composite foreign keys to prove that the project and membership belong to the same organization.
- RLS is enabled on identity organization/project/membership tables, but there are no policies on the four inspected tables. The database is not yet an operational membership authorization service.
- The live database currently has zero organizations and zero projects.

The migration therefore adds a unique referenced key on `identity.organizations(id, organization_type)` and uses composite foreign keys. This prevents a customer/platform organization from being recorded as the developer owner and prevents changing an organization type while it owns artifacts.

## 3. Logical data model

```text
identity.organizations
   | (id, organization_type)
   +-------------------------------+
                                   |
                                   v
                         developer.artifacts
                         - owner organization
                         - optional origin project
                         - stable slug / kind
                                   |
                                   | 1:N
                                   v
                       developer.artifact_releases
                       - immutable version
                       - canonical manifest
                       - manifest/package digests
                       - signature + key ID
                       - package storage key
```

### 3.1 Artifact kinds

The top-level kinds are deliberately small:

- `COMPONENT`: Agent, Skill, Tool, Handler, Workflow, Swarm, Connector Adapter, reusable Knowledge Package, and future engineering component types. The subtype belongs in a typed release spec in DEV-DB-02.
- `CAPABILITY`: reusable business-facing capability contract.
- `DIGITAL_EMPLOYEE`: commercial job/product identity and composition.

Do not create separate top-level Artifact tables for Agent, Skill, Tool, Workflow, Swarm and Digital Employee. They share ownership, lifecycle, release and distribution invariants. Typed specs will enforce subtype contracts in DEV-DB-02.

### 3.2 Artifact fields

| Field | Purpose |
|---|---|
| `id` | Stable UUID identity |
| `owner_organization_id` | Developer org/Freelancer owner |
| `owner_organization_type` | Redundant constrained discriminator to enforce allowed owner type via composite FK |
| `origin_project_id` | Optional origin project; required for PROJECT visibility, otherwise optional provenance |
| `visibility_scope` | ORGANIZATION or PROJECT; determines the membership/permission scope for reads and writes |
| `artifact_kind` | COMPONENT / CAPABILITY / DIGITAL_EMPLOYEE |
| `slug` | Stable normalized developer-facing key |
| `display_name`, `description` | Mutable descriptive metadata, not release content |
| `lifecycle_state` | DRAFT / ACTIVE / DEPRECATED / ARCHIVED |
| `created_by_user_id` | Canonical identity user who created it |
| timestamps | Creation/update chronology |

No version field belongs on `artifacts`. Versions belong exclusively to `artifact_releases`.

### 3.3 Release fields

| Field | Purpose |
|---|---|
| `id` | Exact immutable release identity |
| `artifact_id`, `artifact_kind` | Parent identity and typed-kind integrity |
| `release_sequence` | Monotonic per-artifact sequence |
| `version` | SemVer display/version identity, unique per artifact |
| `manifest_schema_version` | Contract schema version |
| `manifest_json` | Canonicalized release manifest |
| `manifest_digest` | SHA-256 digest as 32-byte `bytea` |
| `package_digest` | SHA-256 digest of immutable package bytes |
| `package_storage_key` | Opaque private object-storage key; never a public URL |
| `signature_algorithm`, `signing_key_id`, `signature` | Publisher signature metadata |
| `source_revision` | Optional immutable source commit/revision |
| `build_provenance_json` | Reproducibility/build metadata, not secrets |
| `runtime_compatibility_json` | Runtime compatibility declaration |
| `created_by_user_id`, `created_at` | Release creator and creation chronology |

No mutable `release_status`, `updated_at` or `latest` flag is stored on a release. Certification, listing, revocation and channel selection are separate platform-owned records. A failed build is a build attempt, not a release row.

## 4. Digest and signature contract

Before any release row is inserted:

1. Validate the manifest against a versioned JSON Schema.
2. Canonicalize the manifest using RFC 8785 JSON Canonicalization Scheme (JCS).
3. Compute SHA-256 over the canonical manifest bytes.
4. Build a deterministic package and compute SHA-256 over the exact package bytes.
5. Store the package in private immutable/object-versioned storage; database stores only an opaque storage key.
6. Sign a domain-separated payload using an approved Ed25519 signing key held by a protected server-side key provider, never a browser or developer-supplied private key.

Proposed signed payload (binary encoding must be specified exactly in the publisher contract):

`ZOON-ARTIFACT-RELEASE-V1 || artifact_id || release_id || version || manifest_digest || package_digest`

The signature must be verified before insert and again during platform certification/download verification. Signature is not certification. The `signing_key_id` resolves to a platform-controlled public-key record in a later trust/key-registry task. Key rotation and revocation policy must be approved before the publisher service is enabled.

The database stores digest bytes and signature bytes. API serializers may expose lowercase hex/base64 encodings; do not store multiple textual encodings as competing sources of truth.

## 5. Proposed SQL shape — review draft only

The following is a design draft for review, **not a migration file and not to be applied as-is**. It intentionally withholds all table privileges from browser roles and `service_role` until the dedicated Developer runtime credential/role and RLS actor-context model are designed. Existing migration 002 grants default `service_role` privileges in the `developer` schema, so explicit revocation is required for these tables.

```sql
begin;

-- Required as a referenced composite key for the owner-type FK.
create unique index uq_identity_organizations_id_type
  on identity.organizations (id, organization_type);

create table developer.artifacts (
  id uuid primary key default gen_random_uuid(),

  owner_organization_id uuid not null,
  owner_organization_type text not null
    check (owner_organization_type in ('FREELANCER', 'DEVELOPER_COMPANY')),

  -- Required when visibility_scope is PROJECT; optional provenance for ORGANIZATION scope.
  origin_project_id uuid,

  visibility_scope text not null default 'ORGANIZATION'
    check (visibility_scope in ('ORGANIZATION', 'PROJECT')),

  artifact_kind text not null
    check (artifact_kind in ('COMPONENT', 'CAPABILITY', 'DIGITAL_EMPLOYEE')),

  slug text not null
    check (
      slug = lower(slug)
      and slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$'
      and length(slug) <= 100
    ),

  display_name text not null
    check (length(btrim(display_name)) between 1 and 160),

  description text
    check (description is null or length(description) <= 10000),

  lifecycle_state text not null default 'DRAFT'
    check (lifecycle_state in ('DRAFT', 'ACTIVE', 'DEPRECATED', 'ARCHIVED')),

  created_by_user_id uuid not null
    references identity.users(id) on delete restrict,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint ck_artifact_project_visibility
    check (visibility_scope <> 'PROJECT' or origin_project_id is not null),

  constraint fk_artifact_owner_org_type
    foreign key (owner_organization_id, owner_organization_type)
    references identity.organizations(id, organization_type)
    on update restrict on delete restrict,

  constraint fk_artifact_origin_project_same_org
    foreign key (origin_project_id, owner_organization_id)
    references identity.projects(id, organization_id)
    on update restrict on delete restrict,

  constraint uq_artifact_id_kind unique (id, artifact_kind)
);

create unique index uq_artifact_owner_kind_slug
  on developer.artifacts (owner_organization_id, artifact_kind, slug);

create index ix_artifacts_owner_state_created
  on developer.artifacts (owner_organization_id, lifecycle_state, created_at desc);

create index ix_artifacts_origin_project
  on developer.artifacts (owner_organization_id, origin_project_id)
  where origin_project_id is not null;

-- Artifact identity and provenance are stable. Descriptive metadata and
-- lifecycle may change; ownership, kind, slug and origin do not.
create function internal.guard_artifact_identity_fields()
returns trigger
language plpgsql
set search_path = pg_catalog
as $
begin
  if new.owner_organization_id is distinct from old.owner_organization_id
     or new.owner_organization_type is distinct from old.owner_organization_type
     or new.origin_project_id is distinct from old.origin_project_id
     or new.visibility_scope is distinct from old.visibility_scope
     or new.artifact_kind is distinct from old.artifact_kind
     or new.slug is distinct from old.slug
     or new.created_by_user_id is distinct from old.created_by_user_id
     or new.created_at is distinct from old.created_at then
    raise exception 'ZOON_ARTIFACT_IDENTITY_IMMUTABLE'
      using errcode = '55000';
  end if;
  return new;
end;
$;

revoke all on function internal.guard_artifact_identity_fields()
  from public, anon, authenticated, service_role;

create trigger trg_artifact_identity_fields_immutable
before update on developer.artifacts
for each row execute function internal.guard_artifact_identity_fields();

create table developer.artifact_releases (
  id uuid primary key default gen_random_uuid(),

  artifact_id uuid not null,
  artifact_kind text not null
    check (artifact_kind in ('COMPONENT', 'CAPABILITY', 'DIGITAL_EMPLOYEE')),

  release_sequence bigint not null
    check (release_sequence > 0),

  version text not null
    check (
      version ~ '^(0|[1-9][0-9]*)[.](0|[1-9][0-9]*)[.](0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?([+][0-9A-Za-z.-]+)?$'
      and length(version) <= 128
    ),

  manifest_schema_version text not null
    check (length(btrim(manifest_schema_version)) between 1 and 64),

  manifest_json jsonb not null
    check (jsonb_typeof(manifest_json) = 'object'),

  manifest_digest bytea not null
    check (octet_length(manifest_digest) = 32),

  package_digest bytea not null
    check (octet_length(package_digest) = 32),

  package_storage_key text not null
    check (
      length(btrim(package_storage_key)) between 1 and 1024
      and package_storage_key !~ '^[A-Za-z][A-Za-z0-9+.-]*://'
    ),

  signature_algorithm text not null
    check (signature_algorithm = 'Ed25519'),

  signing_key_id text not null
    check (length(btrim(signing_key_id)) between 1 and 128),

  signature bytea not null
    check (octet_length(signature) = 64),

  source_revision text
    check (source_revision is null or length(source_revision) <= 256),

  build_provenance_json jsonb not null default '{}'::jsonb
    check (jsonb_typeof(build_provenance_json) = 'object'),

  runtime_compatibility_json jsonb not null default '{}'::jsonb
    check (jsonb_typeof(runtime_compatibility_json) = 'object'),

  created_by_user_id uuid not null
    references identity.users(id) on delete restrict,

  created_at timestamptz not null default now(),

  constraint fk_release_artifact_kind
    foreign key (artifact_id, artifact_kind)
    references developer.artifacts(id, artifact_kind)
    on update restrict on delete restrict,

  constraint uq_release_artifact_version unique (artifact_id, version),
  constraint uq_release_artifact_sequence unique (artifact_id, release_sequence),
  constraint uq_release_id_artifact unique (id, artifact_id)
);

create index ix_artifact_releases_artifact_created
  on developer.artifact_releases (artifact_id, created_at desc);

create index ix_artifact_releases_kind_created
  on developer.artifact_releases (artifact_kind, created_at desc);

-- A release is append-only. Corrections/revocation are represented by new
-- releases or separate platform certification/listing records.
create function internal.reject_immutable_release_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'ZOON_RELEASE_IMMUTABLE'
    using errcode = '55000';
end;
$$;

revoke all on function internal.reject_immutable_release_mutation()
  from public, anon, authenticated, service_role;

create trigger trg_artifact_releases_immutable
before update or delete on developer.artifact_releases
for each row execute function internal.reject_immutable_release_mutation();

alter table developer.artifacts enable row level security;
alter table developer.artifact_releases enable row level security;

revoke all on table developer.artifacts, developer.artifact_releases
  from public, anon, authenticated, service_role;

commit;
```

### Important SQL review notes

- The composite FK to `identity.projects(id, organization_id)` uses PostgreSQL's default `MATCH SIMPLE`; when `origin_project_id` is NULL the FK is not checked, while a non-null project must belong to the same owner organization.
- The composite organization/type FK makes `owner_organization_type` a constrained discriminator. It prevents Customer/Platform ownership and prevents changing the owning organization type while artifacts exist.
- The SQL above does not yet enforce that `created_by_user_id` is an active member of the owner organization/project. That is a trusted server authorization requirement and will be implemented with the membership/permission runtime; the FK only proves the user exists.
- RLS is enabled but no policies or runtime grants are created in this slice. This is intentionally fail-closed. Do not grant `service_role` table access as a shortcut: it bypasses RLS.
- The artifact identity trigger prevents changing ownership, kind, slug, origin project and creation provenance after creation while allowing authorized metadata/lifecycle updates. The release trigger protects release rows from accidental privileged mutation. Runtime roles will also have no UPDATE/DELETE privileges on releases. A privileged migration operator can still alter schema/triggers; that is controlled operational access.
- The SQL assumes the private package store has immutable object/version semantics. A mutable storage key would undermine release immutability even if the database row cannot change.
- PostgreSQL regex is a structural SemVer guard only. The TypeScript publisher must use a complete SemVer 2.0 parser, including prerelease numeric identifier rules.
- The SQL intentionally does not add typed specs, dependencies, certification, listing, installation, credentials, or customer tables. Those belong to subsequent migrations and owner domains.

## 6. RLS and privilege design gate

| Principal | DEV-DB-01 access |
|---|---|
| `PUBLIC`, `anon`, `authenticated` | No schema/table access |
| `service_role` | No table privileges; do not use as Developer authorization |
| `postgres` / migration operator | DDL and controlled maintenance only |
| Future Developer runtime principal | Not created or granted yet; must be server-only and subject-bound |

Before APIs are connected, a separate runtime access design must define:
- how the server derives the canonical user from verified Auth;
- how active organization and optional project membership are resolved;
- how a trusted transaction context is bound to the DB session;
- what dedicated role/credential can query or mutate each table;
- which RLS policies enforce owner organization scope and how identity membership is checked without exposing identity tables;
- how cross-org, cross-project, suspended org, revoked membership and stale context tests are enforced.

A client-provided `owner_organization_id`, `project_id` or `created_by_user_id` is never authorization evidence. The service derives owner and actor from trusted context.

## 7. Required tests before migration approval

### Constraints / data integrity
- Valid Freelancer-owned artifact inserts.
- Valid Developer Enterprise-owned artifact inserts.
- Customer and Platform organization types rejected by owner composite FK/check.
- Non-existent organization rejected.
- Project from same owner organization accepted.
- Project from another organization rejected.
- PROJECT visibility without origin project rejected.
- ORGANIZATION visibility is readable only by authorized active organization members.
- PROJECT visibility is readable only by authorized active members of the owning organization and that project.
- Null origin project accepted.
- Duplicate slug for same org + kind rejected; same slug across different orgs or kinds accepted.
- Invalid slug, kind, state, empty display name rejected.
- Artifact owner, owner type, kind, slug, origin project, creator and created_at immutable after creation by trigger and restricted update grants; descriptive metadata/lifecycle remain mutable under authorization.
- Release with wrong artifact kind rejected.
- Duplicate version or release sequence per artifact rejected.
- Invalid SemVer structure rejected; full SemVer validation tested in publisher unit tests.
- Manifest must be JSON object.
- Digests must be exactly 32 bytes; Ed25519 signature exactly 64 bytes.
- Public URL in package storage key rejected.
- Release UPDATE and DELETE rejected by trigger.
- FK prevents deleting an artifact with releases.

### Authorization / isolation
- User from Organization A cannot read/write Organization B artifacts.
- Project member cannot create artifact for a different organization.
- Org member without publish permission cannot create a release.
- Revoked/suspended membership denied immediately.
- Customer organization cannot create Developer artifacts.
- Browser roles and service_role cannot access these tables under this migration's grants.
- Future Developer runtime role cannot bypass org scope by changing request body IDs.
- Tests cover both SQL/RLS layer and server repository layer; application-only tests are insufficient.

### Release integrity
- Manifest canonicalization produces stable digest independent of JSON key order.
- Package digest is computed over exact stored bytes.
- Signature verifies only for the exact artifact/release/version/digest tuple.
- A modified manifest, package or release ID invalidates signature verification.
- A signing key that is revoked/unknown fails admission/certification.
- Rebuild with same version but different content is rejected; correction requires a new version/release.

## 8. Open decisions that block final migration approval

1. **Signing-key semantics and provider:** design decision recorded in `docs/ZOON_RELEASE_SIGNING_AND_PACKAGE_STORAGE_POLICY_V1.md`: ZOON Publisher Attestation, server-only environment-secret adapter for development, KMS/HSM adapter later, platform public-key registry and rotation. Actual key generation/configuration and registry migration remain later work.
2. **Private package storage:** design decision recorded: private bucket in independent ZOON Supabase project, content-addressed create-only uploads and digest verification. Bucket creation, storage policies and quota/retention review remain separate implementation work.
3. **Developer runtime database principal:** still OPEN and blocks runtime access. Detailed design is now in `docs/ZOON_DEVELOPER_RUNTIME_DB_ACCESS_AND_RLS_DESIGN_V1.md`; it requires a narrow server-only credential, transaction-local verified actor context, and RLS membership/permission checks. Migration 006 is only an identity reader proposal and does not solve Developer write authorization.
4. **Artifact ownership transfer:** v1 prohibits direct owner mutation. If future transfer is required, implement a separately authorized, dual-party, audited ownership-transfer workflow; do not add an owner update endpoint.
5. **Project reuse model:** v1 stores optional origin project only. If projects need explicit shared access, add a separate project-artifact binding table in a later migration rather than redefining ownership.

## 9. Acceptance and current status

- [x] Live FK pattern validated read-only.
- [x] Organization ownership and optional project provenance decided.
- [x] Artifact kinds and release identity separated.
- [x] Release immutability, digest/signature and private package reference contract defined.
- [x] Initial DDL shape drafted for review.
- [x] Signing semantics, provider abstraction and key lifecycle policy designed.
- [x] Private package storage target and integrity contract selected.
- [ ] Public-key registry migration, actual key configuration and private bucket/policies implemented under separate approval.
- [ ] Dedicated Developer runtime principal and RLS actor-context policies approved and implemented.
- [ ] Migration SQL converted from proposal to versioned migration after review.
- [ ] Explicit approval to apply on independent ZOON database.

**No database tables were created, no migration was applied, no data was inserted, and no live permissions were changed during this design step.**
