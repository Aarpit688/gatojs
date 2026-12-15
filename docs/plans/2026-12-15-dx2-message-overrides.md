# Core message overrides (DX 2): plan

Spec: [`2026-12-15-dx2-message-overrides.md`](../specs/2026-12-15-dx2-message-overrides.md) (draft; this plan follows its recommendations and must be revisited if the owner decides otherwise). Base: `main` at `83d1a3d1` (GatoJS 0.112.2, core 0.69.0, `packages/gato-cli` 0.31.0). Task mode: strict (`npm run task:mode`).

Integration branch: `feat/dx2-message-overrides` (created from `origin/main` before T1; T4 bumps versions once and opens the pull request into `main`).

## Process per task

1. `test-writer` writes the tests from the Behaviors and shows the red run for the right reason.
2. The implementer makes them green with the tests locked.
3. `test-reviewer` runs its checklist and `npm run test:mutation:task -- <task files>`.
4. Gates, as listed in each task.

## Messages and locale

User-visible messages are i18n keys with `pl` and `en` text from the first commit. Developer-facing errors (`MessageOverrideError`, `APIError` messages for API callers, generator output) are English literals and are listed in the Behaviors.

T2: better-auth error keys in `src/app/messages/{pl,en}.json` under `core.auth-errors`, and table keys under `common.table`.

| Key                                                                             | pl                                                                           | en                                                            |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `core.auth-errors.signup-disabled`                                              | Rejestracja jest wyłączona                                                   | Sign-up is disabled                                           |
| `core.auth-errors.invitation-invalid`                                           | Zaproszenie jest nieprawidłowe lub wygasło                                   | The invitation is invalid or has expired                      |
| `core.auth-errors.app-not-configured`                                           | Aplikacja nie jest jeszcze skonfigurowana. Skontaktuj się z administratorem. | The app is not set up yet. Contact the administrator.         |
| `core.auth-errors.organization-admin-required`                                  | Zarządzanie organizacją wymaga roli administratora                           | Managing the organization requires the admin role             |
| `core.auth-errors.user-already-exists`                                          | Konto z tym adresem e-mail już istnieje                                      | An account with this email already exists                     |
| `core.auth-errors.password-too-long`                                            | Hasło jest za długie                                                         | The password is too long                                      |
| `core.auth-errors.organization-already-exists`                                  | Organizacja o tej nazwie już istnieje                                        | An organization with this name already exists                 |
| `core.auth-errors.organization-create-forbidden`                                | Nie możesz utworzyć nowej organizacji                                        | You cannot create a new organization                          |
| `core.auth-errors.already-member`                                               | Ta osoba jest już członkiem organizacji                                      | This person is already a member of the organization           |
| `core.auth-errors.already-invited`                                              | Ta osoba ma już zaproszenie                                                  | This person has already been invited                          |
| `core.auth-errors.invite-forbidden`                                             | Nie możesz zapraszać do tej organizacji                                      | You cannot invite people to this organization                 |
| `core.auth-errors.invitation-limit`                                             | Osiągnięto limit zaproszeń                                                   | The invitation limit has been reached                         |
| `core.auth-errors.membership-limit`                                             | Osiągnięto limit członków organizacji                                        | The organization member limit has been reached                |
| `core.auth-errors.member-remove-forbidden`                                      | Nie możesz usunąć tego członka                                               | You cannot remove this member                                 |
| `core.auth-errors.last-owner`                                                   | Nie możesz opuścić organizacji jako jedyny właściciel                        | You cannot leave the organization as its only owner           |
| `core.auth-errors.invalid-role`                                                 | Nieprawidłowa rola w organizacji                                             | Invalid organization role                                     |
| `common.table.rows-per-page`                                                    | Wierszy na stronę                                                            | Rows per page                                                 |
| `common.table.previous`                                                         | Poprzednia                                                                   | Previous                                                      |
| `common.table.next`                                                             | Następna                                                                     | Next                                                          |
| `common.table.range`                                                            | {from}–{to} z {total}                                                        | {from}–{to} of {total}                                        |
| `serviceMode.dialog-description` (changed; only if open question 2 is accepted) | Zmieniasz dane organizacji {name} w trybie serwisowym.                       | You are changing data of organization {name} in service mode. |

Reused existing keys (no new text): `core.errors.session-expired`, `core.errors.impersonation-blocked`, `auth.error-password-too-short`, `auth.error-invalid-email`, `auth.error-suspended`, `common.no-results`.

T3: email copy moved from TypeScript into module i18n. Text is identical to today; only the placeholder syntax changes to ICU.

