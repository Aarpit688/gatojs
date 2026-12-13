# Release note: the public mail API (squash body for `feat(mail)`, `feat(gato-cli)`)

GatoJS releases are cut by semantic-release from the squash commits (ADR-54), so this text is the body of the squash merge of the mail API branches and the source for the GitHub release.

## What changed

- New public API `@/shared/lib/mail`: `sendEmail`, `defineEmail`, `LocalizedMessages`; test helper `@/shared/lib/mail/testing` (`captureMail`). It works from a request, a subscriber and a job handler. See ADR-93.
- Modules keep templates in `src/features/<x>/emails/`. The three core mails now carry `en` text and a plain-text part.
- The `console` mail provider masks addresses; with `TARGET_ENV=local` it logs the first link of the mail.
- New catalog kind `mail` in `EXTENSION_POINTS.md` (`mail.send`). core 0.64.0, gato-cli 0.28.0, gatoFormat 16 (a project at 15 runs `gato update`). The `jobs` module is unchanged.

## Breaking changes

- src/shared/lib/mailer.ts removed.
- src/app/emails/ removed (the three core templates moved to `src/shared/lib/mail/emails/`).
- `sendPasswordResetEmail`, `sendWelcomeSetPasswordEmail` and `sendOrganizationInvitationEmail` removed; call `sendEmail` with a `defineEmail` template.

## Upgrade warnings

- A project that edited `mailer.ts` or keeps its own templates in `src/app/emails/` gets a `needs decision` in `gato update`: move the templates to `src/features/<x>/emails/` and the imports to `sendEmail`.
- Not in this release: queued delivery, organization context, attachments, the dev console tab.
