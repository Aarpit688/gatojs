# Public mail API, stage 2: plan

Spec: [`2026-12-13-mail-api.md`](../specs/2026-12-13-mail-api.md) (D1 to D13, decided) and the addendum [`2026-12-14-mail-api-stage-2.md`](../specs/2026-12-14-mail-api-stage-2.md) (D14 to D25, accepted by the owner on 2026-12-13 as recommended; this plan follows them). Base: `main` at `574497d0` (core 0.65.0, jobs 0.10.0, storage 0.2.0, `packages/env` 0.4.0, `packages/gato-cli` 0.28.0, `gatoFormat` 16). Task mode: strict (`gato/gato.json`).

Integration branch: `feat/mail-stage-2` (created from `origin/main` before the first task). Tasks merge into it without bumping versions; the final pull request `feat/mail-stage-2` into `main` bumps once (see Versions) and carries the release note.

The stage-1 plan [`2026-12-13-mail-api.md`](2026-12-13-mail-api.md) already holds detailed seams and Behaviors for T4, T5, T7 and T8. They stay valid where this plan does not replace them; each task below says which stage-1 Behaviors apply verbatim and lists only the deltas. The test writer reads both.

## Process per task

1. `test-writer` writes the tests from the Behaviors and shows the red run for the right reason (a missing export or a wrong value, never an import error).
2. `.gato/phase` = `implement` in the implementer's worktree; a different agent makes the tests green, tests locked.
3. `test-reviewer` runs its checklist, then once at the end `npm run test:mutation:task -- <changed production files> --concurrency 4`; equivalent mutants go to one cleanup round, `allowed` entries are proposed for a human. Rules that need a mutation test live in `.ts` files under `src/shared/lib/mail/`, `services/`, `contracts/` or `scripts/lib/` (Stryker does not cover `.tsx`, `src/features/jobs/jobs.ts` or `src/features/jobs/worker/**`).
4. Gates as listed per task. Lessons from stage 1 apply unchanged: shipped-path tests import only shipped files; every integration run that touches the queue sets `INTEGRATION_DATABASE_URL` and `INTEGRATION_REDIS_URL` to containers of its own; new files under `src/shared/lib/mail/` stay worker-safe and read `env` and the server registry lazily (registry cycle, `send-email.ts:188`); one heavy process at a time (`lockf /tmp/gato-heavy.lock`); at most two lanes.

Suggested models: `sonnet` for implementation, tests and docs; `opus` only where noted (queue semantics, attachment security). The `test-writer` and `test-reviewer` of an `opus` task may stay on `sonnet`; the `gato-security-review` of T4, T5 and T7 runs on `opus`.

## Messages and locale

| Key | pl | en | Task |
| --- | --- | --- | --- |
| `mail.errors.queue-failed` | Nie udało się zakolejkować wiadomości | The email could not be queued | T4 |
| `mail.errors.too-large` | Wiadomość jest za duża | The email is too large | T4 |
| `mail.errors.attachment-not-found` | Nie znaleziono załącznika | Attachment not found | T7 |
| `mail.errors.attachment-forbidden` | Brak dostępu do załącznika | No access to the attachment | T7 |
| `mail.errors.attachment-type` | Niedozwolony typ załącznika | This attachment type is not allowed | T7 |
| `devtools.mail.title` | Poczta | Mail | T8 |
| `devtools.mail.empty` | Brak wiadomości w tym żądaniu | No mail sent in this request | T8 |
| `devtools.mail.content-hidden` | Treść ukryta: wiadomość zawiera tajny link | Content hidden: the message carries a secret link | T8 |

`MAIL_ERROR_CODES` and `MAIL_ERROR_MESSAGE_KEYS` (`src/shared/lib/mail/errors.ts`) gain each code with its key in the task that adds it; `mail.attachments-unsupported` keeps its key and from T7 means "no attachment source is installed". The email footer of T9 is project text from `gato.config.ts` (D17), not a key.

## Waves