| Key                                                       | pl                                                                                             | en                                                                                                |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `auth.emails.password-reset.subject`                      | Zresetuj hasło                                                                                 | Reset your password                                                                               |
| `auth.emails.password-reset.intro`                        | Otrzymaliśmy prośbę o zresetowanie hasła do Twojego konta.                                     | We received a request to reset the password for your account.                                     |
| `auth.emails.password-reset.instruction`                  | Kliknij poniższy przycisk, aby ustawić nowe hasło:                                             | Click the button below to set a new password:                                                     |
| `auth.emails.password-reset.button`                       | Zresetuj hasło                                                                                 | Reset password                                                                                    |
| `auth.emails.password-reset.footer`                       | Jeśli nie prosiłeś o reset hasła, zignoruj tę wiadomość. Link wygaśnie za 48 godzin.           | If you did not ask for a password reset, ignore this message. The link expires in 48 hours.       |
| `organizations.emails.invitation.subject`                 | Zaproszenie do {organizationName}                                                              | Invitation to {organizationName}                                                                  |
| `organizations.emails.invitation.greeting`                | Cześć,                                                                                         | Hi,                                                                                               |
| `organizations.emails.invitation.body`                    | Zaproszono Cię do organizacji {organizationName}.                                              | You have been invited to the organization {organizationName}.                                     |
| `organizations.emails.invitation.body-with-inviter`       | {inviterName} zaprasza Cię do organizacji {organizationName}.                                  | {inviterName} invites you to the organization {organizationName}.                                 |
| `organizations.emails.invitation.button`                  | Przyjmij zaproszenie                                                                           | Accept invitation                                                                                 |
| `organizations.emails.invitation.footer`                  | Jeśli nie spodziewałeś się tej wiadomości, zignoruj ją.                                        | If you did not expect this message, ignore it.                                                    |
| `users.emails.welcome.subject`                            | Witamy w {projectName}                                                                         | Welcome to {projectName}                                                                          |
| `users.emails.welcome.greeting`                           | Cześć,                                                                                         | Hi,                                                                                               |
| `users.emails.welcome.greeting-with-name`                 | Cześć {name},                                                                                  | Hi {name},                                                                                        |
| `users.emails.welcome.body`                               | Utworzono dla Ciebie konto w {projectName}. Aby dokończyć zakładanie konta, ustaw swoje hasło: | An account has been created for you in {projectName}. To finish setting it up, set your password: |
| `users.emails.welcome.button`                             | Ustaw hasło                                                                                    | Set password                                                                                      |
| `users.emails.welcome.footer`                             | Jeśli nie spodziewałeś się tej wiadomości, zignoruj ją. Link jest ważny przez 48 godzin.       | If you did not expect this message, ignore it. The link is valid for 48 hours.                    |
| `users.emails.impersonation-notice.subject-service-team`  | Ktoś z zespołu wsparcia otworzył Twoje konto                                                   | The support team signed in to your account                                                        |
| `users.emails.impersonation-notice.subject-administrator` | Administrator Twojej organizacji otworzył Twoje konto                                          | An administrator of your organization signed in to your account                                   |
| `users.emails.impersonation-notice.actor-service-team`    | Zespół wsparcia                                                                                | The support team                                                                                  |
| `users.emails.impersonation-notice.actor-administrator`   | Administrator Twojej organizacji                                                               | An administrator of your organization                                                             |
| `users.emails.impersonation-notice.signed-in`             | {actor} zalogował się na Twoje konto {startedAt} w organizacji {organization}.                 | {actor} signed in to your account {startedAt} in {organization}.                                  |
| `users.emails.impersonation-notice.session-end`           | Sesja potrwa najdłużej do {latestEndAt}.                                                       | The session lasts until {latestEndAt} at the latest.                                              |
| `users.emails.impersonation-notice.contact`               | Jeśli się tego nie spodziewałeś, skontaktuj się z {contact}.                                   | If you did not expect this, contact {contact}.                                                    |

## Waves

| Wave | Tasks                   | Notes                                                                                                                                                                                                |
| ---- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | T1 (opus) ∥ T2 (sonnet) | T1 owns `src/i18n/**`, the generator and the generated files; T2 owns auth error sites, three forms, `data-table.tsx` and adds keys to `src/app/messages/*.json`. No shared file (T1 edits no JSON). |
| 2    | T3 (sonnet)             | Needs `loadMessages` and the override check from T1.                                                                                                                                                 |
| 3    | T4 (sonnet)             | Docs, ADR, `EXTENSION_POINTS.md` section (generator, after T1), versions, pull request into `main`.                                                                                                  |

## T1. Project message overrides: loader, check, generator

**Branch:** `feat/dx2-overrides-core` (into `feat/dx2-message-overrides`) · Depends on: none · Status: todo · Model: opus · Security review: no (no auth or data path; prototype-key handling is covered by Behaviors).

Versions: none (integration branch).

Seams:

- `src/i18n/message-overrides.ts` (new, worker-safe: no `next`, `next-intl` or React import):
  - `export type MessageOverridesFor<T> = { [K in keyof T]?: T[K] extends string ? string : MessageOverridesFor<T[K]> }`.
  - `export type MessageOverrides = Partial<Record<Locale, MessageOverridesFor<GatoMessages>>>` (`GatoMessages` from `./messages.generated`).
  - `export function defineMessageOverrides(overrides: MessageOverrides): MessageOverrides` (identity).
  - `export function messageOverrideProblems(input: { base: Partial<Record<string, Record<string, unknown>>>; overrides: unknown; knownNamespaces: readonly string[]; locales: readonly string[] }): string[]` (pure; `base` is the merged core and module messages per locale).
  - `export function applyMessageOverrides(base: Record<string, unknown>, overrides: Record<string, unknown> | undefined): Record<string, unknown>` (pure, returns a new object, never mutates `base`; skips namespaces absent from `base`).
  - `export class MessageOverrideError extends Error` with field `name = "MessageOverrideError"`.
