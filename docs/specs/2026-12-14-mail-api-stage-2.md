# Public mail API, stage 2: spec addendum

Date: 2026-12-14, against `main` at `574497d0` (core 0.65.0, jobs 0.10.0, storage 0.2.0, `packages/env` 0.4.0, `packages/gato-cli` 0.28.0, `gatoFormat` 16) · Status: implemented (core 0.66.0, jobs 0.11.0, storage 0.3.0, `packages/env` 0.5.0, `packages/gato-cli` 0.29.0, `gatoFormat` 17; ADR-94)

Addendum to [`2026-12-13-mail-api.md`](2026-12-13-mail-api.md) (implemented in core 0.64.0: T1 to T3 and T6). D1 to D13 and questions 1 to 10 of that spec stay decided and are not re-opened here; this addendum covers the deferred tasks T4, T5, T7, T8 and a new task T9 (branding and core-template overrides without eject), and only the points those decisions left open. Decision numbers continue the original spec (D14 onward). Plan: [`2026-12-14-mail-api-stage-2.md`](../plans/2026-12-14-mail-api-stage-2.md). Drafted by an agent; the owner confirmed the scope (the whole stage) on 2026-12-13.

## Goals

1. Mail that is not sensitive is delivered through `jobs` (retries, outbox in the caller's transaction) when `jobs` is installed and enabled, and directly otherwise (D6, T4).
2. A message can carry `organizationId`, `replyTo` and `senderName`; the layout shows the organization name (D7, T5).
3. A project changes the look of every email (logo, colors, footer) from `src/gato.config.ts`, and replaces a core template by its id, without `gato eject` (T9).
4. A module attaches files: bytes in memory for direct mail, storage references for queued mail, with size, type and organization checks (D10, T7).
5. In development the dev console lists the mail a request sent, masked, with a preview for mail that carries no secret (D12, T8).

## Non-goals

- Copy (text) overrides of core templates in T9: they belong to the planned project-level i18n override layer (ClickUp "DX 2"); T9 only prepares for it (D20).
- Per-organization branding (logo or colors per tenant), per-organization sender or provider credentials (D7(c), still deferred).
- Content sniffing of attachment bytes, virus scanning, inline (CID) images.
- A table of sent mail, delivery webhooks, bounce handling (stage 1 non-goals stand).

## Current state

Verified at `574497d0` unless marked otherwise.

| Claim | Status | Evidence or correction |
| --- | --- | --- |
| `sendEmail` input has `to`, `locale`, `sensitive`, `attachments` and the template or raw (`subject`, `trustedHtml`, `text`) form; no `delivery`, `organizationId`, `replyTo`, `senderName`, `idempotencyKey` or `tx` | verified | `src/shared/lib/mail/send-email.ts:18-29` |
| A non-empty `attachments` returns `mail.attachments-unsupported` before rendering | verified | `send-email.ts:157-159`; codes in `errors.ts:1-6` |
| The test tap (`captureMail`) short-circuits before any delivery decision and records `delivery: "direct"`, `organizationId: null`, `replyTo: null` for every mail | verified | `send-email.ts:164-187`; `tap.ts:4-17` already types `delivery: "direct" \| "queued" \| "console"` |
| `env` is imported lazily inside `sendEmail` because `@/env` re-exports the server registry, which loads subscribers and templates that import the mail library | verified | `send-email.ts:188-189`; `src/env.ts:1`; `index.ts:3-5` (export order) |
| Transport takes `from`, `to`, `subject`, `html`, `text`, `headers`; no `replyTo`, no attachments | verified | `deliver.ts:4-11` |
| A template definition is `{ id, props, subject, render, text?, sensitive? }`; the render context is `{ locale, props }` | verified | `define-email.ts:8-20` |
| Core template copy is a module-private `messages` object in each `.tsx` file; colors are literals in the templates | verified | `emails/password-reset.tsx:15-33` (messages), `:44-55` (`#525f7f`, `#1a1a2e`, `#8898aa`) |
| `EmailLayout` hardcodes colors and renders `project.name` as header and footer; it is not a public entry, so module templates cannot use it | verified | `emails/components/email-layout.tsx:14,28-39`; `scripts/lib/architecture/mail-public-surface.ts:13` (`PUBLIC_ENTRIES = ["index", "emails", "react-email-paths"]`) |
| The impersonation notice builds its own `Html` shell (no `EmailLayout`), is not `sensitive`, and is sent without `organizationId` from a `users` subscriber | verified | `src/features/users/emails/impersonation-notice.tsx:1-4`; `src/features/users/subscribers.ts:67-77` |
| `GatoBranding` has only `logo` (`src` must start with a single `/`, `alt`, `width`, `height`); the app reads it through `modules.client.generated` | verified | `src/shared/lib/modules/gato-config.ts:60-74,169-200`; `src/shared/lib/modules/branding.ts` |
| The client registry is forbidden on the worker graph; the server registry exports `gatoConfig` and is worker-safe | verified | `scripts/lib/architecture/worker-graph.ts:20` (`CLIENT_REGISTRIES`); `src/server-registry.generated.ts:39` |
| In a project with `src/gato.config.ts`, the server registry imports it, and the worker-graph test follows dynamic imports and flags a `.tsx` outside the React Email paths | verified (code read) | `packages/gato-cli/src/generate/registry.ts:44,199`; `worker-graph.ts:70,139`. Consequence: an email override loader in `gato.config.ts` must point into `src/app/emails/` or `src/features/<x>/emails/` (D19). A component-override loader there is a pre-existing gap, out of scope (plan, risk R4) |
| `APP_URL` is a required core env variable (absolute http(s) URL) | verified | `packages/env/src/core-env-schema.ts:79` |
| The `mail` catalog kind exists with one row `mail.send`; the generator has no ownership-prefix rule; the `components` kind plus `modules.<key>.components.<handle>: { replace }` is the precedent for replacing a part by key | verified | `src/shared/lib/modules/extension-points.json:16-21`; `src/extension-points.generated.ts:137` (`MailPoint`); `packages/gato-cli/src/generate/extension-points.ts:19,40,61,241`; `gato-config.ts:38-56` |
| Stage-1 plan findings still hold: job keys must start with the owning module (`jobs.send-mail`, `jobs.send-system-mail`), the outbox stores the envelope verbatim and caps it at 65,536 bytes, a system job cannot be enqueued inside an organization scope, `enqueueJob` throws `JobsUnavailableError` without a runtime | verified | `src/shared/lib/jobs/registry.ts:131,147`; `src/features/jobs/outbox/insert.ts:17,107-116`; `src/shared/lib/jobs/enqueue.ts:113-120` |
| A job definition can set `retain: { completed?, failed? }` (`ageSeconds`, `count`); dispatched outbox rows are pruned after 7 days | verified | `src/shared/lib/jobs/define-jobs.ts:17-25,82`; `src/features/jobs/outbox/prune.ts:4` |
| `storage` exposes `getObject(scope, key)` returning `{ body: Uint8Array, contentType }` with scope checks (`StorageScopeError`, `InvalidStorageKeyError`); its `api.ts` imports `server-only`, which the worker stubs | verified | `src/features/storage/api.ts:1,46-51`; `src/features/storage/contracts/storage.types.ts:1-4`; `src/features/jobs/worker/esbuild-options.ts:13` |
| Core cannot import `storage`; there is no startup hook a module can use to register a resolver (`moduleSetups` are per-organization hooks) | verified | `src/shared/lib/modules/setup.ts:11-16` |
| `uploads` rejects SVG, HTML and XML (`FORBIDDEN_MIME_TYPES`) and sniffs content with `file-type`; both live in the `uploads` module | verified | `src/features/uploads/services/upload-purposes.ts:8-14`; `validate-upload.ts:1,23` |
| The dev console accepts a dotted kind only when its prefix is a module key; the tab id and kinds start with the contributing module's key; `jobs` contributes `jobs.queues` | verified | `src/features/devtools/services/sink.ts:20-30`; `src/features/jobs/devtools.ts` |

## Decisions

Rule for every decision: user-visible messages are i18n keys with `pl` and `en` text (`src/app/messages/{pl,en}.json` under `mail.errors`, `src/features/devtools/i18n/{pl,en}.json` for the tab), never literals. Template copy keeps the owner-approved typed `messages` exception (stage-1 question 4).

### D14. What does `captureMail()` record when mail is queued? (T4)

Alternatives: (a) the tap keeps short-circuiting before the decision and records `delivery: "direct"` (today); (b) the tap replaces only the transport: `sendEmail` decides, really enqueues when it decides to queue (a memory job runtime in tests), records one entry with the decided `delivery` (`"queued"`, `"direct"` or `"console"`), and the worker handler under an active tap neither calls the provider nor records again; (c) the tap records the decision but never enqueues.
Recommendation: (b). Module tests can assert `delivery: "queued"` and the outbox entry with the same setup, `queued` without jobs still fails with `mail.queue-failed` under the tap, and there is one entry per `sendEmail` call. (a) hides the T4 decision from every test; (c) lets a test pass for a queue that the real runtime would refuse (size, scope).
Decided by: owner, 2026-12-13 (as recommended)

### D15. How long do queued mail payloads live? (T4)

The payload holds the rendered body and the full address (personal data), in the outbox row and in Redis.
Alternatives: (a) the jobs defaults; (b) `retain: { completed: { ageSeconds: 3600 }, failed: { ageSeconds: 604800 } }` on both mail jobs, outbox pruning unchanged (7 days); (c) (b) plus clearing the outbox envelope on dispatch.
Recommendation: (b). A sent mail has no reason to sit in Redis; a failed one stays a week for `/admin/jobs` and a retry. (c) changes the outbox for every job and belongs in the jobs module's own backlog. The admin jobs page does not show payloads (its query test asserts "no payload or token"), so no UI change.
Decided by: owner, 2026-12-13 (as recommended)

### D16. Existing callers under the new `auto` default (T4)

`auto` becomes the default (D6). The three core auth mails are `sensitive` and stay direct. The impersonation notice is not sensitive and has no `organizationId`, so from inside an organization scope `auto` would fall back to direct with a warning on every notice (stage-1 plan, T4 behavior 11).
Alternatives: (a) the notice passes `organizationId: event.organizationId` and is queued with retries; (b) it passes `delivery: "direct"`; (c) leave it.
Recommendation: (a). A security notice benefits from retries, and the organization is known. The release note states that module mail without `delivery` becomes queued when `jobs` is enabled, with `id: null` in the result (stage-1 question 3).
Decided by: owner, 2026-12-13 (as recommended)

### D17. Where does email branding come from? (T9)

Alternatives: (a) a new `branding.email` block in `src/gato.config.ts`: `logo` (`src` an `https://` URL or a `/` path resolved against `APP_URL`, `alt`, `width`, `height`), `colors` (`background`, `surface`, `text`, `muted`, `accent`, `border`, each `#rrggbb`), `footer` (`Partial<Record<Locale, string>>`, plain text, at most 300 characters); when `branding.email.logo` is unset, `branding.logo` is used if its file is PNG, JPEG, GIF or WebP; (b) reuse `branding.logo` only and add colors to `project`; (c) environment variables.
Recommendation: (a). Mail needs an absolute URL and a raster image (Gmail and Outlook do not render SVG, which is a common app logo), so the app logo is a fallback, not the rule. `gato.config.ts` already holds `branding`, is validated at build (`brandingProblems`) and is worker-safe through the server registry. Defaults are today's literals, so a project without the block renders the same colors: `background #f6f9fc`, `surface #ffffff`, `text #525f7f`, `muted #8898aa`, `accent #1a1a2e`, `border #e6ebf1`; footer defaults to `project.name`. (c) puts design in deployment config. The footer is project text, so it is configured per locale here rather than as an i18n key.
Decided by: owner, 2026-12-13 (as recommended)

### D18. How do branding and the organization name reach the layout? (T5, T9)

Alternatives: (a) `sendEmail` resolves a `MailLayoutContext` (`projectName`, `organizationName`, `logo`, `colors`, `footer`) and the render step wraps the template element in a React context provider; `EmailLayout` and the button read it; templates do not change their props; (b) the render context passes `branding` and every template forwards it to `EmailLayout`; (c) `EmailLayout` imports the server registry itself.
Recommendation: (a). One place resolves it (lazily, with `env`, because of the registry cycle), module authors write nothing new, and the organization name of T5 uses the same path. The stage-1 plan's T5 seam "`subject` and `render` contexts gain `organizationName`" is kept as well, for a subject line that names the organization. (c) creates the import cycle that `send-email.ts:188` avoids.
Decided by: owner, 2026-12-13 (as recommended)

### D19. How does a project replace a core template without eject? (T9)

Alternatives: (a) a new catalog kind `emails` (rows `auth.password-reset`, `users.welcome`, `organizations.invitation`, `users.impersonation-notice`, contributed by the owning module's `extension-points.json`) and `modules.<key>.emails.<id>: { replace: () => import("./app/emails/<file>") }` in `gato.config.ts`, typed by a generated `EmailTemplateId`, exactly like `components`; the replacement is built with `overrideEmail(original, { subject, render, text? })`, which keeps the original `id`, `props` schema and `sensitive`; (b) a flat, untyped `mail.templates: Record<string, loader>` in `gato.config.ts`, checked only at runtime; (c) eject only (today).
Recommendation: (a). It matches the existing replace mechanism, `gato generate` and `gato doctor` know the keys, and a typo is a compile and config error. Safety rules: props are validated with the original schema; the effective `sensitive` is `original || replacement` (an override cannot make a reset link queueable); the loader target must be under `src/app/emails/` or `src/features/<x>/emails/` (worker graph, see Current state). Cost: a new catalog kind, so `packages/gato-cli` minor and `gatoFormat` 16 -> 17 in the final bump. (b) skips the catalog but gives no types and no doctor check.
Decided by: owner, 2026-12-13 (as recommended)

### D20. Copy overrides and the planned i18n override layer ("DX 2")

Alternatives: (a) T9 ships no copy overrides; it moves each core template's `messages` onto the definition (`defineEmail({ messages, ... })`, the render context gets `messages` already picked for the locale), so a later layer can overlay them by template id and key; (b) T9 adds `modules.<key>.emails.<id>.messages: Partial<Record<Locale, Partial<M>>>` in `gato.config.ts` now; (c) both now, with DX 2 later reading the same config.
Recommendation: (a). One override mechanism for core copy (DX 2) instead of two; T9 does not depend on DX 2, and a project that needs other text now replaces the template (D19). Contract for DX 2 recorded here: mail copy is addressed as `<templateId>.<messageKey>` (for example `auth.password-reset.footer`), overrides apply per locale over the template's `messages`, a missing key falls back to the template, and a replaced template (D19) ignores copy overrides.
Decided by: owner, 2026-12-13 (as recommended)

### D21. Can module templates use the shared layout? (T9)

Alternatives: (a) export `EmailLayout` and `EmailButton` through a new public entry `@/shared/lib/mail/layout` (added to `PUBLIC_ENTRIES`), and move the impersonation notice onto it; (b) keep the layout internal.
Recommendation: (a). Branding is useless if module mail does not carry it; the notice is the first module template and should look like the rest.
Decided by: owner, 2026-12-13 (as recommended)

### D22. In-memory attachments (T7)

D10 chose storage references as the design so queued mail carries pointers, not bytes; it did not cover a module that already holds the bytes (a PDF rendered inside a job handler).
Alternatives: (a) `{ filename, contentType, content: Uint8Array }` is accepted for direct delivery only: with `auto` the mail goes direct, with `queued` it throws `MailOptionsError` (a programming error, like `queued` with `sensitive`); (b) storage references only; the module writes the bytes to storage first; (c) bytes in the queued payload, base64.
Recommendation: (a). It covers the common job-handler case without a storage round trip, keeps bytes out of the outbox and Redis (D10), and an explicit `queued` with bytes fails loudly in tests.
Decided by: owner, 2026-12-13 (as recommended)

### D23. How does core resolve a storage reference without importing `storage`? (T7)

Alternatives: (a) a generated registry entry: a module may export `mailAttachmentSources` from `src/features/<x>/mail-attachments.ts` (`defineMailAttachmentSource({ read(reference, organizationId) })`), and `gato generate` collects them into `server-registry.generated.ts` as `moduleMailAttachmentSources` (worker-safe), the pattern of `jobs.ts` and `subscribers.ts`; `storage` contributes the source `storage`; (b) the sending module passes a reader callback (cannot be queued); (c) core imports `@/features/storage/api` (breaks a project without `storage`).
Recommendation: (a). A reference names its source (`{ source: "storage", key, organizationId, filename, contentType }`), so other modules can add sources later. No source registered and a reference given -> `mail.attachments-unsupported`. The registry change shares the `packages/gato-cli` minor and `gatoFormat` 17 bump with D19. `uploads` gets no special source in v1: an upload row already holds its storage key and `organizationId`, so a module builds the reference from the row it is allowed to read.
Decided by: owner, 2026-12-13 (as recommended)

### D24. Attachment types and size (T7)

Alternatives, type: (a) a fixed allow-list in core: `application/pdf`, `image/png`, `image/jpeg`, `image/gif`, `image/webp`, `text/plain`, `text/csv`, `text/calendar`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, and the filename extension must match the type; (b) a deny-list like `uploads`; (c) any type.
Recommendation: (a), with a new code `mail.attachment-type`. Mail to outside recipients is a delivery channel for malware and for HTML or SVG that runs script in some clients; an allow-list is short and reviewable. No sniffing in v1 (bytes come from server code or from `uploads`, which sniffs on upload). A project that needs another type asks for it; an env or config extension can follow.
Alternatives, size: (a) `MAIL_MAX_MESSAGE_BYTES` (integer, 1 to 41,943,040, default 10,485,760) checked against `html` + `text` + raw attachment bytes before any provider call; (b) no limit (the provider refuses).
Recommendation: (a). 40 MiB is Resend's message cap; base64 grows the wire size by about a third, which the docs state. At most 10 attachments per message, filename a base name (no `/`, `\`, CR or LF) of 1 to 255 characters.
Decided by: owner, 2026-12-13 (as recommended)

### D25. Dev console tab content (T8)

Alternatives: (a) per mail of the request: masked recipient, subject, template id, locale, delivery (`direct`, `queued`, `console`), organization id, attachment count and names, and an HTML preview in a sandboxed iframe (`sandbox=""`, `srcdoc`, no scripts, no same-origin); a sensitive mail shows its row (masked recipient, subject, template id) but no body and no preview; (b) the same without the preview; (c) full addresses in development.
Recommendation: (a). The console is development-only (`TARGET_ENV=local`) and stripped from production builds; masking stays consistent with D9. To keep T8 off `send-email.ts`, T4 adds one observation point (`observeMail(entry)`, internal) that the tap and, from T8 on, `devtoolsProbe.record("devtools.mail", ...)` read.
Decided by: owner, 2026-12-13 (as recommended)

## Open questions

Decided by the owner on 2026-12-13: all as recommended.

1. [decided: as recommended] D14: should `captureMail()` record the real delivery decision (`queued`, `direct`, `console`) and let the queue run in tests, with the worker handler silent under the tap? Recommendation: yes; tests then see what production does.
2. [decided: as recommended] D15: keep completed mail jobs one hour and failed ones seven days in Redis, outbox pruning unchanged? Recommendation: yes; a sent mail's body and address have no reason to stay.
3. [decided: as recommended] D16: should the impersonation notice pass `organizationId` and go through the queue (retries), and the release note announce that module mail becomes queued by default when `jobs` is enabled? Recommendation: yes.
4. [decided: as recommended] D17: email branding in a new `branding.email` block (logo, colors, footer), with the app logo as fallback only when it is a raster image? Recommendation: yes; SVG logos do not render in Gmail and Outlook.
5. [decided: as recommended] D19: replace core templates through a new `emails` catalog kind and `modules.<key>.emails.<id>: { replace }`, at the cost of `gatoFormat` 17 and a gato-cli minor? Recommendation: yes; it mirrors `components` and gives typed keys and doctor checks.
6. [decided: as recommended] D20: leave copy overrides to the planned i18n override layer (DX 2), with T9 only moving template copy onto the definition and recording the key contract? Recommendation: yes; one mechanism for core copy, no dependency now.
7. [decided: as recommended] D21: make `EmailLayout` and `EmailButton` public (`@/shared/lib/mail/layout`) and move the impersonation notice onto them? Recommendation: yes; otherwise module mail never carries the branding.
8. [decided: as recommended] D22: allow in-memory attachments for direct delivery only (an explicit `queued` with bytes throws)? Recommendation: yes; it covers PDFs rendered inside a job without bytes in the outbox.
9. [decided: as recommended] D23 and D24: a generated attachment-source registry (storage as the first source), a fixed MIME allow-list with extension match, `MAIL_MAX_MESSAGE_BYTES` default 10 MiB and maximum 40 MiB, at most 10 attachments? Recommendation: yes.
10. [decided: as recommended] D25: an HTML preview in a sandboxed iframe in the dev console tab, hidden for sensitive mail? Recommendation: yes; the console is local-only and stripped from production.