| Wave | Tasks | Notes |
| --- | --- | --- |
| 1 | T4 (opus) ∥ T9a (sonnet) | T4 rewrites the delivery part of `send-email.ts` and adds `observe.ts`; T9a touches only config, catalog and generator (`gato-config.ts`, `packages/gato-cli`, `extension-points.json` files). No shared file. |
| 2 | T5 (sonnet) ∥ T8 (sonnet) | T5 owns `send-email.ts` compose, `define-email.ts`, `render.ts` and the layout (organization context plus the T9 runtime: branding, overrides, public layout). T8 edits only `observe.ts` (from T4), `src/shared/lib/devtools/kinds.ts` and `src/features/devtools/**`. |
| 3 | T7 (opus) | Attachments: `send-email.ts` input and delivery, the queue payload, the job handler, the source registry. Needs T4 and T5 (same files). |
| 4 | T10 (sonnet) | ADR, docs, skill text, catalog regeneration check, versions, release note; then the final pull request. |

## T4. Queued delivery through `jobs`

**Branch:** `feat/mail-queue` (into `feat/mail-stage-2`) · Depends on: none · Status: todo · Model: opus · Security review: yes.

Versions: none (integration branch).

Seams: as in the stage-1 plan, T4 (`src/shared/lib/mail/queue.ts` `enqueueMail`, `send-email.ts` fields `delivery`, `idempotencyKey`, `tx`, `organizationId`, `src/features/jobs/services/send-mail-job.ts` `runSendMail`, `src/features/jobs/contracts/send-mail.schemas.ts` `SendMailPayload`, jobs `jobs.send-mail` and `jobs.send-system-mail` with `attempts: 5`, `backoff: { type: "exponential", delayMs: 30_000 }`, `src/features/jobs/extension-points.json` rows). Deltas:

- Both jobs add `retain: { completed: { ageSeconds: 3600 }, failed: { ageSeconds: 604800 } }` (D15).
- `src/shared/lib/mail/observe.ts` (new, internal): `observeMail(entry: CapturedMail): void`, the one point where a decided mail is reported (D14, D25). The tap reads it; T8 adds the console probe here. `send-email.ts` calls it once per call, after the delivery decision.
- `tap.ts`: the tap no longer short-circuits before the decision. Under an active tap, `sendEmail` decides as in production, really enqueues when it queues (the test installs `createMemoryJobRuntime`), and replaces only the provider call; `runSendMail` under an active tap neither delivers nor records (D14). `failWith` still applies to direct delivery only.
- `src/features/users/subscribers.ts`: the notice passes `organizationId: event.organizationId` (D16).

### Behaviors

Stage-1 T4 Behaviors 1 to 18 apply verbatim. Added:

19. Under `captureMail()` with a memory job runtime, `sendEmail({ template: test.greeting, to: "ann@example.com", props, organizationId: "org-a" })` -> result `{ ok: true, queued: true, id: null }`; `sent` holds one entry with `delivery: "queued"`, `organizationId: "org-a"`, `subject: "Hello Ann"`; the runtime holds one `jobs.send-mail` entry; after `drain()` `sent.length` is still `1` and the provider mock was not called.
20. Under `captureMail()` without a jobs runtime: default `auto` -> entry `delivery: "direct"`, result `{ ok: true, queued: false, id: null }`; `delivery: "queued"` -> result `{ ok: false, code: "mail.queue-failed" }` and an entry with `error: "mail.queue-failed"`.
21. Under `captureMail()` with `MAIL_PROVIDER=console` and `delivery: "direct"` -> entry `delivery: "console"`.
22. `captureMail({ fail: "mail.provider-failed" })` with a queued mail -> result `{ ok: true, queued: true, id: null }` (failure applies to direct only); with `delivery: "direct"` -> `{ ok: false, code: "mail.provider-failed" }`.
23. `createJobRegistry` over the real `jobs.ts`: `jobs.send-mail` and `jobs.send-system-mail` have `retain` `{ completed: { ageSeconds: 3600 }, failed: { ageSeconds: 604800 } }`.
24. Impersonation notice under `captureMail()` with a memory job runtime, event for `org-a` -> one entry `templateId: "users.impersonation-notice"`, `delivery: "queued"`, `organizationId: "org-a"`; no logger warning about an organization scope.
25. The three core auth mails under `captureMail()` with a memory job runtime -> entries `delivery: "direct"` and `sensitive: true`; runtime entries `[]`.

