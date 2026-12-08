# B3-01E — Onboarding Skip / Integration Approval Separation

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** CODE CHANGE COMMITTED — regression verification pending local execution.

## Current state

`DeveloperPortalDashboard.handleSkipToConsole` navigated to the developer console and also called `setIsIntegrationApproved(true)`. This contradicted the adjacent code comment that explicitly described the journey stage as display-only and stated that skipping onboarding does not bypass governance.

The landing flow's skip callback itself only delegates to the dashboard handler. The separate "Explore workspace first / Skip Integration for now" action is a distinct navigation path and was not changed by this correction.

## Target state

Navigation and onboarding completion are not customer consent, connector authorization, approval, or a grant. Integration approval must be established only by the actual approval flow / trusted approval event, never by skipping a wizard.

## Evolution change

In `src/components/marketplace/DeveloperPortalDashboard.tsx`:
- Removed the approval-state mutation from `handleSkipToConsole`.
- Kept the existing navigation state changes.
- Added an explanatory comment that entering the console is a navigation choice, not customer authorization.
- Preserved the existing approval updates in the actual approved-request path and project selection path.

Commit: `b348bb886d2f82d72058a459c43c967765bce870`.

## Acceptance evidence

Remote source review confirms:
- `handleSkipToConsole` now changes only journey stage and active tab.
- The approved-request subscription path still marks an actually approved request as approved.
- Project selection still derives the displayed approval state from that project's integration status.

Not yet verified:
- Jest, TypeScript, ESLint, Next build, browser interaction and regression behavior were not executed because this session has no mounted repository worktree or local runtime.
- No dedicated component test for this handler was found in the inspected test paths. Do not claim a passing regression test.

## Removal decision

No legacy UI or service was removed. This is a minimal behavior correction. Keep the existing onboarding screens and approval workflow; later UI work should replace demo/local data incrementally without losing their useful navigation and user guidance.

## User-visible impact

Skipping guided setup opens the console without falsely showing an integration as approved. Customer-system access and production capability governance remain dependent on their own authorization paths.

## Follow-up

When local execution is available, run the relevant Jest suite, typecheck, lint and build; add a focused component-level regression test for skip behavior if the existing test setup supports rendering this component. Then update the task register with exact command output and close only after review.
