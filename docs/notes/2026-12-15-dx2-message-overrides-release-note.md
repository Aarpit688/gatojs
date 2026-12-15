# Release note: message overrides (squash body for `feat(i18n)`, `feat(gato-cli)`)

GatoJS releases are cut by semantic-release from the squash commits (ADR-54), so this text is the body of the squash merge of `feat/dx2-message-overrides` and the source for the GitHub release. See ADR-97.

## What changed

- Message overrides without eject: `src/gato.messages.ts` default-exports `defineMessageOverrides({ en: { ... } })`, per locale and key. Keys are typed (`GatoMessages` per locale), so a typo fails `tsc`. Checked when messages load: unknown key or locale, non-string, invalid ICU, a placeholder the original lacks. Rich-text tags count as placeholders (an override cannot add a tag); an email subject override cannot contain a line break. The check is cached per process except in `NODE_ENV=development`; a failed check is never cached.
- `EmailContext.t(key, values?)`: core email copy now lives in the owner module's i18n under `<module>.emails.<name>`; `overrideEmail` replacements get `t` too. Overrides apply in the worker; an invalid override at send time is logged at error level with `MESSAGE_OVERRIDES_INVALID`.
- New `APIError` codes for better-auth errors: `SIGNUP_DISABLED`, `INVITATION_INVALID`, `ORGANIZATION_ADMIN_REQUIRED`, `SESSION_EXPIRED`, translated from `errors` messages. The English `APIError` messages changed accordingly (the default text of those errors comes from i18n now).
- New core dependency `intl-messageformat`.
- `EXTENSION_POINTS.md` has a "Messages" section; the `gato-extend` skill has "Change a message or email text"; `gato-new-module` prefers `t` for email copy.
- `moduleMessages` moved from `modules.generated.ts` to the server registry; `@/modules.generated` still re-exports it.
- Versions: core 0.70.0, gato-cli 0.32.0 (create-gato-app 0.4.16, which pins it). No `gatoFormat` bump (stays 18).

## Message keys

Message keys are an experimental surface: a key renamed or removed by a release is listed here and shows as a `tsc` error in `src/gato.messages.ts` after `gato update` and `gato generate`. This release moves the core email copy to `auth.emails.password-reset.*`, `organizations.emails.invitation.*`, `users.emails.welcome.*` and `users.emails.impersonation-notice.*`, and adds the auth `errors` keys for the codes above.

## Upgrade

- Project tests that mock `@/server-registry.generated` must provide the message loaders (`coreMessages`, `moduleMessages`, `messageNamespaces`, `projectMessageOverrides`): spread `importOriginal`, or use a helper like `src/test/message-registry.ts`.
- Code that imported `moduleMessages` or `MessageLoader` from `@/modules.generated` keeps working.
- Run `npm run gato -- generate` after `gato update`; with no `src/gato.messages.ts` nothing changes.
- Code or tests that matched the old English `APIError` messages must match the codes.