### Mutations to kill

Stage-1 T4 list, plus:

- Recording `"direct"` for a queued mail, or recording twice (decision and handler) -> behaviors 19, 21.
- Skipping the enqueue under the tap, or applying `failWith` to queued mail -> behaviors 19, 20, 22.
- Dropping `retain` or changing its numbers -> behavior 23.
- Removing `organizationId` from the notice call -> behavior 24.

Gates: `npm run verify`; `npm run test:integration`; `npm run verify:modules`; `gato-code-review`; `gato-security-review` (opus).

## T9a. Branding and template-override configuration, `emails` catalog kind

**Branch:** `feat/mail-branding-config` (into `feat/mail-stage-2`) · Depends on: none · Status: todo · Model: sonnet · Security review: no (config validation only).

Versions: none (integration branch).

Seams:

- `src/shared/lib/modules/gato-config.ts`: `GatoBranding.email?: GatoEmailBranding` with `GatoEmailBranding = { logo?: GatoEmailLogo; colors?: Partial<Record<EmailColor, string>>; footer?: Partial<Record<Locale, string>> }`, `GatoEmailLogo = { src: string; alt: string; width: number; height: number }`, `EmailColor = "background" | "surface" | "text" | "muted" | "accent" | "border"`; `GatoModuleConfig.emails?: Record<string, GatoEmailOverride | null>` with `GatoEmailOverride = { replace: () => Promise<{ default: unknown }> }`; `ProjectGatoModuleConfig.emails?: CatalogKeyedMap<EmailTemplateId, GatoEmailOverride | null>`. `brandingProblems` and `moduleProblems` extended (rules below).
- `src/shared/lib/modules/email-branding.ts` (new, pure): `DEFAULT_EMAIL_COLORS: Record<EmailColor, string>` (`background: "#f6f9fc"`, `surface: "#ffffff"`, `text: "#525f7f"`, `muted: "#8898aa"`, `accent: "#1a1a2e"`, `border: "#e6ebf1"`); `resolveEmailBranding(branding: GatoBranding, appUrl: string): ResolvedEmailBranding` (`{ logo: { src: string; alt: string; width: number; height: number } | null; colors: Record<EmailColor, string>; footer: Partial<Record<Locale, string>> }`).
- `packages/gato-cli/src/generate/extension-points.ts`: `CatalogKind` `"emails"`, `CATALOG_KINDS`, `FILE_KEY_TO_KIND` (`emails: "emails"`), `MARKDOWN_SECTIONS` (heading `Email templates`, sentence "Replace under `modules.<module>.emails` in `src/gato.config.ts` with `overrideEmail`.", after `Mail`), generated type `EmailTemplateId`; the gato-config key generator includes `emails`.
- Catalog rows: `src/features/auth/extension-points.json` `auth.password-reset`; `src/features/users/extension-points.json` `users.welcome`, `users.impersonation-notice`; `src/features/organizations/extension-points.json` `organizations.invitation` (each `stability: "stable"`).
- `npm run gato -- generate` regenerates `EXTENSION_POINTS.md` and `src/extension-points.generated.ts`.

### Behaviors

