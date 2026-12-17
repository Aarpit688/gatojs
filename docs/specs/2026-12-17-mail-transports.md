# Mail transports and Amazon SES: spec

Date: 2026-12-17 · Status: draft

Base: `origin/main` at `5419b03f` (GatoJS 0.114.3, core 0.71.0, `jobs` module per `gato/modules/jobs.json`, `@gatojs/env` 0.6.0, `packages/gato-cli` 0.32.0, `create-gato-app` 0.4.16, `gatoFormat` 18, latest ADR on main 98). ADR 99 (DX 3, `origin/feat/dx3-locales`), ADR 100 (DX 4, `origin/feat/dx4-project-config`) and ADR 101 (reserved by the spec of PR #468, `docs/specs/2026-12-17-user-events-and-self-commands.md`) are taken, so this spec uses **ADR-102**. DX 3 moves `gatoFormat` to 19 on its branch; this spec takes the next value after whatever is on main when it lands. Task mode: strict (the GatoJS repository has `gato/gato.json`).

Trigger: the owner approved two items of the mail providers backlog on 2026-12-15 ("Mail 1", a mail transport extension point; "Mail 2", Amazon SES through the AWS API as the first transport built on it). Predecessors: [ADR-18](../adrs/18-mail-is-sent-through-smtp-then-resend-then-a-log-line.md), [ADR-64](../adrs/64-production-mail-needs-a-configured-provider-or-explicit-console.md), [ADR-93](../adrs/93-modules-send-mail-through-one-core-api-that-runs-in-the-worker.md), [ADR-94](../adrs/94-mail-is-queued-through-jobs-unless-sensitive-and-branding-and-template-overrides-come-from-gato-config.md), [ADR-96](../adrs/96-logs-go-to-stdout-are-redacted-once-and-modules-add-sinks.md), ADR-100 (on its branch). The mail API spec of 2026-12-13 listed "new providers beyond `smtp`, `resend`, `console`" as a non-goal; this spec reopens exactly that point and nothing else of it.

## Brief

A GatoJS app sends mail through one of three hard-wired providers: SMTP (nodemailer), Resend, or `console` (a log line). A project that wants another vendor's HTTP API (Postmark, SES, Mailgun API, an internal relay) has two choices today: use the vendor's SMTP interface, or eject the core mail files. Ejecting breaks every later `gato update` of the mail library.

This spec adds a **mail transport**: a small object with an `id` and a `send` function, contributed by a module file and picked with `MAIL_PROVIDER=<id>`. Everything that happens before the wire stays in core and works the same for every transport: rendering, the queue, the `sensitive` rule, log redaction, the dev console and `captureMail()`. Then it ships Amazon SES over the AWS API as an optional module `mail-ses`, the first transport built this way. GatoJS is international, so no vendor SDK is added to core; vendors sit behind the extension point.

## Terms used in this spec

A reader new to GatoJS meets these terms below. Each row names where it lives.

| Term | What it is | Where |
| --- | --- | --- |
| Env schema, `@gatojs/env` | The typed, validated environment. Core variables (`MAIL_PROVIDER`, `SMTP_*`, `RESEND_API_KEY`, `EMAIL_FROM`) are declared in a Zod schema with cross-field rules (`mailRules`); the app reads them with `import { env } from "@/env"`. A bad value stops the server at startup with a list of problems | `packages/env/src/core-env-schema.ts`, `packages/env/src/mail.ts`, `packages/env/src/check-env.ts`, `src/env.ts` |
| Module `env.ts` | A module declares its own variables as `export const envSchema = z.object({...})` in `src/features/<x>/env.ts`. The generator intersects every enabled module's schema with the core schema | `src/features/storage/env.ts` (example), `packages/env/src/check-env.ts:24-30` (`fullSchema`) |
| `defineModule`, module | A feature folder `src/features/<x>/` with `module.ts` that default-exports `defineModule({...})`. GatoJS modules come from GatoJS (`gato/modules/<x>.json` lists their files, npm dependencies and env variables); project modules are written in the project and listed in `projectModules` of `.gato/state.json` | `src/shared/lib/modules/define-module.ts`, `gato/modules/storage.json`, `AGENTS.md` "Modules and generated files" |
| Generated registries, `gato generate` | `npm run gato -- generate` scans module folders for known file names (`jobs.ts`, `log-sink.ts`, `mail-attachments.ts`, ...) and writes import lists into `src/*.generated.ts`. `src/server-registry.generated.ts` is the one the background worker also loads, so it must stay free of Next.js and React | `packages/gato-cli/src/generate/index.ts:80-97`, `packages/gato-cli/src/generate/registry.ts` |
| Extension points, `EXTENSION_POINTS.md` | The generated catalog of supported ways to change GatoJS without editing its files (slots, events, commands, jobs, mail, ...). Each module contributes rows from its `extension-points.json` | `EXTENSION_POINTS.md`, `src/shared/lib/modules/extension-points.json` |
| Gato files, eject | Files that come from GatoJS carry a content hash in `.gato/state.json`. A project must not edit them (a hook blocks it); `npm run gato -- eject <file> --reason "..."` takes a file over, and from then on `gato update` no longer merges it cleanly | `AGENTS.md` "Modules and generated files" |
| `gato.config.ts`, project files | `src/gato.config.ts` is the project's data settings (`defineGatoConfig`), imported by the server registry and so by the worker. Code hooks live in separate project files (`src/gato.components.ts`, `src/gato.messages.ts`, and on the DX 4 branch `src/gato.next.ts`, `src/gato.fonts.ts`) | `src/shared/lib/modules/gato-config.ts`, ADR-95, ADR-97, ADR-100 |
| `sendEmail`, `defineEmail` | The one public mail API. `defineEmail({ id, props, subject, render, sensitive? })` declares a template; `sendEmail({ template, props, to, ... })` validates, renders, then queues or delivers, and returns `{ ok, queued, id } \| { ok: false, code }` | `src/shared/lib/mail/define-email.ts`, `src/shared/lib/mail/send-email.ts`, `src/shared/lib/mail/index.ts` |
| `sensitive` mail | Mail that carries a secret link (password reset, invitation, welcome). It is never queued, its body is hidden in the dev console, and its log lines carry no link | `send-email.ts:90-95,295-297`, `observe.ts:15` |
| Mail queue via jobs | With the `jobs` module enabled, non-sensitive mail is enqueued as job `jobs.send-mail` (organization) or `jobs.send-system-mail` (system); the worker process runs `deliverQueuedMail` with 5 attempts and exponential backoff | `src/shared/lib/mail/queue.ts`, `src/features/jobs/jobs.ts:11-20,50-51`, `src/features/jobs/services/send-mail-job.ts` |
| Worker | A separate Node process (`src/features/jobs/worker/main.ts`, bundled with esbuild) that runs jobs. It loads modules through the server registry, so job handlers, subscribers and everything they import must not use Next.js or React (ADR-73) | `scripts/lib/architecture/worker-graph.ts`, `src/features/jobs/worker/esbuild-options.ts` |
| `captureMail()` | Test helper from `@/shared/lib/mail/testing`: while active, `sendEmail` records each message instead of calling a provider | `src/shared/lib/mail/testing.ts`, `src/shared/lib/mail/tap.ts` |
| Dev console | A development-only panel (`TARGET_ENV=local`) that shows what a request did; its Mail tab lists sent mail, masked, and its snapshot shows which mail provider is configured | `src/features/devtools/`, `src/shared/lib/mail/observe.ts`, `src/features/devtools/services/snapshot.ts` |

## Goals

1. A project or a module adds a mail transport in its own file, without ejecting and without editing a core file, and selects it with `MAIL_PROVIDER=<id>`.
2. A typo in `MAIL_PROVIDER` still stops the server at startup, now with the list of known ids and a suggestion.
3. Everything before the wire is identical for every transport: template rendering, `sensitive` (never queued), queueing through `jobs`, log redaction, the dev console entries and `captureMail()`.
4. A transport tells core whether a failure is permanent or transient, and the mail job retries only transient failures. The built-in SMTP and Resend paths follow the same rule.
5. A transport's own variables (an API key, a region) are validated at startup only when that transport is selected.
6. A transport author tests the transport and its wiring with helpers from `@/shared/lib/mail/testing`, without a network.
7. A project sends through Amazon SES over the AWS API with an IAM role or region credentials, without SMTP secrets, by adding the optional `mail-ses` module.
8. Projects that do nothing see no change: same detection order, same production rule, same results.

## Non-goals

- Several transports at once: routing per template or per organization, failover from one transport to another. One `MAIL_PROVIDER` per deployment, as today.
- Per-organization transports or credentials (stage-1 D7(c), still deferred).
- Delivery webhooks, bounce and complaint handling, suppression lists, a sent-mail table (stage-1 non-goals stand). The SES transport accepts a configuration set so a project can wire SES events itself.
- Inbound mail.
- Moving the built-in Resend or SMTP code out of core (see open question 4).
- An IAM role (default credential chain) for the `storage` module's S3 client; it stays on explicit keys (`src/features/storage/services/s3-storage.ts:21-27`). A follow-up can align it with D14.
- Public `tags` or provider options on `sendEmail` (D5).

## Current state

Verified at `5419b03f` unless marked otherwise.

| Claim | Status | Evidence or correction |
| --- | --- | --- |
| Providers are a closed list `["smtp", "resend", "console"]`; `MAIL_PROVIDER` is trimmed, lowercased and parsed with `z.enum(MAIL_PROVIDERS)`, so any other value fails at startup | verified | `packages/env/src/mail.ts:5`; `packages/env/src/core-env-schema.ts:49-57` |
| `MailConfig` is a union of `smtp` (URL or options), `resend` (`apiKey`) and `console` (`explicit`) | verified | `packages/env/src/mail.ts:16-20` |
| Detection when `MAIL_PROVIDER` is unset: `SMTP_URL` or `SMTP_HOST` gives `smtp`, else `RESEND_API_KEY` gives `resend`, else `console` with `explicit: false` | verified | `packages/env/src/mail.ts:42-47,69-84` |
| Production rule (ADR-64): with `TARGET_ENV=production` and none of `MAIL_PROVIDER`, `SMTP_HOST`, `SMTP_URL`, `RESEND_API_KEY` set, startup fails; staging only warns | verified | `packages/env/src/mail.ts:120-145,164-169` |
| `requiredForProvider(providerVar, value, names)` and `allOrNone` are exported rules a module schema can reuse | verified | `packages/env/src/rules.ts:12-50`; `packages/env/src/index.ts` |
| Module env schemas are intersected with the core schema; only enabled modules' schemas are passed (`enabledEntries`) | verified | `packages/env/src/check-env.ts:24-30`; `src/server-registry.generated.ts:42` |
| The Next app checks env at startup in `instrumentation.ts` (`verifyEnvOnStartup(process.env, io, moduleEnvSchemas)`); the worker runs `checkEnv` itself | verified | `src/instrumentation.ts:8-12`; `src/features/jobs/worker/main.ts:101-105` |
| Provider clients are module-level singletons: `getResend(apiKey)` and `getSmtpTransport(settings)` | verified | `src/shared/lib/mail/providers.ts` |
| `deliverMessage(config, message)` switches on `config.provider` (SMTP or Resend) and returns `{ id }`; a Resend `response.error` becomes a plain `Error` | verified | `src/shared/lib/mail/deliver.ts:35-54` |
| The message handed to a provider is `{ from: string \| SenderAddress, to, subject, html, text, headers, replyTo?, attachments?: { filename, content: Buffer, contentType }[] }`; the only header core sets is `Auto-Submitted: auto-generated` | verified | `deliver.ts:5-20`; `send-email.ts:54`; `deliver-queued.ts:23` |
| Direct path order: resolve config, resolve attachments, then the test tap returns early, then `console` logs, then the provider; a provider exception is logged with the address redacted and returned as `mail.provider-failed` | verified | `send-email.ts:426-484` (tap `:447-453`, console `:454-458`, provider `:459-483`) |
| Queued path (worker): validate, resolve attachments, tap returns early, `console` logs, provider; a provider exception is re-thrown as `Error("mail provider failed (<code> <responseCode>): <redacted>")` | verified | `deliver-queued.ts:87-145` |
| The mail job retries every provider exception (5 attempts, exponential from 30 s); only refusals (`{ ok: false }`) become `JobFailure({ retryable: false })`, which the consumer turns into BullMQ's `UnrecoverableError`. So a permanent refusal (bad API key, SMTP 550, unverified sender) is retried 5 times today | verified | `src/features/jobs/jobs.ts:11-20`; `src/features/jobs/services/send-mail-job.ts`; `src/features/jobs/runtime/consumer.ts:66-74`; `src/shared/lib/jobs/runtime.ts:54-62` |
| A job handler context has `jobId`, `attempt`, `maxAttempts` and an `AbortSignal` | verified | `src/shared/lib/jobs/define-jobs.ts:39-55` |
| `captureMail()` installs a tap; both paths check it after validation and before any provider call, and record the delivery decision | verified | `testing.ts:12-39`; `send-email.ts:447-453`; `deliver-queued.ts:116-118` |
| `observeMail` feeds the tap and the dev console entry `devtools.mail` (masked recipient, delivery, HTML only when not sensitive); the entry has no transport field | verified | `observe.ts:6-24`; `src/shared/lib/devtools/kinds.ts:159-170` |
| The dev console snapshot computes the provider name by calling `resolveMailConfig` on raw env and shows `misconfigured` on error, so an unknown id would show `misconfigured` | verified | `src/features/devtools/services/snapshot.ts:41-53,184` |
| The logger redacts every entry once: sensitive keys, values of env variables whose names look secret (`password`, `secret`, `token`, `apikey`, ... plus `DATABASE_URL`) and email addresses; mail code also masks the recipient inside provider errors (`redactAddress`) | verified | ADR-96; `src/shared/lib/redaction/redact.ts:39-50`; `src/shared/lib/redaction/sensitive-keys.ts:1-11`; `src/shared/lib/mail/redact.ts` |
| Precedent for a module-contributed mail extension: `src/features/<x>/mail-attachments.ts` exports `mailAttachmentSources`, `gato generate` lists it in `moduleMailAttachmentSources` of the server registry, core reads it lazily and keys it by module name | verified | `packages/gato-cli/src/generate/index.ts:95`; `registry.ts:374,418-420`; `src/shared/lib/mail/attachment-sources.ts:45-54` |
| Precedent for a worker-safe module file kind added with a `gatoFormat` bump: `log-sink.ts` / `logSinks` (`gatoFormat` 18) | verified | ADR-96 "Format"; `packages/gato-cli/src/generate/index.ts:85` |
| Project-level code hooks are separate `src/gato.<topic>.ts` files detected by `gato generate`; ADR-100 rejected functions in `gato.config.ts` because the worker imports it, and ADR-96 rejected log sinks in `gato.config.ts` | verified | `packages/gato-cli/src/generate/registry.ts:48-61`; ADR-95, ADR-97; ADR-96 "Rejected alternatives"; ADR-100 (`origin/feat/dx4-project-config`) "Rejected alternatives" |
| The worker bundle is built with esbuild and externalizes only `pg-native`, `msgpackr-extract`, `@valkey/valkey-glide`; other npm packages it reaches are bundled | verified | `src/features/jobs/worker/esbuild-options.ts:6-10` |
| A GatoJS module declares npm dependencies and env variables in its manifest (`storage` adds `@aws-sdk/client-s3`); the AWS SDK core and the default credential chain (`@aws-sdk/credential-provider-node`) are already in the GatoJS repository's tree through it | verified | `gato/modules/storage.json`; `package-lock.json` (`node_modules/@aws-sdk/client-s3` depends on `@aws-sdk/core`, `@aws-sdk/credential-provider-node`) |
| `@aws-sdk/client-sesv2` latest is 3.1192.0, unpacked about 2.1 MB (shares `@aws-sdk/core` and `@smithy/*` with `client-s3`) | verified | `npm view @aws-sdk/client-sesv2 version dist.unpackedSize` on 2026-12-17 |
| nodemailer (10.6.4 in the tree) ships an SES transport that takes `{ SES: { sesClient, SendEmailCommand } }` from `@aws-sdk/client-sesv2`, builds the MIME message itself and calls SESv2 `SendEmail` with `Content.Raw`; extra SES fields (for example `ConfigurationSetName`, `EmailTags`) pass through `mail.ses`. It calls `sesClient.send(command)` with no options, so it cannot pass an `abortSignal`. The MIME builder it uses is exported on its own as `nodemailer/lib/mail-composer` | verified | `node_modules/nodemailer/dist/cjs/ses-transport/index.js:62-70,100-170` (`send(command)` at `:168,239`); `node_modules/nodemailer/package.json` `exports["./lib/mail-composer"]` |
| The mail job handler forwards only `organizationId` to `deliverQueuedMail`; its `ctx` parameter is typed `Pick<JobContext, "organizationId">`, so `jobId`, `attempt` and `signal` never reach core today | verified | `src/features/jobs/services/send-mail-job.ts` |
| The attachment budget is `MAIL_MAX_MESSAGE_BYTES` minus the HTML and text bytes, counted before encoding; base64 makes attachments about 37% larger on the wire (4/3, plus a line break every 76 characters) | verified | `src/shared/lib/mail/attachments.ts` (`attachmentBudget`, `resolveAttachments`) |
| `defineEmail` ids match `^[a-z0-9-]+\.[a-z0-9-]+$` with no length limit | verified | `src/shared/lib/mail/define-email.ts:6` |
| The docs already say Mailgun and Amazon SES work through their SMTP interface (`SMTP_URL` or `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS`) and that there is no API transport | verified | gatojs-docs `origin/main`, `guides/email.mdx:28` |
| `create-gato-app` keeps its own copy of the provider list for `--mail` | verified | `packages/create-gato-app/src/args.ts:117,286`; `packages/create-gato-app/src/env-file.ts:73-86` |
| The `mail` catalog kind exists with one row `mail.send`, so a new row needs no new catalog kind | verified | `src/shared/lib/modules/extension-points.json:16-21`; `EXTENSION_POINTS.md:166-172` |
| SESv2 raw messages may be up to 40 MB, measured on the encoded MIME message, not on the decoded attachment bytes core counts. So `MAIL_MAX_MESSAGE_BYTES=41943040` would let through a 31 MiB attachment that SES refuses after base64 | assumed | AWS SES quotas page; T6 confirms the number and whether "MB" means 10^6 or 2^20 bytes. D13 handles it either way (encoded size check plus an env cap) |
| An SES message tag value may have at most 256 characters from `[A-Za-z0-9_\-.@]` | assumed | AWS SESv2 `MessageTag` reference; T6 pins it |
| SESv2 error names to classify: `TooManyRequestsException`, `LimitExceededException` (transient); `MessageRejected`, `MailFromDomainNotVerifiedException`, `AccountSuspendedException`, `SendingPausedException`, `BadRequestException`, `NotFoundException` (permanent) | assumed | AWS SESv2 API reference for `SendEmail`; T6 pins the list against the installed SDK's exported exception classes |

## Decisions

Rule for every decision: user-visible messages are i18n keys with `pl` and `en` text, never literals. This spec adds no message visible to app users: a transport failure keeps the existing code `mail.provider-failed` with its `mail.errors.provider-failed` keys in `src/app/messages/{pl,en}.json`. Startup and configuration errors are developer text in English, like the existing env rules and `GatoConfigError`.

### D1. Where is a transport declared?

Alternatives: (a) a module file `src/features/<x>/mail-transport.ts` that exports `mailTransport = defineMailTransport({ id, send })`; `gato generate` lists it in `moduleMailTransports` of `src/server-registry.generated.ts`, like `log-sink.ts` and `mail-attachments.ts`; a project that wants its own transport creates a project module (`projectModules`) with that file and an `env.ts`; (b) a project file `src/gato.mail.ts` default-exporting a transport, detected by `gato generate` like `src/gato.messages.ts`; (c) an entry in `src/gato.config.ts` (`mail.transport: { id, send }`); (d) both (a) and (b).
Recommendation: (a). A transport almost always needs its own variables, and the module `env.ts` is where those are validated (D4); a module also carries npm dependencies in its manifest, can be disabled with `modules.<x>.enabled`, and is how `mail-ses` ships. (b) gives a project a shorter path but no home for env validation and a second way to do the same thing. (c) contradicts ADR-96 and ADR-100: `gato.config.ts` is data and the worker imports it. One file kind keeps `gato doctor`, the worker-graph test and the docs simple. One transport per module file (singular export, as `logSink`); a module that needs two ships two modules.
Decided by:

### D2. Transport id and `MAIL_PROVIDER` validation

Alternatives: (a) the transport declares its `id`; `defineMailTransport` checks it against `^[a-z][a-z0-9-]{1,31}$` and refuses the reserved `smtp`, `resend`, `console`; the core schema accepts any value of that pattern; a registry-aware rule then compares the value with the built-in ids plus the ids of enabled transports and fails with `MAIL_PROVIDER: unknown mail provider "sess"; known: smtp, resend, console, ses (did you mean "ses"?)`; two transports with the same id fail at startup naming both modules; (b) the id is the module key (as attachment sources are keyed), so `MAIL_PROVIDER=mail-ses`; (c) accept any string and fail at the first send.
Recommendation: (a). The id is what operators type, so it should read as the vendor (`ses`, `postmark`), not as a folder name; a suggestion within edit distance 2 keeps typo protection as strong as today's enum. (b) is simpler for the generator but leaks module naming into deployment config. (c) turns a startup error into a lost mail in production. Mechanics: `@gatojs/env` gets the transports as data, not code: `createEnv(moduleSchemas, { mailTransports })`, `checkEnv(source, moduleSchemas, { mailTransports })` and `verifyEnvOnStartup(..., { mailTransports })`, where `mailTransports` is a list of descriptors `{ id: string; module: string; enabled: boolean }`, not bare ids. A bare id list would lose the two facts the errors need: which module owns an id (to name both modules of a duplicate) and whether that module is enabled (to tell "disabled" from "unknown"). The server registry builds the descriptors from every `moduleMailTransports` entry (the generator lists all transports with their module, enabled or not) and the module enabled state, without applying `enabledEntries` first; the worker's `checkEnv` call passes the same list. Only enabled descriptors make an id known. A disabled one gives `MAIL_PROVIDER: mail transport "ses" comes from module "mail-ses", which is disabled`. A duplicate among enabled descriptors gives `mail transport id "ses" is declared by modules "mail-ses" and "acme-mail"`. Without the option (a caller that does not pass it) only the built-in ids are known, which is today's behavior.
Decided by:

### D3. Detection order and the production rule

Alternatives: (a) custom transports are never auto-detected: they need an explicit `MAIL_PROVIDER`; with it unset, detection stays SMTP, then Resend, then `console`; the production rule is unchanged because an explicit `MAIL_PROVIDER` already counts as configured, and D2 guarantees the value is known; (b) a transport may declare `detect(env)` so that setting its credentials alone selects it, ordered after SMTP and Resend; (c) drop detection altogether and require `MAIL_PROVIDER`.
Recommendation: (a). It keeps ADR-64 and every existing deployment as they are, and makes the choice of a vendor explicit in config, which is what an operator reads during an incident. (b) makes the result depend on which modules are installed and in which order. (c) breaks every project that relies on `SMTP_URL` alone (the local Mailpit setup does).
Decided by:

### D4. A transport's own variables

Alternatives: (a) the transport's module validates its variables in its `env.ts`, conditional on `MAIL_PROVIDER` equal to its id, with the existing `requiredForProvider("MAIL_PROVIDER", "<id>", [...])` and `allOrNone` from `@gatojs/env`; the manifest's `env` list puts the variables into `.env.example` (region `# gato:modules:start/end`); secret names follow the redaction fragments (`..._API_KEY`, `..._TOKEN`, `..._SECRET`) so the logger masks their values; (b) `defineMailTransport({ env: zodSchema })` and core runs it; (c) the transport reads `process.env` inside `send`.
Recommendation: (a). It reuses the env mechanism every module already has, so a missing key fails at startup with the same report as core variables. (b) duplicates `env.ts`. (c) fails at the first send. The docs page for transports names the redaction rule for variable names; T2 adds a test that a value of a variable named `*_API_KEY` does not appear in a provider failure log line.
Decided by:

### D5. The transport contract: message and context

Alternatives: (a) `send(message, context): Promise<{ id: string | null }>` with a public, provider-neutral message `MailTransportMessage = { from: { address, name? }, to, replyTo?, subject, html, text, headers, attachments }` (`headers` a frozen `Record<string, string>` that already holds `Auto-Submitted`; `attachments` a list of `{ filename, contentType, content: Uint8Array }`, already resolved and size-checked by core) and `context = { templateId: string | null, sensitive: boolean, delivery: "direct" | "queued", idempotencyKey: string, attempt: number, signal: AbortSignal }`; no `organizationId`, no free-form tags; (b) hand transports today's internal `OutgoingMessage` (`Buffer`, `string | SenderAddress`); (c) add `tags` and `providerOptions` to `sendEmail` and pass them through.
Recommendation: (a). Every core rule has run before `send`, so a transport only maps fields. `Uint8Array` and a parsed sender keep the type independent of nodemailer. `templateId` lets a transport set a vendor tag (SES `EmailTags`, Postmark `Tag`) without a new public `sendEmail` field; `organizationId` is not sent to a vendor by default (data minimization; a project transport that needs it can be given it in a later minor). `sensitive` lets a transport turn off vendor click and open tracking, which would otherwise rewrite a password reset link. `idempotencyKey` is the job id on the queued path (stable across retries) and a random UUID per call on the direct path, so a vendor that supports idempotency (Resend's `Idempotency-Key`) can drop a duplicate after a lost response. `attempt` is 1 on the direct path. (c) is a public API change with no consumer yet; it can follow when one asks. Name of the helper: `defineMailTransport` from `@/shared/lib/mail` (public entry, so modules may import it), returning its argument after the D2 id check.
Decided by:

### D6. Errors and retries

Alternatives: (a) `send` resolves with `{ id }` on acceptance and throws on failure; it throws `new MailTransportError(message, { permanent: true, status? })` for a failure that a retry cannot fix (rejected recipient, unverified sender, bad credentials, payload refused) and any other error counts as transient; core then: direct path, unchanged, `mail.provider-failed` with the redacted log line; queued path, a permanent failure becomes `JobFailure({ retryable: false })` (no further attempts, `jobs.failed` as today) and a transient one is re-thrown for the job backoff; the built-in transports classify too, SMTP in this order, first match wins: an SMTP `responseCode` of 4xx is transient and 5xx is permanent, whatever the nodemailer `code` (a temporary `450` recipient refusal also carries `code: "EENVELOPE"`, and a `454` auth failure carries `EAUTH`); only without a `responseCode` do `EENVELOPE` and `EAUTH` count as permanent; network errors and anything else are transient; Resend 4xx except 408 and 429 permanent, 5xx, 408, 429 and network errors transient; (b) every failure is transient (today); (c) a result object `{ ok: false, retryable }` instead of exceptions.
Recommendation: (a). A permanent refusal retried five times over about 15 minutes only delays the `jobs.failed` signal and can hurt the sender's reputation; network blips keep their retries. Throwing matches what SDKs do and what `deliverMessage` already expects. Defaulting unknown errors to transient is the safe side: a bug in classification costs retries, not lost mail. `status` (a short vendor code such as `550` or `MessageRejected`) is appended to the log line as today's `providerStatus` does; the message passes through `redactAddress` and the logger's redaction. `MailTransportError` sets `name = "MailTransportError"` as a field (ESLint rule). This changes behavior for existing SMTP and Resend users on the queued path only; it goes into the release note (open question 1).
Decided by:

### D7. What stays in core and in which order

Alternatives: (a) core keeps the whole pipeline and calls the transport last, in the same place `deliverMessage` sits today, on both paths: validate, render, decide queue or direct (`sensitive` never queued), resolve attachments, test tap (returns before any transport), `console` (built-in, never a module transport), transport `send`, observe for the dev console; built-in `smtp` and `resend` become internal transports implementing the same interface, so there is one dispatch path; (b) a transport receives the `sendEmail` input and does its own rendering or queueing; (c) keep `deliverMessage`'s `switch` for built-ins and add a branch for modules.
Recommendation: (a). It is what guarantees goal 3: the tap, `sensitive`, redaction and dev console entries cannot differ per transport because transports never see them. Rewriting SMTP and Resend onto the interface makes the D6 classification and the tests apply to them too. (b) would let a vendor adapter bypass the `sensitive` rule. (c) keeps two dispatch paths to test.
Decided by:

### D8. Worker safety and loading cost

Alternatives: (a) `mail-transport.ts` is a worker-safe file kind: no Next.js, no React, enforced by the existing worker-graph test (the file is reached from `src/server-registry.generated.ts`, a root of the graph) and the worker bundle check; the registry imports the small definition file, and the vendor SDK is loaded with a dynamic `import()` inside `send` (or on first use), so an installed but unselected transport costs one tiny module at boot; core loads the registry lazily as `attachment-sources.ts` does, because the server registry imports subscribers that import the mail library; (b) the registry holds a loader `() => import("./mail-transport")`; (c) no rule, documentation only.
Recommendation: (a). The pattern is proven by `log-sink.ts` and `mail-attachments.ts`, and the id must be known at startup for D2 without loading the SDK. The architecture test `src/__tests__/architecture/worker-graph-stays-next-free.test.ts` gets a case for a transport file that imports `next/headers`. (b) hides the id until first use, which breaks D2.
Decided by:

### D9. Test helpers for a transport

Alternatives: (a) `@/shared/lib/mail/testing` gains `mailTransportMessage(overrides?)` (a valid `MailTransportMessage` and context for unit tests of a transport's mapping) and `useMailTransport(transport)` (for the duration of a test, `sendEmail` and `deliverQueuedMail` dispatch to the given transport instead of the configured one, while every core step, including attachment resolution and the queue decision, runs for real; returns `restore()`); `captureMail()` keeps its meaning and wins when both are active (it short-circuits before any transport); (b) only `captureMail()`; (c) a contract-test runner (`runMailTransportContract(transport)`).
Recommendation: (a). A transport author tests the mapping with a fake vendor client (mock only I/O, the repository rule) and the wiring with `useMailTransport` plus a recording transport. (c) is tempting but the contract is small (map fields, classify errors) and a runner would hide the assertions; it can come later. The `mail-ses` tests (T6) are the reference example in the docs.
Decided by:

### D10. Dev console

Alternatives: (a) the snapshot shows the selected id (`ses`, `postmark`) instead of `misconfigured`, by reading the transport ids from the registry; the `devtools.mail` entry gains `transport: string | null` (the id for direct and queued-then-sent mail, `null` for captured or console mail); (b) snapshot only; (c) no change.
Recommendation: (a). In development a developer wants to see which transport a message went to, and both changes are small. The entry stays masked; no vendor response body is stored.
Decided by:

### D11. Where does SES live?

Alternatives: (a) an optional GatoJS module `mail-ses` (`gato/modules/mail-ses.json`, `src/features/mail-ses/{module.ts,env.ts,mail-transport.ts}`), dependency `@aws-sdk/client-sesv2` in its manifest, added with `gato add mail-ses`; (b) inside core behind a lazy `import()`, with `@aws-sdk/client-sesv2` as a core dependency; (c) documentation only (SMTP interface, as today).
Recommendation: (a). It keeps vendor SDKs out of core (international, no lock-in), proves the extension point with a real consumer, and costs a project nothing unless installed. A core dependency (b) adds about 2 MB unpacked plus the shared AWS SDK core to every project, used or not. (c) leaves projects that cannot hand out SMTP secrets (IAM-only policies, workload identity on EKS or ECS) without an answer. The module has no UI, no Prisma model and no routes; `requiresCore` points at the core minor that ships D1 to D10.
Decided by:

### D12. How does the SES transport send?

Alternatives: (a) nodemailer's SES transport over `@aws-sdk/client-sesv2` (`SendEmailCommand` with `Content.Raw`): nodemailer is already a core dependency, builds the same MIME as the SMTP path (headers, reply-to, attachments, `Auto-Submitted`), and passes `ConfigurationSetName` and `EmailTags` through its `ses` field; (b) SESv2 `Content.Simple` built by hand from the message; (c) SES v1 API (`@aws-sdk/client-ses`).
Recommendation: (a), changed after review to (a2) below. One MIME builder for SMTP and SES means attachments and headers behave the same, and no MIME code is written in GatoJS. But nodemailer's SES transport calls `sesClient.send(command)` with no options (Current state), so a cancelled job could not abort its in-flight SES request, and it builds the raw message out of our reach, so we could not check its encoded size (D13).
(a2), the recommendation: build the raw MIME with nodemailer's own builder (`new MailComposer(mail).compile().build()` from `nodemailer/lib/mail-composer`, the same code the SMTP and SES transports use), check its size, then call the SDK directly: `sesClient.send(new SendEmailCommand({ FromEmailAddress, Destination, Content: { Raw: { Data } }, ConfigurationSetName, EmailTags }), { abortSignal: context.signal })`. It keeps one MIME builder and adds about 20 lines over (a). Wrapping nodemailer's transport to inject the signal was rejected: it depends on its internals (`this.ses.sesClient`) and breaks on a nodemailer update.
(b) needs a second mapping of attachments and custom headers that the Simple content type supports less fully. (c) is the legacy API. The `sesClient` is created once per process (like `getSmtpTransport`) on first send.
Decided by:

### D13. SES feature mapping

Recommendation (no real alternatives; listed so the plan can test it):

| Message or context field | SES |
| --- | --- |
| `from` | `From` header and `FromEmailAddress` (from `EMAIL_FROM`, with `senderName`) |
| `to`, `replyTo`, `subject`, `html`, `text`, `headers` | MIME parts and headers built by nodemailer |
| `attachments` | MIME attachments |
| `templateId` | `EmailTags: [{ Name: "template", Value: <tag value> }]`; no tag for raw mail. Tag value: characters outside `[A-Za-z0-9_-]` replaced by `_`; if the result is longer than 256 characters (SES limit; `defineEmail` ids have no length limit), the first 247 characters, `_`, then the first 8 hex characters of the SHA-256 of the full id, so the value stays at most 256 characters and two long ids still get different tags. T6 tests a 300-character id |
| `sensitive` | No change on the SES side; docs warn that click tracking must stay off on the configuration set used for the app, because it rewrites secret links |
| `idempotencyKey` | Not supported by SES; unused |
| `signal` | Passed as `sesClient.send(command, { abortSignal: context.signal })` by the module's own send path (D12 (a2)), not through nodemailer's SES transport, which cannot pass it. An abort before SES answers rejects the call; core treats it as transient. An abort after SES accepted the message cannot undo it, so a retry may still send a duplicate in that narrow window (SES has no idempotency key) |
| Size | After building the raw MIME, a message over the SES limit throws `MailTransportError({ permanent: true, status: "MessageTooLarge" })` before any request. The `mail-ses` `env.ts` also fails at startup when `MAIL_PROVIDER=ses` and `MAIL_MAX_MESSAGE_BYTES` is over 28,000,000 (40,000,000 / 1.37, the base64 growth, minus room for headers), so a message core accepted rarely reaches that check. Smaller messages are not affected (open question 7) |
| Result | `{ id: MessageId }` |
| Errors | D6 classification by SDK exception name (Current state, last row), transient by default |

Decided by:

### D14. SES environment and credentials

Alternatives: (a) `MAIL_PROVIDER=ses`; region from `SES_REGION`, falling back to `AWS_REGION` (one of them required when `MAIL_PROVIDER=ses`); credentials from the AWS SDK default chain only (`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`/`AWS_SESSION_TOKEN`, shared config, web identity on EKS, the ECS task role, EC2 instance metadata), with `allOrNone(["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"])` when keys are given; optional `SES_CONFIGURATION_SET`; the module does not read or rename the AWS variables, so standard AWS tooling and IAM roles work unchanged; (b) required `SES_ACCESS_KEY_ID`/`SES_SECRET_ACCESS_KEY`, like `storage`'s `S3_*`; (c) region only from `AWS_REGION`.
Recommendation: (a). The point of the API transport is "no SMTP secrets": on AWS the role is the credential. `SES_REGION` exists because SES is often used in a different region from the rest of the stack (SES is not offered in every region). `AWS_SECRET_ACCESS_KEY` is already masked by the logger (`secret` fragment). The dev console snapshot shows `ses` and the region, never a key. The manifest lists `SES_REGION`, `SES_CONFIGURATION_SET` (not required) for `.env.example`; the AWS variables are documented, not added to `.env.example`, because an IAM role is the recommended setup.
Decided by:

### D15. Versions, format and ADR

Recommendation:

- `@gatojs/env` 0.6.0 -> 0.7.0: open `MAIL_PROVIDER` pattern, `MailConfig` variant `{ provider: "transport"; id: string }`, the `mailTransports` option of `createEnv`, `checkEnv` and `verifyEnvOnStartup`. `MAIL_PROVIDERS` stays exported as the built-in list (`create-gato-app` keeps its copy).
- core: next minor (0.71.0 -> 0.72.0, or 0.73.0 if DX 3 lands first with 0.72.0): `defineMailTransport`, `MailTransportError`, the transport dispatch, built-ins on the interface, D6 on the queued path, test helpers, dev console field.
- `packages/gato-cli`: minor (0.32.0 -> 0.33.0 or the next free): the `mail-transport.ts` file kind and the `moduleMailTransports` export; `gatoFormat` + 1 (19 -> 20 after DX 3, else 18 -> 19), the ADR-96 precedent for a new file kind.
- `jobs` module: minor. `runSendMail` today forwards only `organizationId`, so D5's `idempotencyKey` (the job id), `attempt` and `signal` cannot reach core without changing it: it takes the full `JobContext` and calls `deliverQueuedMail(payload, { organizationId, jobId, attempt, signal })`; core still makes the permanent or transient decision (D6). `requiresCore` moves to the core minor above (task T2b).
- New module `mail-ses` 0.1.0, `requiresCore` the core minor above.
- `create-gato-app`: patch or minor only if open question 3 is answered yes.
- ADR-102 "Mail transports are module files selected by `MAIL_PROVIDER`; vendor adapters ship as modules". ADR-18 and ADR-64 stay valid and are linked from it.

Decided by:

## Task breakdown

Estimates are working days for one person. "Senior" means the task changes a contract, the generator or security-relevant behavior; "junior" tasks are self-contained and have a clear done criterion. Every task follows the `gato-task` skill (tests by `test-writer` first, strict mode mutation checks).

| Task | Scope | Who | Estimate | Depends on |
| --- | --- | --- | --- | --- |
| T1 | `@gatojs/env`: open `MAIL_PROVIDER` (pattern), `mailTransports` option with `{ id, module, enabled }` descriptors, unknown-id error with suggestion and disabled-module hint, `MailConfig` variant, production rule unchanged; tests for every built-in path staying identical | senior | 1 | none |
| T2 | Core: `defineMailTransport`, `MailTransportMessage`, `MailTransportError`, registry loader, one dispatch path on both paths, SMTP and Resend as internal transports with D6 classification, `idempotencyKey`/`attempt`/`signal` in the context, permanent failures as non-retryable job failures | senior | 2 | T1 |
| T2b | `jobs` module: `runSendMail` passes `jobId`, `attempt` and `signal` from its `JobContext` to `deliverQueuedMail`; tests that the first attempt and a retry of the same job reach the transport with the same `idempotencyKey` and `attempt` 1 then 2, that an aborted signal reaches the transport, and that a permanent `MailTransportError` becomes a non-retryable failure; `jobs` minor, `requiresCore` bump | junior | 0.5 | T2 |
| T3 | `gato-cli`: `mail-transport.ts` file kind, `moduleMailTransports`, ids passed to `createEnv`, `instrumentation.ts` and the worker's `checkEnv`; `gatoFormat` bump; worker-graph test case; `EXTENSION_POINTS.md` row `mail.transport` | senior | 1 | T1, T2 (can start in parallel on the contract) |
| T4 | Test helpers `mailTransportMessage` and `useMailTransport`; dev console snapshot and `transport` field | junior | 1 | T2, T3 |
| T5 | Skills and agent docs: `gato-extend` "Add a mail transport", `gato-new-module` file list, `AGENTS.md` Task Router "Mail" row | junior | 0.5 | T3 |
| T6 | `mail-ses` module: manifest, `env.ts` (D14, plus the `MAIL_MAX_MESSAGE_BYTES` cap of D13), `mail-transport.ts` (D12 (a2), D13: MailComposer, encoded size check, bounded tag value, `abortSignal` passed to `send`), error classification, tests with a fake `sesClient` (I/O only) that assert the options argument holds the job signal, verify the 40 MB, tag and exception-name assumptions | senior | 2 | T2, T3, T4 |
| T7 | Versions, release note (behavior change of D6 for SMTP and Resend on the queued path), `create-gato-app` SES choice if open question 3 is yes | junior | 0.5 | T6 |
| T8 | gatojs-docs (see Docs) | junior, senior review | 1 | T6 |

Total about 9.5 days; T1 to T3 are the critical path (about 4 days).

## Docs to update

- gatojs-docs `guides/email.mdx`: "Choosing the transport" table gets custom transports and `ses`; a new section "Write a mail transport" (module file, id rules, env, error classification, tests); keep the sentence that Mailgun and SES work over SMTP and add that SES also has an API module.
- gatojs-docs new page `modules/mail-ses.mdx`: install, IAM policy (`ses:SendEmail`, `ses:SendRawEmail` on the identity), region, configuration set, sandbox mode note, credentials on ECS, EKS and outside AWS; plus `modules/overview.mdx`.
- gatojs-docs `configuration/environment-variables.mdx`: `MAIL_PROVIDER` type becomes "built-in id or a transport id", the unknown-id error, `SES_REGION`, `SES_CONFIGURATION_SET`.
- gatojs-docs `concepts/module-registry.mdx` and `concepts/extension-points.mdx`: the `mail-transport.ts` file kind.
- gatojs-docs deployment pages (`deployment/docker.mdx`, `kubernetes.mdx`, `self-hosting.mdx`): one line each on IAM roles for SES.
- gatojs-docs release notes for the core minor and the new module.
- In this repository: `EXTENSION_POINTS.md` (generated), `.agents/skills/gato-extend/SKILL.md`, `.agents/skills/gato-new-module/SKILL.md`, `AGENTS.md` Task Router, ADR-102.

## Open questions

Each question has a recommendation, so the owner can answer "yes".

1. [open] Should the mail job stop retrying permanent failures (rejected address, unverified sender, wrong API key) for the existing SMTP and Resend providers too, with a line in the release note? Options: (a) yes, for every transport (Recommended): the failure shows in `/admin/jobs` at once instead of after five attempts; (b) only for new transports: existing projects keep today's retries, but two rules exist side by side.
2. [open] Should SES ship as a separate optional module `mail-ses` rather than inside core? Options: (a) a separate module (Recommended): projects that do not use AWS do not download the AWS SDK; (b) inside core behind a lazy import: one less `gato add` step, but every project carries about 2 MB of SDK.
3. [open] Should the `create-gato-app` wizard offer "Amazon SES (API)" as a mail choice that adds the `mail-ses` module? Options: (a) yes, in this release (Recommended): new projects on AWS start without SMTP secrets, about half a day of work; (b) later: docs only for now.
4. [open] Should Resend later move out of core into its own module (`mail-resend`), so core holds no vendor SDK? Options: (a) not now, record it as a follow-up (Recommended): moving it breaks existing projects and needs a migration step; (b) yes, in this release: core becomes vendor-neutral at once, with a breaking change for Resend users.
5. [open] Should a project add its own transport only through a project module (folder with `module.ts`, `env.ts` and `mail-transport.ts`), with no separate `src/gato.mail.ts` file? Options: (a) only through a module (Recommended): one way, and the transport's variables are validated by its `env.ts`; (b) also `src/gato.mail.ts`: quicker for one file, but its variables have no place to be validated.
6. [open] For SES, should the region come from `SES_REGION` with a fallback to `AWS_REGION`, and credentials only from the standard AWS chain (IAM role or `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`)? Options: (a) yes (Recommended): IAM roles work with no secret in the app; (b) separate `SES_ACCESS_KEY_ID`/`SES_SECRET_ACCESS_KEY` like `storage`: consistent with `storage`, but forces static keys.
7. [open] With SES selected, should the app refuse to start when `MAIL_MAX_MESSAGE_BYTES` is set above 28,000,000 bytes, because SES counts the size after attachments are encoded (about 37% larger)? Options: (a) yes, fail at startup with a clear message (Recommended): the operator sees the limit before a large mail is lost; (b) lower the value silently to 28,000,000 and log a warning: no startup failure, but the configured value is not the one used.