- `src/i18n/message-format.ts` (new, worker-safe): `export function messageArguments(message: string): string[] | null` (sorted argument names through `intl-messageformat`'s AST; `null` when the message does not parse).
- `src/i18n/load-messages.ts` (new, worker-safe): `export async function loadMessages(locale: Locale): Promise<Record<string, unknown>>`; reads `coreMessages`, `moduleMessages`, `messageNamespaces`, `projectMessageOverrides` from `@/server-registry.generated` (lazy `import()`), merges with `mergeMessages`, checks every locale once per process, throws `MessageOverrideError`, applies the locale's overrides.
- `src/i18n/request.ts`: `messages: await loadMessages(locale)`; locale resolution unchanged.
- `src/i18n/messages.generated.ts` (new, generated): `export type GatoMessages`, built from the first locale in `.gato/state.json`: type-only default imports of `@/app/messages/<locale>.json` and of every installed feature's `i18n/<locale>.json`.
- `packages/gato-cli/src/generate/index.ts`: `GATO_MESSAGES_FILE = "src/gato.messages.ts"`; new target `src/i18n/messages.generated.ts`; `hasGatoMessages` passed to `renderRegistry`.
- `packages/gato-cli/src/generate/registry.ts`: `RenderRegistryOptions.hasGatoMessages?: boolean`; the server registry gains `export type MessageLoader`, `export const coreMessages: Record<Locale, () => Promise<Record<string, unknown>>>`, `export const moduleMessages` (moved from the modules registry, still `enabledEntries`), `export const messageNamespaces: readonly string[]`, `export const projectMessageOverrides: (() => Promise<{ default: unknown }>) | null`; `export function renderMessagesType(features: RegistryModule[], locales: readonly string[]): string`.
- `scripts/lib/architecture/message-overrides.ts` (new): `export async function checkMessageOverrides(root: string, locales: readonly string[]): Promise<string[]>` (reads `src/app/messages` and every `src/features/*/i18n` directory present on disk, imports `src/gato.messages.ts` when it exists; no hard-coded module).
- `src/__tests__/architecture/message-overrides-exist.test.ts` (new, owned by core through `src/__tests__/architecture/**`): fixtures in temporary directories, plus one assertion on the repository root.
- `package.json` and `gato/modules/core.json` `dependencies`: `intl-messageformat` (`^12.2.1`, the version already in the lockfile).

### Behaviors

Base fixture B (per locale): `en = { auth: { "sign-in-title": "Sign in", "sign-in-description": "Use your email" }, organizations: { "toast-invited": "Invitation sent to {email}" } }`, `pl = { auth: { "sign-in-title": "Logowanie", "sign-in-description": "Użyj adresu e-mail" }, organizations: { "toast-invited": "Wysłano zaproszenie do {email}" } }`; `knownNamespaces = ["auth", "organizations", "uploads"]`; `locales = ["pl", "en"]`.

1. `applyMessageOverrides(B.en, { auth: { "sign-in-title": "Log in to Acme" } })` -> `{ auth: { "sign-in-title": "Log in to Acme", "sign-in-description": "Use your email" }, organizations: { "toast-invited": "Invitation sent to {email}" } }`; `B.en.auth["sign-in-title"]` is still `"Sign in"`.
2. `applyMessageOverrides(B.en, undefined)` -> equal to `B.en`.
3. Overrides `{ pl: { auth: { "sign-in-title": "Zaloguj się do Acme" } } }`: problems `[]`; `pl` result has `"Zaloguj się do Acme"`, `en` result has `"Sign in"`.
4. `{ en: { auth: { "sign-in-titel": "x" } } }` -> `["en.auth.sign-in-titel: unknown message key"]`.
5. `{ en: { austh: { "sign-in-title": "x" } } }` -> `["en.austh: unknown message key"]`.
6. `{ de: { auth: { "sign-in-title": "x" } } }` -> `["de: unknown locale"]`.
7. `{ en: { auth: "x" } }` -> `["en.auth: must be an object of messages"]`.
8. `{ en: { auth: { "sign-in-title": { a: "x" } } } }` -> `["en.auth.sign-in-title: must be a string"]`.
9. `{ en: { auth: { "sign-in-title": 5 } } }` -> `["en.auth.sign-in-title: must be a string"]`.
10. `{ en: { organizations: { "toast-invited": "Invite sent to {mail}" } } }` -> `["en.organizations.toast-invited: unknown placeholder {mail}; allowed: {email}"]`.
11. `{ en: { organizations: { "toast-invited": "Invite sent" } } }` -> `[]` (dropping a placeholder is allowed).
12. `{ en: { organizations: { "toast-invited": "Invite sent to {email" } } }` -> `["en.organizations.toast-invited: not a valid ICU message"]`.
13. `{ en: { uploads: { title: "Files" } } }` (known namespace, absent from B because the module is disabled) -> problems `[]`, and the `en` result has no `uploads` key.
14. `{ en: { auth: { "__proto__": "x", constructor: "y" } } }` -> `["en.auth.__proto__: unknown message key", "en.auth.constructor: unknown message key"]`; afterwards `({} as Record<string, unknown>).x` is `undefined`.
15. Two problems at once (`{ en: { auth: { "sign-in-titel": "x" } }, de: {} }`) -> both lines, in the order `["de: unknown locale", "en.auth.sign-in-titel: unknown message key"]` (locales sorted, then keys sorted).
16. `overrides` is `"x"` or `null` -> `["overrides: must be an object keyed by locale"]`.
17. `messageArguments("Hi {name}, {count, plural, one {# file} other {# files}}")` -> `["count", "name"]`; `messageArguments("Plain")` -> `[]`; `messageArguments("Broken {")` -> `null`.
18. `loadMessages("en")` with a mocked `@/server-registry.generated` (core `{ common: { save: "Save" } }`, module `auth` B.en.auth, overrides `{ en: { auth: { "sign-in-title": "Log in to Acme" } } }`) -> `{ common: { save: "Save" }, auth: { "sign-in-title": "Log in to Acme", "sign-in-description": "Use your email" } }`; `loadMessages("pl")` -> `auth["sign-in-title"]` `"Logowanie"`.
19. Same mock with `projectMessageOverrides = null` -> `loadMessages("en")` equals core plus modules.
20. Same mock with overrides `{ en: { auth: { "sign-in-titel": "x" } } }` -> `loadMessages("pl")` rejects with `MessageOverrideError` whose `name` is `"MessageOverrideError"` and message is `"Invalid message overrides in src/gato.messages.ts:\nen.auth.sign-in-titel: unknown message key"` (a problem in another locale also stops this locale).
21. A module namespace equal to a core key still rejects with `i18n namespace collision: common` (unchanged `mergeMessages`).
22. `request.ts` with requested locale `"de"` -> locale `"pl"` and messages from `loadMessages("pl")`.
23. Generator, project with `src/gato.messages.ts` -> server registry contains the line `export const projectMessageOverrides = () => import("@/gato.messages");`; without it -> `export const projectMessageOverrides = null;`.
24. Generator, locales `["pl", "en"]` -> server registry contains `pl: () => import("@/app/messages/pl.json").then((m) => m.default),` and the `en` line; `src/modules.generated.ts` no longer contains `export const moduleMessages`; `src/server-registry.generated.ts` contains `export const moduleMessages: Record<Locale, MessageLoader[]> = {`.
25. Generator, features `auth` and `uploads` with i18n, locales `["pl", "en"]` -> `messageNamespaces` line is `export const messageNamespaces = ["auth", "uploads"] as const;` and `src/i18n/messages.generated.ts` equals:
    ```
    // generated by GatoJS — do not edit. Run: npm run gato -- generate
    import type core from "@/app/messages/pl.json";
    import type auth from "@/features/auth/i18n/pl.json";
    import type uploads from "@/features/uploads/i18n/pl.json";

    export type GatoMessages = typeof core & {
      auth: typeof auth;
      uploads: typeof uploads;
    };
    ```
26. A type test (`src/i18n/__tests__/message-overrides.types.test.ts`, run by `tsc` in `npm run verify`): `defineMessageOverrides({ en: { auth: { "sign-in-title": "x" } } })` compiles; `// @ts-expect-error` above `defineMessageOverrides({ en: { auth: { "sign-in-titel": "x" } } })`, above `{ de: {} }` and above `{ en: { auth: { "sign-in-title": 1 } } }` is required (an unused directive fails `tsc`).
27. `checkMessageOverrides(root)` on a temporary root without `src/gato.messages.ts` -> `[]`; with a file overriding `auth.sign-in-titel` -> `["src/gato.messages.ts: en.auth.sign-in-titel: unknown message key"]`; on the repository root -> `[]`.
28. Worker: `src/__tests__/architecture/worker-graph-stays-next-free.test.ts` stays green with `src/i18n/load-messages.ts` reachable from the server registry; `npm run verify:modules` (worker build and bundle check) passes.

### Mutations to kill

- `applyMessageOverrides` writes into `base` instead of a copy -> Behavior 1 (base unchanged).
- Precedence reversed (base wins over override) -> Behaviors 1, 18.
- The unknown-key check removed or reduced to the top level -> Behaviors 4, 5.
- `Object.hasOwn` replaced by `in` -> Behavior 14.
- Locale check removed -> Behavior 6.
- String-leaf check removed (object or number accepted) -> Behaviors 7, 8, 9.
- Placeholder subset check removed, or inverted to require all placeholders -> Behaviors 10, 11.
- ICU parse check removed -> Behavior 12.
- Unknown namespace treated like a disabled one -> Behavior 5; disabled namespace reported -> Behavior 13.
- `loadMessages` checks only the requested locale -> Behavior 20.
- Problems not sorted or only the first reported -> Behavior 15.
- Generator always emits `projectMessageOverrides = null`, or always the import -> Behavior 23.
- `enabledEntries` dropped from the moved `moduleMessages` -> Behavior 24 and the existing registry tests.

Gates: `npm run verify`; `npm run verify:modules`; the `gato-code-review` skill.

## T2. Coded better-auth errors and translated defaults

**Branch:** `fix/dx2-auth-error-codes` (into `feat/dx2-message-overrides`) · Depends on: none · Status: todo · Model: sonnet · Security review: yes (touches `src/shared/lib/auth/`, a critical path; only error bodies change, no rule).

Versions: none (integration branch).

Seams:

- Server codes and English messages (status codes unchanged):
  - `src/features/auth/services/signup-policy.ts`: `SIGNUP_DISABLED`, "Sign-up is disabled".
  - `src/features/organizations/services/signup-membership.ts`: `INVITATION_INVALID`, "The invitation is invalid or has expired"; `APP_NOT_CONFIGURED`, `NOT_CONFIGURED_MESSAGE` = "The app is not configured: run npm run admin:create".
  - `src/shared/lib/auth/single-org-guard.ts`: `ORGANIZATION_ADMIN_REQUIRED`, "Managing the organization requires the admin role".
  - `src/shared/lib/auth/index.ts:171`: `SESSION_EXPIRED`, "Session expired"; `bannedUserMessage`: "This account is suspended. Contact the administrator." (code stays better-auth's `BANNED_USER`).
  - `src/shared/lib/auth/impersonation-block.ts`: code `IMPERSONATION_BLOCKED` unchanged, message "This action is not available while you act as another user".
  - `src/shared/lib/auth/org-role-guard-plugin.ts`: add code `INVALID_ORGANIZATION_ROLE`, message unchanged.
  - `src/shared/lib/auth/admin-access.ts`: `forbidden(code: string, message: string): never`; `SUPERADMIN_GRANT_FORBIDDEN` "Only a superadmin can grant the superadmin role", `ADMIN_PANEL_ONLY` "This action is only available in the users panel", `IMPERSONATION_FORBIDDEN` "You cannot impersonate this user", `SERVICE_ACCOUNT_PROTECTED` "Only a superadmin can change a service account", `ACCOUNT_FORBIDDEN` "You do not have access to this account".
- `src/shared/lib/auth/error-messages.ts` (new, client-safe, pure): `export const AUTH_ERROR_MESSAGE_KEYS: Readonly<Record<string, string>>`; `export function authErrorMessageKey(error: { code?: string } | null | undefined): string | null`.
- `src/shared/hooks/use-auth-error-message.ts` (new, `"use client"`): `useAuthErrorMessage(): (error: { code?: string } | null | undefined, fallback: string) => string` (`fallback` is an already translated string).
- `src/features/auth/components/sign-up-form.tsx`, `src/features/organizations/components/create-organization-form.tsx`, `src/features/organizations/components/organization-members.tsx`: use the hook; no `error.message` in UI.
- `src/components/ui/data-table.tsx`: defaults from `useTranslations("common")` (`no-results`, `table.*`); explicit props win.
- `src/app/messages/{pl,en}.json`: keys from the Messages table.
- `src/__tests__/architecture/auth-errors-are-coded.test.ts` (new, core-owned): no string literal with a Polish letter (`ąćęłńóśźżĄĆĘŁŃÓŚŹŻ`) in non-test `.ts` files under `src/shared/lib/auth/`, `src/features/*/services/` and `src/features/*/auth.ts`; every `new APIError(` in those files has an object literal with a `code` property or an identifier bound to one.

Code table (`AUTH_ERROR_MESSAGE_KEYS`): `SIGNUP_DISABLED` -> `core.auth-errors.signup-disabled`; `INVITATION_INVALID` -> `core.auth-errors.invitation-invalid`; `APP_NOT_CONFIGURED` -> `core.auth-errors.app-not-configured`; `ORGANIZATION_ADMIN_REQUIRED` -> `core.auth-errors.organization-admin-required`; `SESSION_EXPIRED` -> `core.errors.session-expired`; `IMPERSONATION_BLOCKED` -> `core.errors.impersonation-blocked`; `BANNED_USER` -> `auth.error-suspended`; `INVALID_ORGANIZATION_ROLE` -> `core.auth-errors.invalid-role`; `USER_ALREADY_EXISTS` and `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` -> `core.auth-errors.user-already-exists`; `PASSWORD_TOO_SHORT` -> `auth.error-password-too-short`; `PASSWORD_TOO_LONG` -> `core.auth-errors.password-too-long`; `INVALID_EMAIL` -> `auth.error-invalid-email`; `ORGANIZATION_ALREADY_EXISTS` and `ORGANIZATION_SLUG_ALREADY_TAKEN` -> `core.auth-errors.organization-already-exists`; `YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION` -> `core.auth-errors.organization-create-forbidden`; `USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION` -> `core.auth-errors.already-member`; `USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION` -> `core.auth-errors.already-invited`; `YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION` -> `core.auth-errors.invite-forbidden`; `INVITATION_LIMIT_REACHED` -> `core.auth-errors.invitation-limit`; `ORGANIZATION_MEMBERSHIP_LIMIT_REACHED` -> `core.auth-errors.membership-limit`; `YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER` -> `core.auth-errors.member-remove-forbidden`; `YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER` -> `core.auth-errors.last-owner`. The `admin-access` codes have no entry (spec open question 3).

### Behaviors

1. `assertSignupAllowed` with public sign-up off and no invitation -> throws `APIError` status `FORBIDDEN`, body `{ code: "SIGNUP_DISABLED", message: "Sign-up is disabled" }`.
2. Sign-up with an unknown or expired `invitationId` -> `FORBIDDEN`, `{ code: "INVITATION_INVALID", message: "The invitation is invalid or has expired" }`.
3. Single-org sign-up with no organization in the database -> `INTERNAL_SERVER_ERROR`, `{ code: "APP_NOT_CONFIGURED", message: "The app is not configured: run npm run admin:create" }`.
4. `assertGlobalAdmin("user")` -> `FORBIDDEN`, `{ code: "ORGANIZATION_ADMIN_REQUIRED", message: "Managing the organization requires the admin role" }`; `assertGlobalAdmin("admin")` -> no throw.
5. A request to `/organization/create` with a stale session (authoritative session missing) -> `401`, body `code` `"SESSION_EXPIRED"`, `message` `"Session expired"`.
6. An impersonated session calling `/change-password` -> `403`, body `{ code: "IMPERSONATION_BLOCKED", message: "This action is not available while you act as another user" }` (unit and the existing integration and e2e assertions on the code keep passing).
7. `admin-access`: an admin granting `superadmin` -> `{ code: "SUPERADMIN_GRANT_FORBIDDEN", message: "Only a superadmin can grant the superadmin role" }`; a closed admin path -> `{ code: "ADMIN_PANEL_ONLY", message: "This action is only available in the users panel" }`; an admin impersonating a superadmin -> `{ code: "IMPERSONATION_FORBIDDEN", message: "You cannot impersonate this user" }`; an admin changing a superadmin -> `{ code: "SERVICE_ACCOUNT_PROTECTED", message: "Only a superadmin can change a service account" }`; an unknown target -> `{ code: "ACCOUNT_FORBIDDEN", message: "You do not have access to this account" }`. Every refusal keeps status `FORBIDDEN` and every allowed case of the existing tests stays allowed.
8. Sign-in of a banned user -> better-auth error code `BANNED_USER`, message `"This account is suspended. Contact the administrator."`; the sign-in form still shows `auth.error-suspended`: pl `"Twoje konto jest zawieszone. Skontaktuj się z administratorem."`, en `"Your account is suspended. Contact an administrator."` (unchanged keys).
9. `/organization/update-member-role` with role `"boss"` -> `BAD_REQUEST`, `{ code: "INVALID_ORGANIZATION_ROLE", message: "Invalid organization role" }`.
10. `authErrorMessageKey({ code: "SIGNUP_DISABLED" })` -> `"core.auth-errors.signup-disabled"`; `{ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" }` -> `"core.auth-errors.user-already-exists"`; `{ code: "SESSION_EXPIRED" }` -> `"core.errors.session-expired"`; `{ code: "SOMETHING_NEW" }` -> `null`; `{}` -> `null`; `null` -> `null`; `{ code: "__proto__" }` -> `null`; `{ code: "toString" }` -> `null`.
11. Every value of `AUTH_ERROR_MESSAGE_KEYS` resolves to a string in both `src/app/messages`/module JSON locales (`pl` and `en`), read from disk in the test.
12. `SignUpForm` in `en`, `authClient.signUp.email` resolves `{ error: { code: "SIGNUP_DISABLED", message: "Sign-up is disabled" } }` -> toast `"Sign-up is disabled"`; in `pl` -> `"Rejestracja jest wyłączona"`.
13. `SignUpForm` in `pl` with `{ error: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", message: "User already exists. Use another email." } }` -> toast `"Konto z tym adresem e-mail już istnieje"`.
14. `SignUpForm` in `pl` with `{ error: { code: "SOMETHING_NEW", message: "Raw server text" } }` -> toast `"Nie udało się utworzyć konta"`; no toast contains `"Raw server text"`. Same with `{ error: { message: "Raw server text" } }` (no code).
15. `CreateOrganizationForm` in `en` with `ORGANIZATION_SLUG_ALREADY_TAKEN` -> toast `"An organization with this name already exists"`; in `pl` -> `"Organizacja o tej nazwie już istnieje"`; with `ORGANIZATION_ADMIN_REQUIRED` in `pl` -> `"Zarządzanie organizacją wymaga roli administratora"`; with an unknown code in `en` -> `"Something went wrong. Please try again."`.
16. `OrganizationMembers` invite in `en` with `USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION` -> toast `"This person has already been invited"`; with an unknown code -> `"Could not send the invitation"`; remove member in `pl` with `IMPERSONATION_BLOCKED` -> `"Ta czynność jest niedostępna, gdy działasz jako inny użytkownik. Wróć najpierw do własnego konta."`; update role in `en` with `YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER` -> `"You cannot leave the organization as its only owner"`.
17. `DataTable` with no rows and no `emptyMessage` in `en` -> `"No results"`; in `pl` -> `"Brak wyników"`; with `emptyMessage="Nothing here"` -> `"Nothing here"`.
18. `DataTablePagination` page 1, size 10, total 42, no label props: `en` -> `"1–10 of 42"`, `"Rows per page"`, `"Previous"`, `"Next"`; `pl` -> `"1–10 z 42"`, `"Wierszy na stronę"`, `"Poprzednia"`, `"Następna"`; with `nextLabel="Forward"` -> `"Forward"`.
19. Every key in the Messages table of T2 exists in both `pl` and `en` with the literal text of the table (the existing parity test plus a table test).
20. The architecture test on the repository -> `[]`; on a fixture `throw new APIError("FORBIDDEN", { message: "Brak dostępu" })` in `src/shared/lib/auth/x.ts` -> two problems: `src/shared/lib/auth/x.ts:1: Polish text in a server error` and `src/shared/lib/auth/x.ts:1: APIError without a code`.
21. Only if spec open question 2 is accepted: `serviceMode.dialog-description` with `name` `"Acme"` -> en `"You are changing data of organization Acme in service mode."`, pl `"Zmieniasz dane organizacji Acme w trybie serwisowym."`.

### Mutations to kill

- A `code` removed from any server error -> Behaviors 1 to 9.
- `authErrorMessageKey` uses `in` instead of `Object.hasOwn` -> Behavior 10 (`toString`, `__proto__`).
- The hook falls back to `error.message` -> Behavior 14.
- A wrong table entry (for example `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` missing) -> Behaviors 13, 11.
- `DataTable` ignores explicit props -> Behaviors 17, 18.
- Any changed `admin-access` decision (a refusal turned into an allow or a different status) -> Behavior 7 and the existing critical tests; the gate's `allowed` list stays as is.

Gates: `npm run verify`; `npm run test:integration` (auth hooks and signup run against the database); `npx playwright test e2e/impersonation.spec.ts` after `npm run build`; the `gato-code-review` and `gato-security-review` skills.

## T3. Email copy from i18n, overridable, in the worker too

**Branch:** `feat/dx2-email-copy` (into `feat/dx2-message-overrides`) · Depends on: T1 · Status: todo · Model: sonnet · Security review: yes (`sensitive` must not be lost, subject header injection, worker bundle).

Versions: none (integration branch).

Seams:

- `src/shared/lib/mail/define-email.ts`: `export type EmailTranslator = (key: string, values?: Record<string, string | number>) => string`; `EmailContext` gains `t: EmailTranslator`; `messages` option unchanged.
- `src/shared/lib/mail/email-messages.ts` (new, worker-safe): `export function emailMessagesPath(id: string): string` (`"auth.password-reset"` -> `"auth.emails.password-reset"`); `export function createEmailTranslator(input: { id: string; locale: Locale; messages: Record<string, unknown> }): EmailTranslator` (formats with `intl-messageformat`; throws `MailOptionsError` on a missing key).
- `src/shared/lib/mail/send-email.ts` (`composeFromTemplate`): loads `loadMessages(locale)` (lazy import, as for the server registry) and passes `t` built from the original template's id; the replacement template from `overrideEmail` gets the same `t`.
- `src/shared/lib/mail/emails/password-reset.tsx`, `organization-invitation.tsx`, `welcome-set-password.tsx`, `src/features/users/emails/impersonation-notice.tsx`: no inline copy; read `t(...)`; `sensitive`, ids, props schemas and the `organizationName` newline replacement in the invitation subject unchanged.
- `src/features/auth/i18n/{pl,en}.json`, `src/features/organizations/i18n/{pl,en}.json`, `src/features/users/i18n/{pl,en}.json`: `emails` keys from the T3 Messages table.

### Behaviors

1. Password reset in `pl` (with `captureMail()`) -> subject `"Zresetuj hasło"`; html contains `"Otrzymaliśmy prośbę o zresetowanie hasła do Twojego konta."` and `"Link wygaśnie za 48 godzin."`; entry `sensitive: true`.
2. Password reset in `en` -> subject `"Reset your password"`; html contains `"Click the button below to set a new password:"`.
3. With project overrides `{ en: { auth: { emails: { "password-reset": { subject: "Reset your Acme password" } } } } }` (mocked `projectMessageOverrides`) -> `en` subject `"Reset your Acme password"`, html still contains `"We received a request to reset the password for your account."`; `pl` subject `"Zresetuj hasło"`.
4. Invitation in `en`, `organizationName: "Acme"`, `inviterName: "Ann"` -> subject `"Invitation to Acme"`, html contains `"Ann invites you to the organization Acme."`; without `inviterName` -> `"You have been invited to the organization Acme."`; in `pl` without inviter -> `"Zaproszono Cię do organizacji Acme."`.
5. Invitation `organizationName: "Acme\nBcc: x@example.com"` -> subject `"Invitation to Acme Bcc: x@example.com"` (no line break).
6. Override `{ en: { organizations: { emails: { invitation: { subject: "Join {organizationName} on Acme" } } } } }` with `organizationName: "Beta"` -> subject `"Join Beta on Acme"`.
7. Welcome in `pl`, `name: "Ola"`, project name `"Gato Project"` -> subject `"Witamy w Gato Project"`, html contains `"Cześć Ola,"`; without `name` -> `"Cześć,"`; in `en` with `name: "Ann"` -> `"Hi Ann,"`.
8. Impersonation notice in `en`, `actor: "service-team"`, `organizationName: "Acme"`, `startedAt: "2026-12-15 10:00"`, `latestEndAt: "2026-12-15 11:00"`, `contact: "help@example.com"` -> subject `"The support team signed in to your account"`; html contains `"The support team signed in to your account 2026-12-15 10:00 in Acme."`, `"The session lasts until 2026-12-15 11:00 at the latest."`, `"If you did not expect this, contact help@example.com."`; `actor: "administrator"` in `pl` -> subject `"Administrator Twojej organizacji otworzył Twoje konto"`; without `contact` -> html does not contain `"skontaktuj"`.
9. A prop value with ICU-looking text (`organizationName: "{x} 'quoted'"`) -> subject `"Invitation to {x} 'quoted'"` (values are not parsed).
10. A template that calls `t("missing")` -> `sendEmail` rejects with `MailOptionsError` and message `"Missing email message auth.emails.password-reset.missing (en)"`.
11. `overrideEmail(passwordResetEmail, { subject: ({ t }) => \`${t("subject")}!\`, render: ... })`registered under`modules.auth.emails["auth.password-reset"]`-> subject`"Reset your password!"`, `sensitive: true`.
12. A project email with inline `messages` (`{ en: { subject: "Report" } }`) and no i18n keys -> subject `"Report"`; its `t` is present and throws only when called.
13. `emailMessagesPath("users.impersonation-notice")` -> `"users.emails.impersonation-notice"`.
14. Worker: the impersonation subscriber composes the notice with project overrides applied (unit test with the mocked registry: override `users.emails.impersonation-notice.subject-administrator` = `"Your admin opened your account"` -> captured subject `"Your admin opened your account"`); `npm run verify:modules` passes with `intl-messageformat` in the worker bundle and no React importer outside the mail paths.
15. The existing tests `src/shared/lib/mail/emails/__tests__/core-emails.test.ts` and `src/features/users/emails/__tests__/*.test.tsx` keep their literal expectations (copy unchanged).

### Mutations to kill

- `t` scoped to a fixed namespace instead of the template id's path -> Behaviors 4, 7, 8 (three different modules).
- Overrides not applied in mail (base messages loaded without `projectMessageOverrides`) -> Behaviors 3, 6, 14.
- Newline replacement removed from the invitation subject -> Behavior 5.
- `inviterName` branch inverted -> Behavior 4.
- `name` branch in welcome inverted -> Behavior 7.
- `contact` paragraph always rendered -> Behavior 8.
- Missing-key error swallowed (returns the key) -> Behavior 10.
- `sensitive` dropped by the compose change -> Behaviors 1, 11.

Gates: `npm run verify`; `npm run verify:modules`; `npm run test:integration` (subscriber and mail outbox); the `gato-code-review` and `gato-security-review` skills.

## T4. Docs, catalog section, ADR, versions, pull request

**Branch:** `docs/dx2-message-overrides` (into `feat/dx2-message-overrides`; then `feat/dx2-message-overrides` into `main`) · Depends on: T1, T2, T3 · Status: todo · Model: sonnet.

Versions: the bump listed in `## Versions`.

Seams:

- `packages/gato-cli/src/generate/extension-points.ts`: a text-only `Messages` section in `EXTENSION_POINTS.md` after `Email templates`, sentence: "Override any message of core and modules per locale in `src/gato.messages.ts` with `defineMessageOverrides`; keys live in `src/app/messages/` and `src/features/<module>/i18n/`. Email copy is under `<module>.emails.<name>`." No table.
- `.agents/skills/gato-extend/SKILL.md`: "Change a message or email text" (file, example, ICU quoting, disabled modules, do not eject JSON). `.agents/skills/gato-new-module/SKILL.md` "Send an email": prefer `t` with `<module>.emails.<name>` keys over inline `messages`.
- ADR (next free number at merge; 97 if nothing lands first): "Projects override messages in src/gato.messages.ts and core email copy is i18n"; row in `docs/adrs/README.md`.
- Release note: `src/gato.messages.ts`, `defineMessageOverrides`, `EmailContext.t`, new `APIError` codes, `intl-messageformat` dependency, the changed English `APIError` messages, the "Message keys" heading (experimental surface, spec D12).
- Docs site (`gatojs-docs`, separate pull request after merge): i18n guide section "Override core messages", email guide note on `t`.

### Behaviors

1. `EXTENSION_POINTS.md` after `npm run gato -- generate` contains `## Messages` and `src/gato.messages.ts`, and `npm run gato -- generate` leaves no diff.
2. `gato-extend` contains `defineMessageOverrides`, `src/gato.messages.ts` and `<module>.emails.<name>`; `gato-new-module` contains `emails.<name>` and `t(`.
3. The release note lists literally: `src/gato.messages.ts`, `defineMessageOverrides`, `SIGNUP_DISABLED`, `INVITATION_INVALID`, `ORGANIZATION_ADMIN_REQUIRED`, `SESSION_EXPIRED`, `intl-messageformat`, `Message keys`.
4. `gato/modules/core.json` `version` is the planned minor and `dependencies` has `intl-messageformat`; `packages/gato-cli/package.json` is `0.32.0`; no other manifest changes; `.gato/state.json` `gatoFormat` stays `18`.
5. A project created by `create-gato-app` from this branch, with a `src/gato.messages.ts` that overrides `auth.sign-in-title` in `en`, shows the override on `/en/sign-in` and passes `npm run verify` (manual smoke, recorded in the pull request).

### Mutations to kill

- Docs-only task; the existing docs tests (`src/__tests__/architecture/` docs and catalog tests) and Behaviors 1 to 4 act as checks.

Gates: `npm run verify`; the `gato-code-review` skill.

## Versions

| File                             | Change                                                                                                     | Why                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `gato/modules/core.json`         | minor, 0.69.0 -> 0.70.0 (or the next free minor on `main` at merge; the uuid-ids plan also targets 0.70.0) | override loader and check, generated message type, email copy in i18n, coded auth errors, `intl-messageformat` |
| `packages/gato-cli/package.json` | minor, 0.31.0 -> 0.32.0                                                                                    | server registry message exports, `src/gato.messages.ts` detection, `messages.generated.ts`, `Messages` section |
| module manifests                 | none                                                                                                       | auth, organizations and users are core                                                                         |
| `packages/create-gato-app`       | none                                                                                                       | no starter file; an absent `src/gato.messages.ts` means no overrides                                           |
| `gatoFormat`                     | none (stays 18)                                                                                            | no state or catalog key change                                                                                 |

## Risks and follow-ups

- R1. The uuid-ids work also targets core 0.70.0; whichever merges second takes the next minor.
- R2. Project code that imported `moduleMessages` from `@/modules.generated` keeps working through `export *`; code that imported `MessageLoader` from there too.
- R3. Follow-up, not in this plan: a `gato doctor` line that reports overrides of keys removed by the last `gato update` with the release note link (today `tsc` reports them).
