# ADR-97: Projects override messages in src/gato.messages.ts and core email copy is i18n

**Status:** Accepted
**Date:** 2026-12-15
**Decided by:** an agent with the owner (spec D1 to D14)

## Context

A project could change a word of core copy (a sign-in title, an error, the password reset email) only by ejecting the JSON message file or the email template, which turned every later `gato update` into a three-way merge. Core emails kept their copy inline in `messages` objects that no project could reach, and better-auth errors reached the UI as hard-coded English or Polish strings.

## Decision

- A project file `src/gato.messages.ts` default-exports `defineMessageOverrides({ <locale>: { <key path>: "text" } })` (`src/i18n/message-overrides.ts`). Keys are the paths in `src/app/messages/` and `src/features/<module>/i18n/`. `gato generate` detects the file and writes `projectMessageOverrides` into the server registry; no file means no overrides.
- `GatoMessages` (generated `src/i18n/messages.generated.ts`) is typed per locale, so a key typo fails `tsc` and editors autocomplete keys.
- Overrides are checked when messages load: unknown key or locale, non-string value, invalid ICU syntax, or a placeholder the original lacks fails. Rich-text tags count as placeholders: an override cannot add a tag. Line breaks are rejected in email subject overrides. Overrides of a disabled module's namespace are ignored.
- The check result is cached per process except when `NODE_ENV === "development"` (so edits show without a restart); a failed check is never cached.
- Core email copy moves into the owner module's i18n under `<module>.emails.<name>`; `EmailContext` gains `t(key, values?)`, scoped to the email id and usable in `overrideEmail` replacements. Inline `messages` stays supported for project emails. Overrides apply in the worker too: an invalid override at send time is logged at error level with code `MESSAGE_OVERRIDES_INVALID`.
- better-auth errors carry codes (`SIGNUP_DISABLED`, `INVITATION_INVALID`, `ORGANIZATION_ADMIN_REQUIRED`, `SESSION_EXPIRED`) and are translated from `errors` messages.
- `moduleMessages` and the message loaders (`coreMessages`, `messageNamespaces`, `projectMessageOverrides`) live in the server registry, not in `modules.generated.ts`.
- Message keys are an experimental surface (D12): a rename or removal is listed under "Message keys" in the release note and shows as a `tsc` error in `src/gato.messages.ts`; no `gatoFormat` bump.
- `EXTENSION_POINTS.md` has a text-only "Messages" section (generator `packages/gato-cli/src/generate/extension-points.ts`); the `gato-extend` skill has "Change a message or email text".

## Rejected alternatives

- Ejecting message JSON: the problem this ADR removes.
- Overrides in `gato.config.ts`: the config is plain data without the per-locale key type and would grow an unrelated surface.
- Per-email copy objects under `modules.<module>.emails.<id>.messages`: a second override syntax that cannot express the existing function-valued messages.
- Stable message keys with a `gatoFormat` bump: freezes copy that changes often.
- `use-intl` for the email check: imports React, which the worker bundle check rejects; `intl-messageformat` is what next-intl messages compile against.

## Consequences

- A project overrides copy without ejecting; after `gato update` a removed key is a `tsc` error, not a silent no-op.
- Project tests that mock `@/server-registry.generated` must provide the message loaders (`coreMessages`, `moduleMessages`, `messageNamespaces`, `projectMessageOverrides`): spread `importOriginal`, or use a helper like `src/test/message-registry.ts`.
- Code that imports `moduleMessages` or `MessageLoader` from `@/modules.generated` keeps working through `export *`.
- ICU quoting applies to overrides (an apostrophe or brace needs quoting); the check reports a parse failure.
- `intl-messageformat` is a core dependency.

## Enforcement

`messageOverrideProblems` in `src/i18n/message-overrides.ts` at load time; `tsc` on `src/gato.messages.ts`; architecture tests for the worker graph and the generated registry (`src/__tests__/architecture/`); `npm run gato -- generate` leaves no diff in CI.

## Sources

- Spec `docs/specs/2026-12-15-dx2-message-overrides.md`, plan `docs/plans/2026-12-15-dx2-message-overrides.md`.
- Release note `docs/notes/2026-12-15-dx2-message-overrides-release-note.md`.
