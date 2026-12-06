# ZOON Track A15-I43 — AST Persistence Callsite Census Tooling

**Status:** AST census tooling committed; census execution pending a real Node/package environment  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline:** `adf203f83c38da36575cebc86a22f6737ae44de3`

## 1. Objective

Provide a repeatable TypeScript-compiler-API scan for persistence-related imports and callsites before removing the false `prisma` alias, consolidating client factories, or installing Prisma.

## 2. Changes committed

### Scanner

Added `scripts/audit-zoon-persistence-callsites.cjs`.

The scanner:
- walks JavaScript/TypeScript source files recursively;
- excludes dependency/build/generated directories (`node_modules`, `.git`, `.next`, `dist`, `build`, `coverage`, `.turbo`);
- parses source with the TypeScript compiler API;
- records static imports/re-exports (including default, named, aliased, and namespace bindings) and dynamic/CommonJS imports for Prisma, Supabase, PostgreSQL, and common persistence libraries;
- records calls through identifiers named `prisma`, `db`, `supabase`, and `supabaseAdmin`;
- records Prisma-like property references, database client construction, and persistence-related `as any` casts;
- emits a machine-readable inventory to `reports/zoon-persistence-census.json`;
- prints file count, finding counts, parser errors, and SHA-256 of the output.

### Command

Added to root `package.json`:

```bash
npm run audit:zoon-persistence
```

The scanner uses the repository's existing TypeScript devDependency; no new dependency was added.

## 3. Important limitations

- **The scanner has not been executed in this environment.** Therefore there are no verified finding counts, no generated JSON inventory, and no claim that the scanner passes.
- The current implementation is a first AST inventory, not a full semantic/type-aware dataflow analysis. It cannot reliably resolve every imported alias, re-export chain, dependency-injected client, wrapper, dynamic module path, or computed property.
- It scans JavaScript/TypeScript-family source files in the working tree, not SQL migrations or arbitrary external deployment configuration.
- Findings require human review to distinguish actual database calls from similarly named local variables and to classify tenant ownership, read/write effects, and authorization evidence.
- A successful run requires the repository's Node environment with TypeScript installed. The current ChatGPT GitHub editing environment did not execute the project Node toolchain.

## 4. How to run and verify

From the repository root on the approved Track A branch:

1. Ensure the selected package manager has installed the existing dependencies.
2. Run `npm run audit:zoon-persistence`.
3. Confirm the command exits with code 0 and reports zero parser/read errors.
4. Inspect `reports/zoon-persistence-census.json`; do not treat raw counts as security conclusions.
5. Review all Prisma/Supabase/Postgres findings and classify each as read, write, transaction, client construction, or import-only.
6. Compare the JSON inventory against the existing boundary guard and route/worker/server-action/desktop audits.
7. Commit the generated inventory only after review; it is not generated or committed by this change.

If TypeScript is unavailable, the command should fail clearly at module loading; do not install a new parser package just for this step without reviewing package-manager and lockfile policy.

## 5. Next implementation gate

After a successful run and review:
- create a complete importer map for `prisma` from `src/lib/supabase.ts`;
- identify all consumers of `src/lib/prisma.ts` and `src/lib/db.ts`;
- identify the real Supabase client type at each consumer;
- classify each model/table and owner/tenant predicate;
- only then deprecate or remove the false alias and consolidate duplicate factories.

No Prisma dependency installation or `schema.prisma` creation is justified until the independent Zoon schema and reproducible package-manager environment are ready.

## 6. Follow-up refinement\n\nAfter initial creation, the scanner was refined to include default import bindings as well as named/aliased and namespace bindings. This improves the importer map but does not make the scan type-aware or exhaustive. The refinement was committed separately; the scanner remains unexecuted.\n\n## 7. Explicit non-actions

- No tests, scanner execution, TypeScript check, lint, build, or workflow was run.
- No JSON inventory was generated.
- No Prisma or other dependency was added.
- No lockfile was created or changed.
- No runtime persistence client or database route was changed.
- No SQL, database, Supabase project, environment, secret, credential, or connection was changed.
- No merge or deployment occurred.

## 8. Next step

A15-I44 should review the AST scanner output after the user runs it in the local Node environment, or after an approved execution environment becomes available. The next safe code change is a narrowly scoped alias deprecation only after every importer is enumerated and a testable replacement is in place.