1. `resolveEmailBranding({}, "https://app.example.com")` -> `{ logo: null, colors: { background: "#f6f9fc", surface: "#ffffff", text: "#525f7f", muted: "#8898aa", accent: "#1a1a2e", border: "#e6ebf1" }, footer: {} }`.
2. `branding.email.logo.src: "/mail-logo.png"`, `APP_URL` `"https://app.example.com/"` -> `logo.src` `"https://app.example.com/mail-logo.png"`; `src: "https://cdn.example.com/l.png"` -> unchanged.
3. No `branding.email.logo`, `branding.logo.src: "/logo.png"` -> email logo `src` `"https://app.example.com/logo.png"` with the same `alt`, `width`, `height`; `branding.logo.src: "/logo.svg"` -> `logo: null`; `"/logo.PNG"`, `"/logo.jpeg"`, `"/logo.webp"`, `"/logo.gif"` -> used.
4. `colors: { accent: "#0a7cff" }` -> `accent` `"#0a7cff"`, other colors the defaults.
5. `gatoConfigProblems`: `colors.accent: "blue"` -> `branding.email.colors.accent: must be a #rrggbb color: blue`; `"#fff"` -> same message with `#fff`; `logo.src: "http://x.example/l.png"` -> `branding.email.logo.src: must be an https:// URL or start with a single "/": http://x.example/l.png`; `"//x.example/l.png"` -> same rule; `footer.en` of 301 characters -> `branding.email.footer.en: must be at most 300 characters`; `footer.pl` containing `<` -> `branding.email.footer.pl: must be plain text without < or >`; `footer.de` in a project with locales `pl`, `en` -> `branding.email.footer.de: unknown locale: de`; a 300-character footer passes.
6. `modules.users.emails["users.unknown"]: { replace }` -> `modules.users.emails.users.unknown: unknown email template: users.unknown`; `modules.users.emails["auth.password-reset"]` -> `modules.users.emails.auth.password-reset: email template auth.password-reset belongs to module auth`; `modules.auth.emails["auth.password-reset"]: { replace: () => import("x") }` -> no problem; `null` -> no problem.
7. Generator: a catalog with one `emails` row `auth.password-reset` renders `## Email templates`, the sentence above and the row ``| `auth.password-reset` | auth | stable | ... |``; section order `Mail`, `Email templates`, `Dev console tabs`; `EmailTemplateId` union is `"auth.password-reset"`.
8. On the repository, `npm run gato -- generate` leaves no diff after the task's commit; `EmailTemplateId` is `"auth.password-reset" | "organizations.invitation" | "users.impersonation-notice" | "users.welcome"`.
9. `gato-config-keys-exist` architecture test fails for a scratch config naming an `emails` key that is not in the catalog.

### Mutations to kill

- Hex check accepting 3-digit or named colors, or the footer length bound off by one -> behavior 5.
- Using the SVG app logo, or not prefixing `APP_URL`, or doubling the slash -> behaviors 2, 3.
- Accepting an override under the wrong module -> behavior 6.
- The generator placing `Email templates` elsewhere or leaking rows into `Mail` -> behavior 7.

Gates: `npm run verify`; `npm run verify --prefix packages/gato-cli`; `npm run gato -- doctor --files`; `gato-code-review`.

## T5. Organization context, sender, branding and overrides in the layout

**Branch:** `feat/mail-layout-context` (into `feat/mail-stage-2`) · Depends on: T4, T9a · Status: todo · Model: sonnet · Security review: yes (caller-supplied `organizationId`, header injection, override cannot drop `sensitive`).

This is stage-1 T5 plus the runtime half of T9 (owner asked to pair them: both edit `EmailLayout`, `send-email.ts` and `define-email.ts`).

Versions: none (integration branch).

Seams: stage-1 T5 seams (`organizationId` brands, `replyTo`, `senderName`, `loadOrganizationName`, `parseSender`, `buildFrom`, `OutgoingMessage.replyTo`). Added:

