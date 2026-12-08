# B3-01E — Local Developer Repository Project-Bound Writes

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** CODE + TEST COMMITTED — local execution evidence pending.

## Current state

`LocalDeveloperRepository.saveAgent`, `saveWorkflow`, `saveSkill`, and `saveSwarm` searched for the requested project but silently fell back to `workspace.projects[0]` when it was missing.

This behavior could place a component in a different project than the caller selected. It is especially dangerous during project switching or when a stale project ID remains in UI state.

The repository is a local/demo persistence adapter backed by memory and browser localStorage. It is not a canonical server-side ownership or authorization boundary.

## Target state

A write must affect exactly the project explicitly named by the operation. If that project does not exist in the selected developer workspace, the operation must fail without mutating another project.

## Evolution change

- Added a shared private `requireProject` helper.
- Replaced the silent first-project fallback in all four save methods with a fail-closed `DEVELOPER_PROJECT_NOT_FOUND` error.
- Kept the repository abstraction, local storage format, project IDs, and valid-project behavior unchanged.
- Did not migrate the local adapter to production persistence or treat it as an authorization source.

Code commit: `a32eab278322aea05e3f7662cf1af7c81ba716a1`.

## Regression tests

Added `src/tests/developer-workspace/local-developer-repository-project-boundary.test.ts` covering:
1. Missing project rejects agent writes and leaves the default project's agent list unchanged.
2. Missing project rejects workflow writes and leaves the default project's workflow list unchanged.
3. Missing project rejects skill writes and leaves the default project's skill list unchanged.
4. Missing project rejects swarm writes and leaves the default project's swarm list unchanged.
5. Existing explicit project continues to accept a write.

Test commit: `707355253ca88e57dcefaef7706381b5ab57f938`.

## Acceptance evidence and limitations

- Source diff and test source were reviewed remotely.
- Jest, TypeScript, lint and build have not been executed in a local repository runtime in this session. The tests are committed but not claimed as passing.
- This change prevents accidental local cross-project redirection only. It does not establish user identity, organization membership, project authorization, database RLS, or server-side persistence.

## Removal decision

No functionality was removed. The local repository remains useful for demo/offline development while the Organization Workspace slice is migrated. It must not become the production source of truth.

## Follow-up

When local execution is available, run the focused test file and the project typecheck. Then continue the same fail-closed review across any other local repository write paths and migrate the Developer Workspace behind a canonical organization/project authorization service.


## Follow-up source reconciliation — 2026-12-09

A subsequent line-by-line source review found that the first implementation commit had converted only `saveAgent` and `saveWorkflow` to the shared fail-closed helper. The original source still contained first-project fallbacks in `saveSkill` and `saveSwarm`, despite the initial execution note describing all four paths as corrected.

This discrepancy is now corrected:

- `saveSkill` now uses `requireProject`.
- `saveSwarm` now uses `requireProject`.
- The existing five regression cases already cover all four component types plus a valid-project write.

Follow-up code commit: `1abd363f294690a7881f3b1b04ce334bcb340f48`.

The five tests are now aligned with the implementation source, but **have not been executed**. The task remains implementation-committed / local verification pending. This follow-up explicitly supersedes the incomplete implementation detail in the earlier commit record; it does not change the adapter's status as local/demo persistence.
