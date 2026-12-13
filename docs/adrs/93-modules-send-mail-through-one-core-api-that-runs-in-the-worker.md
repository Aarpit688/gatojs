# ADR-93: Modules send mail through one core API that runs in the worker

**Status:** Accepted
**Date:** 2026-12-13
**Decided by:** an agent with Patryk Omiotek (spec `docs/specs/2026-12-13-mail-api.md`, decisions of 2026-12-13)
**Amends:** ADR-18 (order of providers unchanged, the code moves to `src/shared/lib/mail/`), ADR-64 (`resolveMailConfig` is consumed by the new delivery code), ADR-73 (React and `@react-email/*` are allowed in the three email directories, `isReactEmailPath`)

## Context

A module that needs to send mail (invoices, impersonation notices) had no documented way to do it. `src/shared/lib/mailer.ts` was a private core file with three fixed functions, templates lived in the core directory `src/app/emails/`, and the worker rules disagreed about where React may be imported.

## Decision

- Mail stays in core (no mailer module): auth cannot work without it. One public API, `@/shared/lib/mail`: `sendEmail`, `defineEmail`, `LocalizedMessages`, error codes; test helper `@/shared/lib/mail/testing` (`captureMail`). Everything else under `src/shared/lib/mail/` is internal.
- A module owns its templates in `src/features/<x>/emails/`, written with `defineEmail` and typed `messages` per locale (an approved exception to the i18n JSON rule, because `next-intl` is stubbed in the worker). `locale` is an explicit argument.
- `sendEmail` returns `{ ok: true, ... } | { ok: false, code }`; provider failures are codes, never thrown. Every mail has a plain-text part. A template or call marked `sensitive` is never queued and never stored.
- `render` (React Email) and `deliver` (transport, no React) are split, so subscribers and job handlers can send. React and `@react-email/*` are allowed in `src/app/emails/`, `src/features/<x>/emails/` and `src/shared/lib/mail/` (`isReactEmailPath`); Next and `next-intl` stay forbidden.
- The three core mails (password reset, welcome, organization invitation) use the new API. `src/shared/lib/mailer.ts` and `src/app/emails/` are removed, without wrappers.
- Providers keep their order (SMTP, Resend, log line) and ADR-64's production rule. The `console` provider masks addresses and, with `TARGET_ENV=local`, logs the first link of the body so a developer can click a reset link without mailpit.
- The `mail.send` extension point is a new catalog kind `mail` (`gatoFormat` 16) in `EXTENSION_POINTS.md`.

## Rejected alternatives

- A `mail` module: a feature switch nobody wants, and core would depend on a module.
- Leaving `mailer.ts` and letting modules call provider SDKs: duplicated configuration.
- Plain HTML-string templates: throws away the existing templates for a problem a rule change solves.

## Consequences

- Modules import only `@/shared/lib/mail`; never `nodemailer`, `resend` or the mail config of `@gatojs/env`.
- Deferred, not built: queued delivery through `jobs` (T4), organization context and `replyTo` (T5), attachments by storage reference (T7), the dev console `mail` tab (T8). `sendEmail` always delivers directly and has no `organizationId` option yet.
- `@/env` imports the server registry, which can import mail code: a cycle. `send-email` therefore reads `env` lazily, inside the function.
- Password reset and invitation reset timing is unchanged.
- A project that edited `mailer.ts` or keeps its own templates in `src/app/emails/` gets a `gato update` conflict and moves its imports to `sendEmail`.

## Enforcement

`src/__tests__/architecture/extension-points-mail.test.ts` (`mail.send` needs the `sendEmail` export), `src/__tests__/architecture/mail-api-docs.test.ts` (docs, ADR, versions), the worker-graph architecture tests and `scripts/lib/architecture/worker-graph.ts`.

## Sources

- `docs/specs/2026-12-13-mail-api.md`, `docs/plans/2026-12-13-mail-api.md`
- ADR-18, ADR-64, ADR-73

## Addendum: queued delivery rules

- `organizationId` must come from `getOrgContext()` or the triggering event's origin, never from user input; inside an organization scope a different `organizationId` throws `MailOptionsError`.
- Mail carrying a credential or a one-time link must be `sensitive: true`; it is delivered directly and never stored in the outbox.
- With `tx`, `mail.queue-failed` means the transaction is aborted and must be treated as fatal.
- In `auto` without `tx`, a transient queue failure is not retried directly.
- Retention: Redis keeps completed mail jobs 1 hour and failed ones 7 days; the Postgres outbox envelope (full body and recipient) is pruned 7 days after dispatch.