- `src/shared/lib/mail/layout-context.ts` (new): `MailLayoutContext = { projectName: string; organizationName: string | null; logo: ResolvedEmailBranding["logo"]; colors: Record<EmailColor, string>; footer: string }`; `resolveLayoutContext(input: { locale: Locale; organizationName: string | null; branding: GatoBranding; appUrl: string; projectName: string }): MailLayoutContext` (pure; footer = `footer[locale] ?? footer.en ?? projectName`).
- `src/shared/lib/mail/render.ts`: `renderEmail(element, layout: MailLayoutContext)` wraps the element in `MailLayoutProvider`.
- `src/shared/lib/mail/layout.tsx` (new public entry, added to `PUBLIC_ENTRIES` in `scripts/lib/architecture/mail-public-surface.ts`): `EmailLayout({ preview, locale, children })` and `EmailButton({ href, children })` read the context; `emails/components/email-layout.tsx` re-exports or is removed (core templates import the public one).
- `src/shared/lib/mail/define-email.ts`: optional `messages: Partial<Record<Locale, M>> & { en: M }` on the definition; render and subject contexts gain `messages: M` (picked for the locale) and `organizationName: string | null` (D20). The three core templates and the impersonation notice move their copy into `messages` with the text unchanged.
- `src/shared/lib/mail/override.ts` (new): `overrideEmail<S, M>(original: EmailDefinition<S, M>, parts: { subject; render; text? }): EmailDefinition<S, M>` (keeps `id`, `props`, `messages`, `sensitive`); `resolveTemplate(definition, config: GatoConfig): Promise<EmailDefinition>` loads `modules.<owner>.emails.<id>.replace`, where `<owner>` is the part of the id before the dot; exported `overrideEmail` from `@/shared/lib/mail`.
- `send-email.ts`: compose validates props with the original schema, then renders the resolved template; `sensitive` = original or replacement; branding and `gatoConfig` read lazily from the same import as `env`.
- `src/features/users/emails/impersonation-notice.tsx`: uses `EmailLayout` (D21).

### Behaviors

Stage-1 T5 Behaviors 1 to 11 apply verbatim. Added:

12. No `branding` config, password reset in `pl` under `captureMail()` -> html contains `#1a1a2e`, `#525f7f`, `Zresetuj hasło` and `Gato Project`, and no `<img`.
13. `branding.email = { logo: { src: "/mail-logo.png", alt: "Acme", width: 120, height: 40 }, colors: { accent: "#0a7cff" }, footer: { en: "Acme Ltd, 1 Main St" } }`, `APP_URL` `"https://app.example.com"`, password reset in `en` -> html contains `src="https://app.example.com/mail-logo.png"`, `alt="Acme"`, `#0a7cff`, `Acme Ltd, 1 Main St`, and not `#1a1a2e`; in `pl` the footer is `Acme Ltd, 1 Main St` (fallback to `en`).
14. `resolveLayoutContext` with `footer: {}` -> `footer: "Gato Project"`; with `footer: { pl: "Stopka" }` and locale `pl` -> `"Stopka"`.
15. `organizationId: "org-a"` (`Acme`) and the branding of 13 -> html contains both `Acme` (organization line) and `Gato Project`.
16. Override: `modules.auth.emails["auth.password-reset"] = { replace }` loading `overrideEmail(passwordResetEmail, { subject: () => "Custom reset", render: ... "Custom body" })` -> entry `subject: "Custom reset"`, `templateId: "auth.password-reset"`, `sensitive: true`, html contains `Custom body`; with a memory job runtime the mail is `delivery: "direct"`.
17. A replacement whose module exports a definition with another id (`users.welcome`) -> `sendEmail` rejects with `MailOptionsError` naming `auth.password-reset`; no provider call.
18. A replacement with `sensitive: false` over a sensitive original -> entry `sensitive: true` (cannot be weakened).
19. Props `{ resetUrl: "not-a-url" }` with a replacement installed -> rejects with `MailPropsError` (original schema applies).
20. A subject context reads `organizationName`: a test template with `subject: ({ organizationName }) => "Invoice from " + (organizationName ?? "us")` and `organizationId: "org-a"` -> subject `Invoice from Acme`; without `organizationId` -> `Invoice from us`.
21. Impersonation notice under `captureMail()` -> html contains `#1a1a2e` and the project name footer; text of the notice unchanged (stage-1 literal `Ktoś z zespołu wsparcia otworzył Twoje konto` as subject in `pl`).
22. Architecture: `@/shared/lib/mail/layout` is importable from `src/features/x/emails/a.tsx`; `@/shared/lib/mail/emails/components/email-layout` from a feature is still refused; the worker graph stays clean.

### Mutations to kill

Stage-1 T5 list, plus:

