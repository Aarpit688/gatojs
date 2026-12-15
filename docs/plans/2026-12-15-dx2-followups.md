# DX 2 follow-ups

Small fixes found in the DX 2 reviews (PRs #425, #427; ADR 97). One branch `fix/dx2-followups` from `main`, one pull request, strict mode.

## F1. Sign-in errors through the shared hook; `AuthErrorLike` only has `code`

Seams:

- `src/features/auth/components/sign-in-form.tsx`: the failed sign-in toast uses `useAuthErrorMessage()` with the fallback `t("error-sign-in")`, instead of its own `BANNED_USER` check.
- `src/shared/lib/auth/error-messages.ts`: `AuthErrorLike` is `{ code?: string }` (the unused `message` field goes, so no form is tempted to show raw server text).

### Behaviors

1. Sign-in result `{ error: { code: "BANNED_USER" } }` in `en` → toast text equal to the `auth.error-suspended` message in `src/features/auth/i18n/en.json`.
2. Sign-in result `{ error: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" } }` → toast `auth.error-sign-in` text; the server message is never shown.
3. Sign-in result `{ error: {} }` (no code) → toast `auth.error-sign-in` text.
4. A thrown network error → toast `errors.connection` text (unchanged).
5. `authErrorMessageKey({ code: "BANNED_USER" })` → `"auth.error-suspended"` (unchanged); the type `AuthErrorLike` has no `message` key (type test: `// @ts-expect-error` on `{ code: "X", message: "y" }` assigned to `AuthErrorLike` as a fresh literal).

### Mutations to kill

- Fallback replaced by the server message → Behavior 2.
- `BANNED_USER` mapped to the generic text → Behavior 1.

## F2. Email message keys exist in every locale (architecture check)

Translator keys are strings, so a typo in `t("...")` shows only when that email is sent.

Seams:

- `scripts/lib/architecture/email-message-keys.ts` (new): `export function findMissingEmailMessageKeys(input: { files: { path: string; source: string; id: string }[]; messages: Record<string, unknown>; locales: readonly string[] }): string[]`. For each email file, every `t("<literal>")` call (first argument a string literal) must exist at `<module>.emails.<name>.<literal>` (from the template `id`, as `emailMessagesPath`) in every locale. A template literal argument with one `${…}` is checked by its static prefix: at least one key under that path starts with the prefix. Problem line: `"<path>: missing <locale> message <module>.emails.<name>.<key>"`.
- `src/__tests__/architecture/email-message-keys-exist.test.ts` (new) runs it over the core and module email templates of the repository (`src/shared/lib/mail/emails/`, `src/features/*/emails/`) and expects `[]`.

### Behaviors

6. File `password-reset.tsx`, id `auth.password-reset`, source with `t("subject")` and `t("intro")`, messages with `auth.emails.password-reset.subject` in `en` and `pl` but `intro` only in `en` → `["password-reset.tsx: missing pl message auth.emails.password-reset.intro"]`.
7. Same file, all keys present in both locales → `[]`.
8. Source with ``t(`subject-${props.actor}`)`` and messages with `users.emails.impersonation-notice.subject-administrator` in both locales → `[]`; with no key starting with `subject-` in `pl` → `["impersonation-notice.tsx: missing pl message users.emails.impersonation-notice.subject-*"]`.
9. A `t(variable)` call (not a literal) is ignored → `[]`.
10. The repository's own templates → `[]`.

### Mutations to kill

- Only the first locale checked → Behavior 6.
- Template-literal prefix check removed (always passes) → Behavior 8.

## F3. Invalid overrides break only emails that use `t`

Today `composeFromTemplate` (`src/shared/lib/mail/send-email.ts`) awaits `loadMessages(locale)` for every template email, so invalid project overrides also fail project emails that only use inline `messages` and never call `t`.

Seams:

- `send-email.ts`: when `loadMessages` rejects, the email still composes with a `t` that throws the same error when called; the error is not swallowed for templates that call `t`.

### Behaviors

11. Invalid project overrides (mocked `projectMessageOverrides` with an unknown key), a project email with inline `messages` `{ en: { subject: "Report" } }` that never calls `t` → `sendEmail` succeeds, captured subject `"Report"`.
12. Same invalid overrides, `passwordResetEmail` → `sendEmail` rejects with `MessageOverrideError` (message starts with `"Invalid message overrides in src/gato.messages.ts"`), as today.
13. Valid overrides → unchanged behavior (existing T3 tests stay green).

### Mutations to kill

- `t` returning the key instead of throwing after a failed load → Behavior 12.
- Load failure rethrown eagerly → Behavior 11.

## Versions

`gato/modules/core.json` patch 0.70.0 → 0.70.1 (core behavior, no API change beyond the narrowed `AuthErrorLike`). No gato-cli change.

Gates: `npm run verify`, `npm run verify:modules`, the `gato-code-review` skill. Stryker (one pass): `sign-in-form.tsx`, `error-messages.ts`, `email-message-keys.ts`, `send-email.ts` (changed lines).
