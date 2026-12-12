# Zoon UI Preview Mode — V1

Date: 2026-12-13

## Purpose

Provide a public, read-only visual entry point while the platform owner's Zoon Auth access and transactional email delivery are being restored. Preview availability must not weaken the production authentication or authorization boundaries.

## Route

- `/preview` — static product overview and module map.
- `/sign-in` — unchanged authenticated entry point.
- Existing Mother Core operational routes remain protected by their existing server-side authorization checks.

## Security contract

The preview page:
- Uses only hard-coded presentation copy and explicitly non-operational placeholders.
- Must not fetch user, organization, role, audit, approval, agent, or other operational data.
- Must not call platform APIs or Supabase clients.
- Must not render real user identifiers, emails, organization records, secrets, or operational counts.
- Must not offer controls that create, update, approve, publish, deploy, execute, or revoke anything.
- Must visibly identify itself as a preview and explain that its content is static.

The preview route is not an authenticated session, a demo tenant, a test account, or an authorization bypass.

## Return to normal operation

When the user explicitly confirms that Zoon sign-in succeeded, resume the normal authenticated workflow. Do not infer successful authentication from a visit to the preview route.

## Scope and verification

Initial implementation adds `src/app/preview/page.tsx` only. Local verification is still required:
- `npx eslint src/app/preview/page.tsx`
- `npm run build` or the project's applicable typecheck/build checks.
- Open `http://localhost:3000/preview` in a signed-out browser.
- Confirm the page renders without network requests to `/api/*`, Supabase, or protected Mother Core routes.
- Confirm direct access to `/mother-core/users` and `/mother-core/organizations` remains unauthorized when signed out.

## Status

Implemented on the feature branch; awaiting local pull and verification. No Supabase, database, policy, grant, or deployment changes were made.