- `sensitive` from the replacement only (`||` to `??` or dropping the original) -> behavior 18.
- Validating props with the replacement's schema or skipping validation -> behavior 19.
- Skipping the id check of a replacement -> behavior 17.
- Footer fallback order changed (`projectName` before `en`) -> behaviors 13, 14.
- Branding resolved per template instead of per call (the provider missing) -> behaviors 12, 13.

Gates: `npm run verify`; `npm run test:integration`; `npm run verify:modules`; `gato-code-review`; `gato-security-review` (opus); one screenshot pass of the password-reset mail in mailpit, default and branded (`gato-ui-screenshots`, `/en`).

## T8. Dev console `Mail` tab

**Branch:** `feat/mail-devtools-tab` (into `feat/mail-stage-2`) · Depends on: T4 · Status: todo · Model: sonnet · Security review: via the `gato-ship` diff trigger.

Versions: none (integration branch).

Seams: stage-1 T8 seams, with the probe call in `src/shared/lib/mail/observe.ts` instead of `send-email.ts`. `MailEntryData` gains `attachments: { filename: string; contentType: string }[]` (empty until T7 lands; T7 fills it). The preview renders `html` in `<iframe sandbox="" srcDoc={html}>` (D25).

### Behaviors

Stage-1 T8 Behaviors 1 to 8 apply verbatim (delivery values `direct`, `queued`, `console` as decided by T4). Added:

9. The tab's preview element for a non-sensitive row has `sandbox=""` (empty attribute) and `srcdoc` containing `Hello Ann`; a sensitive row renders no iframe and shows `Content hidden: the message carries a secret link` (`en`) / `Treść ukryta: wiadomość zawiera tajny link` (`pl`).
10. `observeMail` with no tap and no sink -> no error, no allocation of `MailEntryData` (the probe `build` spy not called).

### Mutations to kill

Stage-1 T8 list, plus:

- A non-empty `sandbox` value (for example `allow-scripts`) or an iframe for a sensitive row -> behavior 9.

Gates: `npm run verify`; `npm run test:e2e` (`dev-console` project); `scripts/check-devtools-stripped.ts`; `gato-code-review`; one screenshot pass of the tab (`/en`).

## T7. Attachments

**Branch:** `feat/mail-attachments` (into `feat/mail-stage-2`) · Depends on: T4, T5 · Status: todo · Model: opus · Security review: yes (cross-organization access, key traversal, file type, size).

Versions: none (integration branch).

Seams: stage-1 T7 seams, changed by D22 to D24:

