# ADR-94: Mail is queued through jobs unless sensitive, and branding and template overrides come from gato.config

**Status:** Accepted
**Date:** 2026-12-14
**Decided by:** an agent with Patryk Omiotek (spec `docs/specs/2026-12-14-mail-api-stage-2.md`, decisions D14 to D25 of 2026-12-13)
**Amends:** ADR-93 (the deferred tasks are built; `sendEmail` now has `organizationId`, `delivery`, `idempotencyKey`, `tx` and attachments)

## Context

ADR-93 shipped one `sendEmail` that always delivered directly. A provider outage lost the mail, a module could not send in the caller's transaction, the layout knew nothing about the organization, files could not be attached, and a project could only change a core email by ejecting its file.

## Decision

- **Delivery.** `delivery` is `auto` (default), `queued` or `direct`. With `jobs` installed and enabled, `auto` queues mail that is not sensitive through the `jobs.send-mail` job (retries, outbox row in the caller's `tx`, `idempotencyKey`); otherwise it delivers directly. Sensitive mail, and `jobs.send-system-mail` for mail without an organization, never store the body in the outbox.
- **Organization.** `organizationId`, `replyTo` and `senderName` are options; the layout shows the organization name as a line. `organizationId` comes from `getOrgContext()` or the triggering event, never from user input.
- **Branding.** `branding.email` in `src/gato.config.ts` (logo, colors, footer) styles every email. `EmailLayout` and `EmailButton` are public in `@/shared/lib/mail/layout`, so module templates carry the branding.
- **Overrides.** A project replaces a core email under `modules.<key>.emails` in `src/gato.config.ts` with `overrideEmail`, without `gato eject`. The ids are a new catalog kind `emails` (`gatoFormat` 17). Copy overrides stay with the planned i18n override layer.
- **Attachments.** In-memory bytes go to direct delivery only; queued mail carries storage references resolved through a generated source registry, so core does not import `storage`. At most 10 attachments, a MIME allow-list with extension match, `MAIL_MAX_MESSAGE_BYTES` (default 10 MiB, maximum 40 MiB).
- **Dev console.** A `mail` tab shows each message, with a sandboxed HTML preview hidden for sensitive mail.

## Rejected alternatives

- Queue everything, including sensitive mail: a reset link would sit in Postgres and Redis.
- A per-organization branding table: out of scope, no demand yet.
- Overriding a template by ejecting its file: loses the update path and the typed id.
- Bytes in the outbox: bloats the table and the job payload.

## Consequences

- Module mail without `delivery` becomes queued when `jobs` is enabled: `id` is `null` and there is no "sent" confirmation. Call with `delivery: "direct"` when the caller needs the result.
- A replaced core template does not receive later copy fixes from GatoJS.
- Branding is global; logos from `APP_URL` do not load for recipients when `APP_URL` is `localhost`.
- Queued mail keeps its body in the outbox for 7 days after dispatch; the actor and service mode are not recorded on it.
- With Resend keep `MAIL_MAX_MESSAGE_BYTES` at or below about 30 MiB: the 40 MiB maximum exceeds Resend's limit after base64.
- A storage reference key must come from a record the caller may read, never from user input.

## Enforcement

`src/__tests__/architecture/mail-api-docs.test.ts` (docs, catalog rows), `scripts/gato/__tests__/mail-api-release.test.ts` (versions, release note), the mail tests under `src/shared/lib/mail/__tests__/`, `src/shared/lib/modules/__tests__/gato-config-emails.test.ts` and the worker-graph tests.

## Sources

- `docs/specs/2026-12-14-mail-api-stage-2.md`, `docs/plans/2026-12-14-mail-api-stage-2.md`
- ADR-93
