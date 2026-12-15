# Release note: logger audit fixes (squash body for `fix(logger)`)

GatoJS releases are cut by semantic-release from the squash commits (ADR-54), so this text is the body of the squash merge of `fix/logger-audit` and the source for the GitHub release. It closes the follow-up "An audit of existing `logger` call sites for secrets and noise" of the logger DX release.

## What changed

- Ids are readable in logs and the dev console: keys ending in `Id` or `Ids` (`sessionId`, `apiKeyId`) and `purposeKey` are no longer redacted; `invitationId` always is. Job payload key rules are unchanged (`sessionId` is still refused as a payload key).
- The impersonation reason and invitation ids are no longer logged; the reason stays in the audit log.
- The console mail provider omits the subject when `TARGET_ENV=production`.
- Prisma uses `errorFormat: "minimal"` outside development (the Docker images already did through `NODE_ENV=production`).
- `DomainError` is logged at `info`; a failed slot load and an invalid legal config are logged once per process, at error.
- More context: `organizationId` (and `module`, `userId`, `uploadId` where known) in event bus, audit, mail, upload, API key and impersonation notice lines.
- The worker logs every failed job attempt (`job attempt failed`: warn on a retry, error on the last attempt) with the error name only.
- The users table no longer calls `console.error` for a contribution that is not a column; a core test checks every contribution to `users.table.columns`.
- Versions: core 0.69.0, jobs 0.12.1, uploads 0.10.2, api-keys 0.8.2, legal 0.1.2.

## Upgrade

- `npm run admin:create` without `--password` now needs a terminal. In CI, scripts or `docker compose run -T`, pass `--password` or set `ADMIN_PASSWORD`. `create-gato-app` from a non-TTY fails at the `admin:create` step with the same hint.
- Log queries that matched `sessionId: "[REDACTED]"` now see the id.
