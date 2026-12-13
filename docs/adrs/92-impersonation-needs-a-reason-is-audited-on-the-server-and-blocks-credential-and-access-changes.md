# ADR-92: Impersonation needs a reason, is audited on the server and blocks credential and access changes

**Status:** Proposed
**Date:** 2026-12-13
**Decided by:** an agent with Patryk Omiotek (spec accepted 2026-12-12; the `IMPERSONATION_NOTIFY` default decided by the owner on 2026-12-13)

## Context

[ADR-20](20-impersonation-depends-on-the-role-and-admin-impersonation.md) decides who may impersonate whom. It left the rest open: the start and stop were logged by the browser (`logImpersonationStartCommand`, `logImpersonationStopCommand`), so a closed tab or a direct call to `/admin/impersonate-user` left no record. A session had no stated reason and lasted an hour, and better-auth would extend it on refresh. While impersonating, the actor could change the user's password or email, link accounts, revoke sessions or delete the account, which locks the real user out or leaves the actor with lasting access. Rows written during impersonation carried only the impersonated user.

## Decision

- **D1. A reason is required.** `users.start-impersonation` takes `userId` and a `reason` of 1 to 500 characters. The reason is stored in `Session.impersonationReason`. A direct call to `/admin/impersonate-user` is refused with a 403 (`Ta akcja jest dostępna tylko w panelu użytkowników`).
- **D2. Start and stop are server-side facts.** Auth hooks emit `impersonation.started` and `impersonation.stopped` on the event bus; the `audit-logs` subscriber writes them (actor, target, organization, reason, duration) and the logger line is always written. Emitting is fail-open: a failing emit is logged and the session stands, like `eventsPlugin`.
- **D3. Attribution.** `OrgContext.impersonatedBy` (required, `string | null`) carries the real actor, and `AuditLog.impersonatedBy` (nullable, indexed with `organizationId`) records it, so a row written while impersonating shows the user and the actor.
- **D4. A short session.** `IMPERSONATION_SESSION_SECONDS` (60 to 28800, default 1800; the old default was 3600). A refresh guard keeps `expiresAt` of an impersonation session from being extended (better-auth would otherwise move it to 7 days). The banner shows a countdown from the server `expiresAt`.
- **D5. Blocked paths and commands, fail-closed.** `src/shared/lib/auth/impersonation-block.ts` lists blocked better-auth paths (credentials, email, account links, sessions, deletion, organization membership and roles, OAuth tokens) and the prefixes `/two-factor/`, `/passkey/` and `/admin/` (except `/admin/stop-impersonating`). A blocked call returns 403 `IMPERSONATION_BLOCKED` with `pl` and `en` messages. A `defineCommand` option `blockedWhenImpersonating` refuses a command; it is on for the `users` and `api-keys` commands that touch credentials or access and **off by default for project commands**. When the block cannot decide (unreadable session), it refuses.
- **D6. A notice to the user.** An email to the impersonated user says that someone from the support team opened the account. It carries neither the reason nor the actor. `IMPERSONATION_NOTIFY` is **false by default** (owner decision of 2026-12-13, overriding spec D5, which defaulted to true); a project sets it to `true` to send the notice.

## Rejected alternatives

- Keep the browser log commands: a closed tab or a direct call leaves no record.
- Fail-closed on the start event: a broken audit sink would stop support work; the logger line is the floor.
- Show the reason or the actor in the notice: leaks internal ticket data and support staff identity to the user.
- A hidden button instead of a server block: an action is a POST endpoint, a hidden button is not protection.

## Consequences

- Amends [ADR-20](20-impersonation-depends-on-the-role-and-admin-impersonation.md) Consequences: the start and the end are no longer recorded by the browser; the server records both. ADR-20's table (who may impersonate whom) is unchanged.
- Known limits: no `impersonation.stopped` row when the session expires or the actor signs out without using Stop; the notice is de-duplicated per process (a second process may send it again); the notice send is awaited inside the start, so a slow mail provider slows the start; a job queued by a subscriber during impersonation runs as `SYSTEM` without `impersonatedBy` (`JobOrigin` has no field for it).
- A subscriber that imports `@/env` (directly or through the mailer) creates an import cycle through `server-registry.generated.ts` and breaks the registry at load time. The notice reads its flag lazily; a new subscriber must do the same.
- A project's own test doubles of `OrgContext` must add `impersonatedBy`.
- A project with its own commands that must not run while impersonating sets `blockedWhenImpersonating: true`.
- Upgrade: direct `/admin/impersonate-user` is refused; the default session drops from 3600 to 1800 seconds (`IMPERSONATION_SESSION_SECONDS=3600` keeps the old length); a reason is required; two nullable columns (`Session.impersonationReason`, `AuditLog.impersonatedBy`) need `npx prisma migrate dev --name impersonation-v2`; `logImpersonationStartCommand` and `logImpersonationStopCommand` are removed.

## Enforcement

- `src/shared/lib/auth/__tests__/impersonation-block.test.ts` and `src/__tests__/architecture/impersonation-blocked-surface.test.ts` (the blocked surface is listed and checked).
- The `before` hooks in `src/shared/lib/auth/index.ts` and the `users` module tests for the start command, the events and the notice.
- `packages/env` tests for the two variables.

## Sources

- `docs/specs/2026-12-12-impersonation-v2.md`, `docs/plans/2026-12-12-impersonation-v2.md`.
- Pull requests of the `feat/impersonation-v2` integration branch.