- `src/shared/lib/mail/attachments.ts`: `MailAttachment = { filename: string; contentType: string; content: Uint8Array } | { filename: string; contentType: string; source: string; key: string; organizationId: string | null }`; `validateAttachments(list): MailErrorCode | null` (count at most 10, base-name filename of 1 to 255 characters without `/`, `\`, CR, LF, type in `MAIL_ATTACHMENT_TYPES`, extension matching the type); `resolveAttachments(list, organizationId, sources): Promise<ResolvedAttachment[] | MailErrorCode>`; `MAIL_ATTACHMENT_TYPES: Record<string, readonly string[]>` (type to extensions: `application/pdf` `pdf`; `image/png` `png`; `image/jpeg` `jpg`, `jpeg`; `image/gif` `gif`; `image/webp` `webp`; `text/plain` `txt`; `text/csv` `csv`; `text/calendar` `ics`; the Word type `docx`; the Excel type `xlsx`).
- `src/shared/lib/mail/attachment-sources.ts`: `defineMailAttachmentSource({ read(reference, organizationId): Promise<Uint8Array | null> })`; read from `moduleMailAttachmentSources` lazily.
- `packages/gato-cli/src/generate/registry.ts`: collects `src/features/<x>/mail-attachments.ts` (`mailAttachmentSources`) into `server-registry.generated.ts` as `moduleMailAttachmentSources` (worker-safe, `enabledEntries` with `gatoConfig`).
- `src/features/storage/mail-attachments.ts` (new): source `storage` over `getObject(organizationScope({ organizationId }) | globalScope(), key)`; `InvalidStorageKeyError` and `StorageScopeError` map to `mail.attachment-forbidden`.
- `packages/env/src/core-env-schema.ts`: `MAIL_MAX_MESSAGE_BYTES` (integer 1 to 41,943,040, default 10,485,760), `CORE_ENV_NAMES`, `.env.example`.
- In-memory attachments force direct delivery under `auto`; with `queued` they throw `MailOptionsError`. Queued payloads (`SendMailPayload.attachments`) hold references only; `runSendMail` resolves them in the worker; a missing object there is a non-retryable `JobFailure`.
- `OutgoingMessage.attachments` for SMTP (`{ filename, content: Buffer, contentType }`) and Resend (`{ filename, content: Buffer }`).
- `MailAttachmentReference.key` must come from a record the caller is allowed to read (for example an upload row loaded under `getOrgContext()`), never from user input; the organization match and the storage scope are a second line of defence, not a replacement for that check. The T10 docs repeat this next to the attachments example.

### Behaviors

Stage-1 T7 Behaviors 1 to 11 apply with references written as `{ filename, contentType, source: "storage", key, organizationId }` and the env maximum `41943040` instead of `52428800` (behavior 9: `"41943041"` -> a validation error naming `MAIL_MAX_MESSAGE_BYTES`). Added:

12. In memory, direct: `attachments: [{ filename: "invoice-42.pdf", contentType: "application/pdf", content: <1,000 bytes> }]` -> `sendMail` gets `attachments: [{ filename: "invoice-42.pdf", content: <1,000-byte Buffer>, contentType: "application/pdf" }]`.
13. In memory with `auto` and a memory job runtime -> delivered directly, runtime entries `[]`, entry `delivery: "direct"`; with `delivery: "queued"` -> rejects with `MailOptionsError`, no entry, no send.
14. Type `text/html` -> `{ ok: false, code: "mail.attachment-type" }`; `image/svg+xml` -> same; `application/pdf` with filename `invoice.exe` -> same; `application/pdf` with `invoice.PDF` -> accepted.
15. 11 attachments -> `{ ok: false, code: "mail.too-large" }`; 10 -> sent. Filename of 255 characters accepted, 256 -> `{ ok: false, code: "mail.invalid-header" }`.
16. `MAIL_MAX_MESSAGE_BYTES=10000`, html and text of 1,000 bytes each and one 8,000-byte attachment -> `{ ok: false, code: "mail.too-large" }`; with a 7,999-byte attachment -> sent (the bound counts html, text and attachments; `>` not `>=`).
17. Source `"unknown"` -> `{ ok: false, code: "mail.attachments-unsupported" }`.
18. `MailEntryData.attachments` (T8) for behavior 12 -> `[{ filename: "invoice-42.pdf", contentType: "application/pdf" }]`, and `JSON.stringify(entry).length` is under 2,000 (no bytes recorded).

### Mutations to kill

Stage-1 T7 list, plus:

- Dropping the type allow-list or the extension match -> behavior 14.
- Count bound `> 10` to `> 11`, filename bound off by one -> behavior 15.
- Size total excluding html and text -> behavior 16.
- Queueing in-memory bytes -> behavior 13.

Gates: `npm run verify`; `npm run test:integration` (own Postgres and Redis); `npm run verify:modules`; `npm run verify --prefix packages/gato-cli`; `gato-code-review`; `gato-security-review` (opus).

## T10. ADR, docs, versions, final pull request

**Branch:** `docs/mail-stage-2` (into `feat/mail-stage-2`; then `feat/mail-stage-2` into `main`) · Depends on: T4, T5, T7, T8, T9a · Status: todo · Model: sonnet.

Seams:

- ADR (next free number at merge; 93 is the latest on `main`): "Mail is queued through jobs unless sensitive, and branding and template overrides come from gato.config"; amends ADR-93 (its Consequences list of deferred tasks). Row in `docs/adrs/README.md`.
- `.agents/skills/gato-new-module/SKILL.md` "Send an email": `organizationId`, `delivery`, `idempotencyKey`, `tx`, `EmailLayout` from `@/shared/lib/mail/layout`, attachments (in memory direct only, storage references for queued), `captureMail()` with a memory job runtime. `.agents/skills/gato-extend/SKILL.md`: replacing a core email (`overrideEmail`, `modules.<key>.emails`), email branding. `src/__tests__/architecture/mail-api-docs.test.ts` extended with the new literals.
- Docs site (`gatojs-docs`, separate pull request after merge): guide sections for queueing, branding, overriding a core email, attachments; env reference `MAIL_MAX_MESSAGE_BYTES`; upgrade note "module mail is queued by default when jobs is enabled".
- Spec addendum status line becomes `implemented` with versions; ADR-93 Consequences line on deferred tasks updated.

### Behaviors

1. `gato-new-module` contains `@/shared/lib/mail/layout`, `organizationId`, `delivery: "direct"`, `idempotencyKey`; `gato-extend` contains `overrideEmail` and `modules.<key>.emails`.
2. `npm run gato -- generate` leaves no diff; `EXTENSION_POINTS.md` has `## Email templates` with four rows.
3. `gato doctor` reports `gatoFormat` 17; a project at 16 is told to run `gato update`.
4. The release note lists literally: `module mail is queued when jobs is enabled`, `MAIL_MAX_MESSAGE_BYTES`, `branding.email`, `modules.<key>.emails`, `@/shared/lib/mail/layout`.

### Mutations to kill

Not applicable to prose; the architecture tests assert the literals; `packages/gato-cli` is covered by its own tests.

Gates: `npm run verify`; `npm run verify:modules`; `npm run test:integration`; `npm run test:e2e`; `npm run verify --prefix packages/gato-cli`; `npm run gato -- doctor --files`; `gato-code-review` on the final pull request; `gato-security-review` (opus) over the whole `feat/mail-stage-2` diff.

## Versions (the one bump, in the final pull request)

| Item | Change | Why |
| --- | --- | --- |
| `gato/modules/core.json` | minor, 0.65.0 -> 0.66.0 (or the next minor on `main` at merge) | new `sendEmail` options, layout context, branding, overrides, attachments, devtools tab, message keys |
| `gato/modules/jobs.json` | minor, 0.10.0 -> 0.11.0; `requiresCore` `>=0.66.0` | `jobs.send-mail`, `jobs.send-system-mail` |
| `gato/modules/storage.json` | minor, 0.2.0 -> 0.3.0; `requiresCore` `>=0.66.0` | `mail-attachments.ts` source |
| `packages/env/package.json` | minor, 0.4.0 -> 0.5.0 | `MAIL_MAX_MESSAGE_BYTES` |
| `packages/gato-cli/package.json` | minor, 0.28.0 -> 0.29.0 | `emails` catalog kind, `moduleMailAttachmentSources` |
| `gato/gato.json` `gatoFormat` | 16 -> 17 | new catalog kind and registry entry |
| `uploads`, Prisma schema | unchanged | |

The GatoJS package version follows the release automation. If another lane bumps core first, take the next free minor and rebase the manifest lines.

## Open risks

- **R1. Default `auto` changes behavior for project mail.** Mail without `delivery` becomes queued when `jobs` is enabled (`id: null`, no "sent" confirmation). Release note and upgrade guide say so (D16).
- **R2. Branding is global.** Per-organization logos or colors are not in scope; the organization appears only as a name line (D7).
- **R3. Overrides and future core copy changes.** A replaced core template does not receive later copy fixes from GatoJS; `gato doctor` could warn later, not planned here.
- **R4. Component overrides in `gato.config.ts` and the worker graph.** A project whose `gato.config.ts` replaces a React component puts a client `.tsx` on the worker graph through the server registry (code read, not run). Out of scope; T9a's first step runs the existing worker-graph test on a scratch config with one component override and reports the result to the owner if it fails.
- **R5. Mutation gate.** `src/shared/lib/mail/**` is not `critical` unless a human adds it; the reviewer proposes adding `attachments.ts`, `override.ts` and `queue.ts`.
- **R6. Email clients.** Logos from `APP_URL` do not load for recipients when `APP_URL` is `localhost`; the docs say to test with mailpit and a public URL.
