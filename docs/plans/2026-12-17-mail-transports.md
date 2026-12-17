# Mail transports, `mail-resend` and `mail-ses`: plan

Spec: [`2026-12-17-mail-transports.md`](../specs/2026-12-17-mail-transports.md) (decided by the owner on 2026-12-17: D1 to D15 and open questions 1 to 7 as recommended, except open question 4 = (b): Resend moves out of core into the module `mail-resend` in this release, a breaking change with a migration step). Base: `origin/main` at `df06c0db` (GatoJS 0.118.0, core 0.73.0, `jobs` 0.13.1, `storage` 0.3.1, `@gatojs/env` 0.6.0, `packages/gato-cli` 0.34.0, `create-gato-app` 0.5.1, `gatoFormat` 20, latest ADR on main 100; ADR 101 is reserved by the user events spec and ADR 103 and 104 by the DX 5 spec, so this plan uses ADR 102 as the spec does). Task mode: strict (the GatoJS repository has `gato/gato.json`).

Integration branch: `feat/mail-transports`, created from `origin/main` before T1. Each task is one branch and one PR into it. Why an integration branch: T2 removes the Resend code from core and T6b brings it back as a module; `main` must never hold one without the other, because a Resend project would lose mail in between. Versions are bumped once, in T7.

## Who this plan is for

A developer joining in January 2027 should be able to pick any task below without reading this whole file. Each task says why it exists, which files it touches, which spec section decides it, what "done" means and how to check it. Read these first, once:

- `AGENTS.md` (hard rules, the "Tests that try to break the code" section) and `.agents/skills/gato-task/SKILL.md` (how a task runs: tests first, then code).
- The spec sections [Terms used in this spec][terms] and [Current state][current]: every file named there was checked on `origin/main` at `df06c0db` for this plan.
- How the mail pipeline works today: `src/shared/lib/mail/send-email.ts` (`deliverDirectly`), `src/shared/lib/mail/deliver-queued.ts` (`deliverQueuedMail`), `src/shared/lib/mail/deliver.ts` (`deliverMessage`, the `switch` this plan replaces), `packages/env/src/mail.ts` (`resolveMailConfig`, `mailRules`).

## Process per task

1. `test-writer` writes the tests from the Behaviors and shows the red run for the right reason.
2. The implementer makes them green with the tests locked (`.gato/phase` = `implement` in its worktree).
3. `test-reviewer` runs its checklist, then `npm run test:mutation:task -- <task files>`; every surviving mutant in changed lines is killed or justified.
4. Gates, as listed in each task.

Rules for every task:

- Expected values are literals: env issue lines, error messages, SES command inputs, log fields typed in the test. Never the output of `resolveMailConfig`, `classifySmtpError`, `sesTagValue` or any other production function.
- Startup and configuration errors are developer text in English, like the existing env rules. They are not i18n keys (spec, [Decisions][decisions], first paragraph).
- Mock only I/O: the nodemailer transport object, the Resend client, the SES client. Never mock `@gatojs/env`, the transport dispatch or the error classification under test.
- Tests that need Postgres or Redis set `INTEGRATION_DATABASE_URL` and `INTEGRATION_REDIS_URL` to the agent's own containers, never a shared default.
- No vendor SDK is imported outside `src/features/mail-resend/` and `src/features/mail-ses/` (T2 adds an architecture test for it).

## Messages and locale

No new app keys. A transport failure keeps the existing code `mail.provider-failed`; T2 asserts both texts:

| Key                           | pl                              | en                          |
| ----------------------------- | ------------------------------- | --------------------------- |
| `mail.errors.provider-failed` | Nie udało się wysłać wiadomości | The email could not be sent |

The dev console Mail tab shows the transport id raw, like it shows `delivery` today (`src/features/devtools/components/mail-tab.tsx`), so T4 adds no key either.

## Overlaps with other lanes

| File                                                                                  | Other lane                                                    | This plan                                                                           |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `gato/modules/core.json`, `package.json`, `package-lock.json`                         | dependabot #477 may bump core to 0.73.1; DX 5 and user events | T2 drops `resend` from `core.json` only; T7 takes the next free core minor          |
| `packages/gato-cli` version, `gato/gato.json` `gatoFormat`                            | DX 5 may need a format bump                                   | T7 takes the next free format and `gato-cli` minor                                  |
| `AGENTS.md` Task Router, `.agents/skills/gato-extend/SKILL.md`                        | user events (T8), DX 5 (T14) add rows                         | T5 edits only the "Mail" row and adds one `gato-extend` row; rebase, do not reorder |
| `src/shared/lib/modules/extension-points.json`, `EXTENSION_POINTS.md`                 | user events add event rows                                    | T2 adds `mail.transport` under `mail`                                               |
| `docs/adrs/README.md`                                                                 | ADR 101 (user events), ADR 103 and 104 (DX 5)                 | ADR 102 in T5; if 102 is taken at merge time, take the next free number             |
| `src/features/jobs/**` (`jobs` module)                                                | none in flight                                                | T3 (`worker/main.ts`), T2b (`services/send-mail-job.ts`)                            |
| `.github/workflows/gatojs.yml` combos, `src/__tests__/gatojs-workflow-matrix.test.ts` | none in flight                                                | T6 and T6b add their module to the "all" combos                                     |

## Waves

At most two lanes run at once.

| Wave | Tasks   | Notes                                                                                                                          |
| ---- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1    | T1, T7b | disjoint: `packages/env`; `packages/gato-cli/src/update/` (the update hint reads manifests only, no env code)                  |
| 2    | T3, T7c | disjoint: generator, `instrumentation.ts`, worker env check; `packages/create-gato-app`                                        |
| 3    | T2      | core dispatch; needs the `createEnv` option (T1) and the generated `moduleMailTransports` export (T3)                          |
| 4    | T2b, T4 | disjoint: `jobs` mail job; test helpers and dev console                                                                        |
| 5    | T6, T6b | disjoint feature folders; both append to `.gato/state.json`, `package.json` and the workflow combos (the second rebases lines) |
| 6    | T5      | skills, `AGENTS.md`, ADR 102; written once the module names and files exist                                                    |
| 7    | T7      | versions, release note, whole-branch review, PR `feat/mail-transports` -> `main`                                               |
| 8    | T8      | gatojs-docs, after the release is on `main`                                                                                    |

The spec's task list ran T2 before T3. This plan runs T3 first: T2's lazy loader reads `moduleMailTransports` from `src/server-registry.generated.ts`, which only the generator may write, and the generator needs nothing from T2 (it emits import lines as strings). The critical path stays T1, T3, T2 (about 4 days).

## Task table

| Task | Title                                                   | Branch                             | Depends on   | Model  | Estimate      |
| ---- | ------------------------------------------------------- | ---------------------------------- | ------------ | ------ | ------------- |
| T1   | `@gatojs/env`: open `MAIL_PROVIDER`, transport ids      | `feat/mail-t1-env`                 | none         | opus   | M (5 to 6 h)  |
| T7b  | `gato update` hint for variables that moved to a module | `feat/mail-t7b-update-hint`        | none         | sonnet | S (2 to 3 h)  |
| T3   | Generator: `mail-transport.ts` file kind                | `feat/mail-t3-generator`           | T1           | opus   | M (4 to 6 h)  |
| T7c  | `create-gato-app`: Resend and SES choices add modules   | `feat/mail-t7c-wizard`             | none         | sonnet | M (3 to 4 h)  |
| T2   | Core: transport contract, one dispatch, SMTP, no Resend | `feat/mail-t2-core-dispatch`       | T1, T3       | opus   | L (8 to 10 h) |
| T2b  | `jobs`: job id, attempt and signal reach the transport  | `feat/mail-t2b-jobs-context`       | T2           | sonnet | S (2 to 3 h)  |
| T4   | Test helpers, raw MIME helper, dev console transport    | `feat/mail-t4-helpers-devtools`    | T2           | sonnet | M (3 to 4 h)  |
| T6   | Module `mail-ses`                                       | `feat/mail-t6-ses`                 | T2, T3, T4   | opus   | L (6 to 8 h)  |
| T6b  | Module `mail-resend`                                    | `feat/mail-t6b-resend`             | T2, T3, T4   | sonnet | M (4 to 5 h)  |
| T5   | Skills, `AGENTS.md`, ADR 102                            | `docs/mail-t5-docs`                | T6, T6b      | sonnet | S (2 h)       |
| T7   | Versions, release note, branch review                   | `chore/mail-t7-release`            | all above    | sonnet | M (3 to 4 h)  |
| T8   | gatojs-docs pages                                       | gatojs-docs `docs/mail-transports` | T7 on `main` | sonnet | M (3 to 4 h)  |

Total: about 45 to 60 hours of agent work (the spec's 11 working days for one person).

## T1. `@gatojs/env`: open `MAIL_PROVIDER`, transport ids

**Branch:** `feat/mail-t1-env` · Depends on: none · Status: todo · Model: opus · Estimate: M (5 to 6 h)

Versions: none (integration branch).

Why: `MAIL_PROVIDER` is a closed enum (`smtp`, `resend`, `console`), so no module can add a provider. The env package must accept transport ids contributed by modules while keeping a typo a startup error, and Resend leaves the built-in list. Spec: [D2][d2], [D3][d3], [D15][d15]; [Current state][current] rows 1 to 6.

Seams:

- `packages/env/src/mail.ts`:
  - `export const MAIL_PROVIDERS = ["smtp", "console"] as const` (`resend` removed).
  - `export const MAIL_TRANSPORT_ID_PATTERN = /^[a-z][a-z0-9-]{1,31}$/`.
  - `export type MailTransportDescriptor = { id: string; module: string; enabled: boolean; detectFrom?: string }` (`detectFrom`: the one env variable whose non-empty value selects this transport when `MAIL_PROVIDER` is unset; see open question 1).
  - `export type MailEnvOptions = { mailTransports?: readonly MailTransportDescriptor[] }`.
  - `export const MODULE_MAIL_TRANSPORT_HINTS: readonly { id: string; module: string; detectFrom?: string }[]` = `[{ id: "resend", module: "mail-resend", detectFrom: "RESEND_API_KEY" }, { id: "ses", module: "mail-ses" }]` (error text only, open question 2).
  - `MailConfig` = the two `smtp` variants, `{ provider: "transport"; id: string }`, `{ provider: "console"; explicit: boolean }` (the `resend` variant removed).
  - `MailEnv` drops `RESEND_API_KEY`; `resolveMailConfig(env: MailEnv & Record<string, unknown>, options?: MailEnvOptions): MailConfig`.
  - `export function mailTransportRules(options: MailEnvOptions): EnvRule` (unknown id, disabled module, module not installed, duplicate id, ambiguous detection).
  - `mailRuleList` drops `requiredForProvider("MAIL_PROVIDER", "resend", ["RESEND_API_KEY"])` (it moves to `mail-resend`, T6b). `PROVIDER_VARIABLES` keeps `RESEND_API_KEY` (spec D3: the production rule still counts it) and the production message stays word for word (open question 7).
  - `envWarnings(env: WarningEnv, options?: MailEnvOptions): string[]`.
- `packages/env/src/core-env-schema.ts`: `mailProvider()` trims, lowercases and checks `MAIL_TRANSPORT_ID_PATTERN` instead of `z.enum(MAIL_PROVIDERS)`; `RESEND_API_KEY` removed from `coreEnvObject` and `CORE_ENV_NAMES`.
- `packages/env/src/check-env.ts`: `checkEnv(source, moduleSchemas, options?: MailEnvOptions)`, `parseEnv(source, moduleSchemas, options?)`, `verifyEnvOnStartup(source, io, moduleSchemas, options?)`; `fullSchema` intersects `mailTransportRules(options ?? {})` as a raw rule (the `rawMailRules` pattern of `core-env-schema.ts`).
- `packages/env/src/create-env.ts`: `createEnv(moduleSchemas, options?: MailEnvOptions)`.
- `packages/env/src/index.ts`: exports `MAIL_TRANSPORT_ID_PATTERN`, `MODULE_MAIL_TRANSPORT_HINTS`, `mailTransportRules`, types `MailTransportDescriptor`, `MailEnvOptions`.
- Tests: `packages/env/src/__tests__/mail-transports.test.ts` (new); existing `mail.test.ts`, `core-env-schema.test.ts`, `core-env-names.test.ts`, `env-check.test.ts`, `create-env.test.ts`, `mail-target-env.test.ts` lose their Resend cases (the test-writer moves them into the T6b list in a note on the PR, it does not delete coverage silently).

Descriptor fixtures used below: `SES = { id: "ses", module: "mail-ses", enabled: true }`, `RESEND = { id: "resend", module: "mail-resend", enabled: true, detectFrom: "RESEND_API_KEY" }`, `SES_OFF = { ...SES, enabled: false }`, `ACME = { id: "ses", module: "acme-mail", enabled: true }`. A base env has valid `DATABASE_URL`, `BETTER_AUTH_SECRET`, `APP_URL`, `EMAIL_FROM`.

### Behaviors

1. `checkEnv({ ...base, MAIL_PROVIDER: "ses" }, [], { mailTransports: [SES] })` -> `{ ok: true }`; `resolveMailConfig` on that env with the same options -> `{ provider: "transport", id: "ses" }`; `MAIL_PROVIDER: " SES "` -> the same.
2. `MAIL_PROVIDER: "sess"`, `[SES, RESEND]` -> issues `[{ name: "MAIL_PROVIDER", message: 'unknown mail provider "sess"; known: smtp, console, ses, resend (did you mean "ses"?)' }]`.
3. `MAIL_PROVIDER: "postmark"`, `[SES]` -> `[{ name: "MAIL_PROVIDER", message: 'unknown mail provider "postmark"; known: smtp, console, ses' }]` (no suggestion beyond edit distance 2); `"smpt"`, `[]` -> `'unknown mail provider "smpt"; known: smtp, console (did you mean "smtp"?)'`.
4. `MAIL_PROVIDER: "ses"`, `[SES_OFF]` -> `[{ name: "MAIL_PROVIDER", message: 'mail transport "ses" comes from module "mail-ses", which is disabled' }]`.
5. `MAIL_PROVIDER: "resend"`, no options -> `[{ name: "MAIL_PROVIDER", message: 'mail transport "resend" is provided by module "mail-resend"; run gato add mail-resend' }]`; `MAIL_PROVIDER: "ses"`, `{ mailTransports: [] }` -> the same with `"ses"`, `"mail-ses"`, `gato add mail-ses`.
6. `[SES, ACME]` with any `MAIL_PROVIDER` (also unset) -> `[{ name: "MAIL_PROVIDER", message: 'mail transport id "ses" is declared by modules "mail-ses" and "acme-mail"' }]`; `[SES, { ...ACME, enabled: false }]` -> no duplicate issue.
7. `MAIL_PROVIDER: "SES!"` -> `[{ name: "MAIL_PROVIDER", message: 'must be a mail transport id: lowercase letters, digits and "-", 2 to 32 characters, starting with a letter' }]`; `"s"` -> the same message; a 32-character id `"a" + "b".repeat(31)` registered as a descriptor -> `{ ok: true }`.
8. Detection, `MAIL_PROVIDER` unset: `SMTP_URL: "smtp://localhost:1025"`, `RESEND_API_KEY: "re_1"`, `[RESEND]` -> `{ provider: "smtp", transport: "smtp://localhost:1025" }`; only `RESEND_API_KEY: "re_1"`, `[RESEND]` -> `{ provider: "transport", id: "resend" }`; nothing set -> `{ provider: "console", explicit: false }`; `MAIL_PROVIDER: "ses"` with `RESEND_API_KEY` set -> `{ provider: "transport", id: "ses" }` (explicit wins).
9. Detection without the module: only `RESEND_API_KEY: "re_1"`, `{ mailTransports: [] }` -> `[{ name: "RESEND_API_KEY", message: 'RESEND_API_KEY is read by module "mail-resend", which is not installed; run gato add mail-resend' }]`; with `[{ ...RESEND, enabled: false }]` -> `[{ name: "RESEND_API_KEY", message: 'RESEND_API_KEY is read by module "mail-resend", which is disabled' }]`; with `SMTP_URL` also set -> `{ ok: true }` and SMTP selected (never a silent fallback to `console`).
10. Ambiguous detection: `RESEND_API_KEY: "re_1"`, `POSTMARK_TOKEN: "pm_1"`, `[RESEND, { id: "postmark", module: "acme-postmark", enabled: true, detectFrom: "POSTMARK_TOKEN" }]` -> `[{ name: "MAIL_PROVIDER", message: "set MAIL_PROVIDER: RESEND_API_KEY (resend) and POSTMARK_TOKEN (postmark) both select a mail transport" }]`.
11. Production rule unchanged: `TARGET_ENV: "production"`, nothing set -> `[{ name: "MAIL_PROVIDER", message: "no mail provider configured for production: set SMTP_HOST, SMTP_URL or RESEND_API_KEY, or MAIL_PROVIDER=console to send no mail" }]`; `TARGET_ENV: "production"`, `MAIL_PROVIDER: "ses"`, `[SES]` -> `{ ok: true }`; `TARGET_ENV: "staging"`, nothing set -> `envWarnings` `["no mail provider configured for staging: mail is only logged"]`.
12. Built-in paths stay identical (copy of today's `mail.test.ts` SMTP and console cases, Resend rows removed): `MAIL_PROVIDER: "smtp"` without host -> `[{ name: "SMTP_HOST", message: 'SMTP_HOST or SMTP_URL is required when MAIL_PROVIDER is "smtp"' }]`; `MAIL_PROVIDER: "console"` -> `{ provider: "console", explicit: true }`.
13. `CORE_ENV_NAMES` does not contain `"RESEND_API_KEY"`; `MAIL_PROVIDERS` equals `["smtp", "console"]`.
14. `createEnv([], { mailTransports: [SES] })` with `process.env.MAIL_PROVIDER = "ses"` -> reading `env.MAIL_PROVIDER` returns `"ses"`; with `"sess"` -> throws `Error` whose message contains `unknown mail provider "sess"`.
15. Property (`test.prop`): any id matching `MAIL_TRANSPORT_ID_PATTERN` registered as an enabled descriptor and set as `MAIL_PROVIDER` -> `resolveMailConfig` returns `{ provider: "transport", id }` unless the id is `smtp` or `console`.

### Mutations to kill

- The suggestion threshold changed from 2 to 1 or 3 -> behaviors 2, 3 (`"smpt"` is distance 2, `"postmark"` is far).
- Disabled descriptors counted as known -> behavior 4.
- The duplicate check applied to disabled descriptors, or only when `MAIL_PROVIDER` is set -> behavior 6.
- Detection placed before SMTP, or the explicit value not winning -> behavior 8.
- The not-installed detection issue removed (silent `console`) -> behavior 9.
- The ambiguity check removed (first wins) -> behavior 10.
- `RESEND_API_KEY` dropped from `PROVIDER_VARIABLES` -> behavior 9 (production with the key alone must reach the module issue, not the production line); the production message edited -> behavior 11.
- The pattern's length bounds changed -> behavior 7.

Gates: `npm run verify` (runs the `packages/env` tests); the `gato-code-review` skill; the `gato-security-review` skill (startup validation of secrets).

Done when: every behavior is green, `npm run verify` passes, and `git grep -n '"resend"' packages/env/src -- ':!**/__tests__/**'` shows only `MODULE_MAIL_TRANSPORT_HINTS`.

## T7b. `gato update` hint for variables that moved to a module

**Branch:** `feat/mail-t7b-update-hint` · Depends on: none · Status: todo · Model: sonnet · Estimate: S (2 to 3 h)

Versions: none (integration branch).

Why: after this release a project that sends through Resend fails at startup until it runs `gato add mail-resend` (spec [D7][d7], migration step). `gato update` should say so at the moment the developer updates. The hint is generic so gato-cli holds no vendor name: a variable that the project sets and that a target module's manifest declares, while that module is not installed (open question 8).

Seams:

- `packages/gato-cli/src/update/report.ts`: `export function movedVariableHints(input: { projectEnv: Readonly<Record<string, string>>; installed: readonly string[]; target: SourceSnapshot }): string[]`; `successHints(base, target, extra?: { projectEnv: Readonly<Record<string, string>>; installed: readonly string[] })` appends them.
- `packages/gato-cli/src/commands/update.ts`: reads the project's `.env` (names and whether the value is non-empty; values are never printed or logged) before the merge and passes it with the installed module names to `successHints`.
- Tests: `packages/gato-cli/src/update/__tests__/report-moved-variables.test.ts` (new).

### Behaviors

1. `projectEnv: { RESEND_API_KEY: "re_1" }`, `installed: ["core", "jobs"]`, a target with manifest `mail-resend` whose `env` lists `RESEND_API_KEY` -> `["RESEND_API_KEY is now read by module mail-resend, which is not installed: run npm run gato -- add mail-resend"]`.
2. The same with `installed: ["core", "mail-resend"]` -> `[]`.
3. `projectEnv: { RESEND_API_KEY: "" }` (the old `.env.example` default) -> `[]`; no `.env` file -> `[]`.
4. Two variables of one module set -> one line for the module, variables joined: `"RESEND_API_KEY, RESEND_WEBHOOK_SECRET are now read by module mail-resend, which is not installed: run npm run gato -- add mail-resend"` (fixture manifest with two variables).
5. A variable declared by an installed module and set -> `[]` (no hint for normal variables).
6. The value `re_secret_value` never appears in any printed line or in the thrown error when `.env` is unreadable (the update continues without hints).

### Mutations to kill

- The installed check removed -> behavior 2.
- Empty values counted as set -> behavior 3.
- One line per variable instead of per module -> behavior 4.

Gates: `npm run verify` (runs the `packages/gato-cli` tests and the bundle check); rebuild `.gato/bin/gato.mjs` with the CLI's bundle script; the `gato-code-review` skill.

Done when: behaviors green, the bundle is up to date, and `git grep -ni resend packages/gato-cli/src -- ':!**/__tests__/**'` is empty.

## T3. Generator: `mail-transport.ts` file kind

**Branch:** `feat/mail-t3-generator` · Depends on: T1 · Status: todo · Model: opus · Estimate: M (4 to 6 h)

Versions: none (integration branch).

Why: a module contributes a transport by having `src/features/<x>/mail-transport.ts` (spec [D1][d1]). `gato generate` must find it, list it in the worker-safe server registry, and hand the transport ids to the env check at startup in both the Next app and the worker (spec [D2][d2], [D8][d8]). The precedents are `log-sink.ts` and `mail-attachments.ts` (`packages/gato-cli/src/generate/index.ts` `detectFeature`, `packages/gato-cli/src/generate/registry.ts`).

Seams:

- `packages/gato-cli/src/generate/index.ts`: `detectFeature` sets `hasMailTransport: await exists(join(base, "mail-transport.ts"))`.
- `packages/gato-cli/src/generate/registry.ts`: `RegistryModule.hasMailTransport: boolean`; the server registry gains, for modules with the file, `import { mailTransport as <camel>MailTransport } from "@/features/<x>/mail-transport";`, `export const moduleMailTransports = enabledModuleEntries([...], gatoConfig);`, `export const mailTransportDescriptors = mailTransportDescriptorsOf([...], gatoConfig);` (all modules, enabled or not), and `export const env = createEnv(moduleEnvSchemas, { mailTransports: mailTransportDescriptors });`. Without such modules: `export const moduleMailTransports: never[] = [];` and `export const mailTransportDescriptors: never[] = [];`.
- `src/shared/lib/mail/transport-descriptors.ts` (new, worker-safe, imports only `@gatojs/env` types and `enabledModuleEntries` from `@/shared/lib/modules/gato-config`): `export function mailTransportDescriptorsOf(entries: readonly { module: string; value: { id: string; detectFrom?: string } }[], config: GatoConfig): MailTransportDescriptor[]`.
- `src/instrumentation.ts`: `verifyEnvOnStartup(process.env, processStartupIo, moduleEnvSchemas, { mailTransports: mailTransportDescriptors })`.
- `src/features/jobs/worker/main.ts` `verifyEnv`: `checkEnv(process.env, moduleEnvSchemas, { mailTransports: mailTransportDescriptors })` and `envWarnings(result.env, { mailTransports: mailTransportDescriptors })`.
- `scripts/lib/architecture/worker-graph.ts`: `WORKER_ROOT_FILES` gains `mail-transport` in the feature file list.
- Regenerated: `src/server-registry.generated.ts` (empty lists; the repository has no transport module until T6).
- Tests: `packages/gato-cli/src/generate/__tests__/registry-mail-transports.test.ts` (new, modelled on `registry-log-sinks.test.ts`), `src/__tests__/architecture/worker-graph-stays-next-free.test.ts` (one case), `src/__tests__/instrumentation.test.ts`, `src/shared/lib/mail/__tests__/transport-descriptors.test.ts` (new).

### Behaviors

1. `renderRegistry([{ name: "mail-ses", ...base, hasMailTransport: true }], ["pl"], { hasGatoConfig: true })` -> server registry lines contain `import { mailTransport as mailSesMailTransport } from "@/features/mail-ses/mail-transport";`, `export const moduleMailTransports = enabledModuleEntries([{ module: "mail-ses", value: mailSesMailTransport }], gatoConfig);` and `export const mailTransportDescriptors = mailTransportDescriptorsOf([{ module: "mail-ses", value: mailSesMailTransport }], gatoConfig);`.
2. No module with the file -> lines `export const moduleMailTransports: never[] = [];` and `export const mailTransportDescriptors: never[] = [];`, and no import of `mailTransportDescriptorsOf`.
3. Either case -> the line `export const env = createEnv(moduleEnvSchemas, { mailTransports: mailTransportDescriptors });`.
4. `detectFeature` on a fixture folder with `mail-transport.ts` -> `hasMailTransport: true`; without -> `false`.
5. `mailTransportDescriptorsOf([{ module: "mail-ses", value: { id: "ses" } }, { module: "mail-resend", value: { id: "resend", detectFrom: "RESEND_API_KEY" } }], { modules: { "mail-ses": { enabled: false } } })` -> `[{ id: "ses", module: "mail-ses", enabled: false }, { id: "resend", module: "mail-resend", enabled: true, detectFrom: "RESEND_API_KEY" }]`.
6. Worker graph: a fixture `src/features/acme-mail/mail-transport.ts` importing `src/shared/lib/helper.ts` that imports `next/headers` -> one violation starting with `src/features/acme-mail/mail-transport.ts reaches next/headers via `.
7. `register()` in `instrumentation.ts` with the registry mocked to `mailTransportDescriptors = [{ id: "ses", module: "mail-ses", enabled: true }]` and `MAIL_PROVIDER=ses` -> `processStartupIo.exit` not called; with `MAIL_PROVIDER=sess` -> `exit(1)` and the error report contains `- MAIL_PROVIDER: unknown mail provider "sess"`.
8. Worker `verifyEnv` with the same mock and `MAIL_PROVIDER=sess` -> throws with a message containing `unknown mail provider "sess"`.
9. `npm run gato -- generate && git diff --exit-code` -> clean after the regenerated file is committed.

### Mutations to kill

- `enabledModuleEntries` replaced by the raw list in `moduleMailTransports` -> behavior 1 (string) and T2 behavior 12.
- Descriptors filtered by enabled state before building them -> behavior 5 (the disabled `mail-ses` row must stay, so T1 behavior 4 can name it).
- The options argument dropped from `verifyEnvOnStartup` or the worker's `checkEnv` -> behaviors 7, 8.
- `mail-transport` missing from `WORKER_ROOT_FILES` -> behavior 6.

Gates: `npm run verify`; `npm run gato -- generate && git diff --exit-code`; rebuild `.gato/bin/gato.mjs`; the `gato-code-review` skill.

Done when: behaviors green and a scratch module with a `mail-transport.ts` (deleted before commit) shows up in the regenerated registry.

## T7c. `create-gato-app`: Resend and SES choices add modules

**Branch:** `feat/mail-t7c-wizard` · Depends on: none · Status: todo · Model: sonnet · Estimate: M (3 to 4 h)

Versions: none (integration branch).

Why: the wizard offers `resend` today and writes `RESEND_API_KEY`; after this release that also needs the `mail-resend` module, or the new project does not start. Spec open question 3 adds an "Amazon SES (API)" choice that adds `mail-ses`. Spec: [D7][d7], [D15][d15], [Current state][current] row "create-gato-app keeps its own copy".

Seams:

- `packages/create-gato-app/src/args.ts`: `MailProvider = "smtp" | "resend" | "ses" | "console"`; flag `--ses-region <region>`; `CreateCliArgs.sesRegion: string | null`; usage lines updated.
- `packages/create-gato-app/src/questions.ts`: `MailAnswer` gains `{ provider: "ses"; region: string }`; `askMailProvider` adds `{ value: "ses", label: "ses", hint: "Amazon SES over the AWS API, IAM role or AWS keys" }`; `collectAnswers` merges the mail module into `modules`.
- `packages/create-gato-app/src/mail-modules.ts` (new): `export function mailModules(mail: MailAnswer, available: readonly string[]): string[]`.
- `packages/create-gato-app/src/env-file.ts` `mailValues`: SES -> `{ MAIL_PROVIDER: "ses", SES_REGION: region, SMTP_URL: "" }`.
- Tests: `args.test.ts`, `questions.test.ts`, `env-file.test.ts`, `mail-modules.test.ts` (new).

### Behaviors

1. `mailModules({ provider: "resend", apiKey: "re_1" }, ["mail-resend", "mail-ses"])` -> `["mail-resend"]`; `{ provider: "ses", region: "eu-west-1" }` -> `["mail-ses"]`; `smtp` and `console` -> `[]`.
2. Source without the module (an older `--gato-version`): `mailModules({ provider: "resend", apiKey: "re_1" }, [])` -> `[]` (Resend is still in that core); `{ provider: "ses", ... }` with `[]` -> throws `Error("--mail-provider ses needs GatoJS with the mail-ses module")`.
3. `--yes --mail-provider resend --resend-api-key re_1 --modules jobs` -> answers `modules` equal `["jobs", "mail-resend"]`.
4. `--yes --mail-provider ses --ses-region eu-west-1` -> `.env` values `MAIL_PROVIDER=ses`, `SES_REGION=eu-west-1`, `SMTP_URL=`; modules contain `"mail-ses"`; no AWS key is asked or written.
5. `--yes --mail-provider ses` without `--ses-region` -> throws `"--mail-provider ses needs --ses-region (or drop --yes to be asked)"`; `--ses-region eu-west-1 --mail-provider smtp` -> throws `"--ses-region needs --mail-provider ses"`.
6. Interactive: the mail select lists `smtp`, `resend`, `ses`, `console` in that order; choosing `ses` asks `"SES region"` with initial value `"us-east-1"`.
7. `--mail-provider postmark` -> throws `"--mail-provider: use smtp, resend, ses or console"`.

### Mutations to kill

- The module not merged into `modules` -> behaviors 3, 4.
- The availability check removed (an old source gets an unknown module) -> behavior 2.
- `SES_REGION` not written -> behavior 4.

Gates: `npm run verify` (runs the `packages/create-gato-app` tests); the `gato-code-review` skill.

Done when: behaviors green and `node packages/create-gato-app/dist/index.js --help` (after its build) lists `--ses-region`.

## T2. Core: transport contract, one dispatch, SMTP, no Resend

**Branch:** `feat/mail-t2-core-dispatch` · Depends on: T1, T3 · Status: todo · Model: opus · Estimate: L (8 to 10 h)

Versions: none (integration branch).

Why: this is the heart of the feature. Core gets a public transport contract, calls exactly one transport at the end of both mail paths, rewrites SMTP onto that contract with the permanent or transient classification, and deletes the Resend code so core holds no vendor SDK. Spec: [D5][d5], [D6][d6], [D7][d7], [D8][d8], [D9][d9] (`useMailTransport` part), goals 1, 3, 4, 8, 9.

Seams:

- `src/shared/lib/mail/transport.ts` (new):
  - `export type MailTransportMessage = { from: { address: string; name?: string }; to: string; replyTo?: string; subject: string; html: string; text: string; headers: Readonly<Record<string, string>>; attachments: readonly { filename: string; contentType: string; content: Uint8Array }[] }`.
  - `export type MailTransportContext = { templateId: string | null; sensitive: boolean; delivery: "direct" | "queued"; idempotencyKey: string; attempt: number; signal: AbortSignal }`.
  - `export interface MailTransport { id: string; detectFrom?: string; send(message: MailTransportMessage, context: MailTransportContext): Promise<{ id: string | null }> }`.
  - `export function defineMailTransport<T extends MailTransport>(transport: T): T` (checks `MAIL_TRANSPORT_ID_PATTERN` from `@gatojs/env` and the reserved `smtp`, `console`; throws `MailOptionsError` from `./errors`).
  - `export class MailTransportError extends Error { name = "MailTransportError"; readonly permanent: boolean; readonly status: string | undefined; constructor(message: string, options: { permanent: boolean; status?: string; cause?: unknown }) }`.
- `src/shared/lib/mail/smtp-transport.ts` (new): `export function classifySmtpError(error: unknown): MailTransportError`; `export function smtpTransport(settings: string | SmtpOptions): MailTransport` (id `smtp`, uses `getSmtpTransport` from `./providers`, wraps every failure with `classifySmtpError`).
- `src/shared/lib/mail/transports.ts` (new): `export async function loadMailTransports(): Promise<{ transports: ReadonlyMap<string, MailTransport>; descriptors: readonly MailTransportDescriptor[] }>` (lazy `import("@/server-registry.generated")`, like `loadMailAttachmentSources`); `export function transportFor(config: Exclude<MailConfig, { provider: "console" }>, transports: ReadonlyMap<string, MailTransport>): MailTransport`.
- `src/shared/lib/mail/deliver.ts`: `deliverMessage` and `OutgoingMessage` replaced by `export async function deliverThroughTransport(transport: MailTransport, message: MailTransportMessage, context: MailTransportContext): Promise<{ id: string | null }>`; the Resend branch and `resendAttachments` deleted.
- `src/shared/lib/mail/providers.ts`: `getResend` and the `resend` import deleted; `getSmtpTransport` stays.
- `src/shared/lib/mail/send-email.ts` `deliverDirectly`: `resolveMailConfig(env, { mailTransports: descriptors })`; context `{ templateId, sensitive, delivery: "direct", idempotencyKey: randomUUID(), attempt: 1, signal: new AbortController().signal }` (a signal that never aborts, open question 6); failure handling unchanged (`mail.provider-failed`, the redacted `[MAIL] Failed to send email` line).
- `src/shared/lib/mail/deliver-queued.ts`: `QueuedMailOptions = { organizationId?: string | null; jobId?: string; attempt?: number; signal?: AbortSignal }` (missing `jobId` -> a random UUID, missing `attempt` -> 1); `QueuedMailOutcome = { ok: true } | { ok: false; code: MailErrorCode; status?: string; reason?: string }`; a `MailTransportError` with `permanent: true` returns `{ ok: false, code: "mail.provider-failed", status, reason: <redacted message> }` (the existing non-retryable path of `runSendMail`, open question 3); any other error is re-thrown as `Error("mail provider failed (<status>): <redacted>")` as today.
- `src/shared/lib/mail/tap.ts` and `src/shared/lib/mail/testing.ts`: `export function useMailTransport(transport: MailTransport): { restore(): void }` (dispatch override used by both paths after the tap check; throws `"useMailTransport is already active"` when nested; `captureMail()` still wins). Moved here from T4 because 12 existing test files mock `resend` and need a replacement (open question 5).
- `src/shared/lib/mail/index.ts`: exports `defineMailTransport`, `MailTransportError`, types `MailTransport`, `MailTransportMessage`, `MailTransportContext`.
- `src/shared/lib/modules/extension-points.json`: `mail.transport`, `stable`, "Add a mail transport in src/features/<x>/mail-transport.ts with defineMailTransport; select it with MAIL_PROVIDER=<id>"; `scripts/lib/architecture/extension-points.ts` `declaredMail` also finds a `defineMailTransport` export in `src/shared/lib/mail/index.ts` for that key; regenerated `EXTENSION_POINTS.md`, `src/extension-points.generated.ts`.
- `gato/modules/core.json`: `resend` removed from `dependencies` (the root `package.json` keeps it until T6b's manifest declares it, open question 14). `.env.example`: the `RESEND_API_KEY=` line removed. `e2e/env.ts`: the `RESEND_API_KEY` line and its `WHY` comment removed.
- `src/__tests__/architecture/core-has-no-mail-vendor-sdk.test.ts` (new): no file under `src/` outside `src/features/mail-*/` imports `resend`, `@aws-sdk/client-sesv2` or `@aws-sdk/client-ses`.
- Existing tests the test-writer migrates (red first, then locked): the 12 files with `vi.mock("resend", ...)` (`git grep -l 'vi.mock("resend"' src`) move to `useMailTransport` with a recording transport or to the nodemailer mock; `src/__tests__/env-example.test.ts`, `src/__tests__/architecture/selfhost-stack.test.ts` (`RESEND_API_KEY` no longer a core name), `src/__tests__/architecture/extension-points-mail.test.ts`, `src/__tests__/architecture/mail-public-surface.test.ts`.

Fixture: `recording = defineMailTransport({ id: "rec", send: vi.fn(async () => ({ id: "rec-1" })) })`; `env` mocked with `EMAIL_FROM: "Acme <noreply@example.com>"`; registry mocked with `moduleMailTransports = [{ module: "acme-mail", value: recording }]` and `mailTransportDescriptors = [{ id: "rec", module: "acme-mail", enabled: true }]`.

### Behaviors

1. `defineMailTransport({ id: "ses", send })` -> returns the same object (`toBe`); `"resend"` -> accepted; `"SES"` -> throws `MailOptionsError` `'mail transport id "SES": must match ^[a-z][a-z0-9-]{1,31}$'`; `"s"` and a 33-character id -> the same message with that id; `"smtp"` -> `'mail transport id "smtp" is reserved for a built-in transport'`; `"console"` -> the same with `"console"`.
2. `new MailTransportError("rejected", { permanent: true, status: "550" })` -> `name` `"MailTransportError"`, `permanent` `true`, `status` `"550"`, `instanceof Error` `true`.
3. `sendEmail` with a raw message to `"anna@example.com"`, subject `"Hi"`, `MAIL_PROVIDER=rec`, recording transport -> `{ ok: true, queued: false, id: "rec-1" }`; `send` called once with message `{ from: { address: "noreply@example.com", name: "Acme" }, to: "anna@example.com", subject: "Hi", html: <rendered>, text: <rendered>, headers: { "Auto-Submitted": "auto-generated" }, attachments: [] }` and a context with `delivery: "direct"`, `attempt: 1`, `templateId: null`, `sensitive: false`, `idempotencyKey` matching `/^[0-9a-f-]{36}$/`, `signal.aborted` `false`.
4. Two direct sends -> two different `idempotencyKey` values.
5. A template with `sensitive: true` -> context `sensitive: true`; the transport is called (sensitive mail is never queued, but it is sent).
6. `captureMail()` active and `MAIL_PROVIDER=rec` -> recording `send` not called; `capture.sent` has one entry with `delivery: "direct"`.
7. `MAIL_PROVIDER=console` -> recording `send` not called; the `[MAIL] mail provider is console, email not sent` line logged.
8. Recording transport throws `new MailTransportError("550 <anna@example.com> rejected", { permanent: true, status: "550" })` on the direct path -> `{ ok: false, code: "mail.provider-failed" }`; logger error `"[MAIL] Failed to send email"` with `toMasked: "an**@example.com"` and `err: "550 <an**@example.com> rejected"`; the raw address appears in no log field.
9. Queued path, permanent: `deliverQueuedMail({ to: "anna@example.com", subject: "Hi", html: "<p>x</p>", text: "x" }, { organizationId: "org-1", jobId: "job-7", attempt: 2 })`, transport throws the error of behavior 8 -> resolves `{ ok: false, code: "mail.provider-failed", status: "550", reason: "550 <an**@example.com> rejected" }`; `send` received `idempotencyKey: "job-7"`, `attempt: 2`, `delivery: "queued"`.
10. Queued path, transient: transport throws `new Error("socket hang up")` -> rejects with `Error("mail provider failed: socket hang up")`; throws `new MailTransportError("try later", { permanent: false, status: "421" })` -> rejects with `"mail provider failed (421): try later"`.
11. Queued path without `jobId` -> `idempotencyKey` matches `/^[0-9a-f-]{36}$/`, `attempt` `1`.
12. A descriptor for `rec` with `enabled: false` (module disabled) and `moduleMailTransports` empty -> the env check fails at startup (T1 behavior 4); `transportFor({ provider: "transport", id: "rec" }, new Map())` -> throws `Error('mail transport "rec" is not loaded')`.
13. `classifySmtpError`, first match wins: `{ responseCode: 450, code: "EENVELOPE" }` -> `permanent: false`; `{ responseCode: 454, code: "EAUTH" }` -> `false`; `{ responseCode: 400 }` and `{ responseCode: 499 }` -> `false`; `{ responseCode: 500 }`, `{ responseCode: 550, code: "EENVELOPE" }`, `{ responseCode: 599 }` -> `true`; `{ code: "EAUTH" }` and `{ code: "EENVELOPE" }` without `responseCode` -> `true`; `{ code: "ECONNECTION" }`, `{ responseCode: 600, code: "ECONNECTION" }`, `new Error("boom")`, `"text"` -> `false`.
14. `classifySmtpError` status: `{ code: "EENVELOPE", responseCode: 550 }` -> `status: "EENVELOPE 550"`; `{ code: "EAUTH" }` -> `"EAUTH"`; `new Error("boom")` -> `undefined`. Queued SMTP failure `{ code: "EENVELOPE", responseCode: 550, message: "rejected" }` -> `{ ok: false, code: "mail.provider-failed", status: "EENVELOPE 550", reason: "rejected" }`; `{ code: "ECONNECTION", message: "refused" }` -> rejects `"mail provider failed (ECONNECTION): refused"` (today's text).
15. SMTP transport mapping: `smtpTransport("smtp://localhost:1025").send(message, context)` with nodemailer's `sendMail` mocked to `{ messageId: "<m1@x>" }` -> `{ id: "<m1@x>" }`; `sendMail` received `from: { name: "Acme", address: "noreply@example.com" }`, `to: "anna@example.com"`, `headers: { "Auto-Submitted": "auto-generated" }`, attachments as `{ filename, contentType, content: Buffer }`.
16. A value of an env variable named `ACME_MAIL_API_KEY` (`"key_live_123"`) inside a transport error message -> the logged `err` field does not contain `"key_live_123"` (spec D4, logger redaction).
17. `src/__tests__/architecture/core-has-no-mail-vendor-sdk.test.ts` on the real tree -> passes; a fixture `src/shared/lib/mail/x.ts` with `import { Resend } from "resend";` -> one violation naming that file.
18. `EXTENSION_POINTS.md` -> contains the row ``| `mail.transport` | app | stable | Add a mail transport in src/features/<x>/mail-transport.ts with defineMailTransport; select it with MAIL_PROVIDER=<id> |``; the extension point check reports `mail.transport: no defineMailTransport export (expected in src/shared/lib/mail/index.ts)` when the export is missing.
19. `useMailTransport(recording)` twice without `restore()` -> the second throws `"useMailTransport is already active"`; after `restore()`, `MAIL_PROVIDER=smtp` sends go to the nodemailer mock again.
20. The translated failure: `mail.errors.provider-failed` in `pl` -> `"Nie udało się wysłać wiadomości"`, in `en` -> `"The email could not be sent"`.

### Mutations to kill

- The 4xx check placed after the `EENVELOPE`/`EAUTH` check -> behavior 13 (`450 EENVELOPE`, `454 EAUTH` must be transient).
- Range bounds off by one (`> 400`, `< 599`) -> behavior 13 boundaries.
- Unknown errors defaulted to permanent -> behavior 13 (`new Error("boom")`).
- A permanent failure re-thrown on the queued path (retried) -> behavior 9.
- A transient failure returned as `{ ok: false }` (not retried) -> behavior 10.
- `idempotencyKey` taken from a random UUID on the queued path when `jobId` is given -> behavior 9.
- The tap check moved after the transport call -> behavior 6.
- `redactAddress` dropped from the failure line or the outcome `reason` -> behaviors 8, 9.
- The reserved id check removed -> behavior 1.

Gates: `npm run verify`; `npm run test:integration` (`src/features/jobs/__tests__/send-mail.integration.test.ts`, own containers); `npm run test:e2e` (sign-up and invitation mail through Mailpit over the new SMTP transport); `npm run gato -- generate && git diff --exit-code`; the `gato-code-review` skill; the `gato-security-review` skill (redaction, error paths).

Done when: behaviors green, all gates pass, `git grep -n "resend" src -- ':!**/__tests__/**' ':!src/features/mail-*'` is empty, and a local Mailpit run (`npm run dev:local`, password reset) delivers mail.

## T2b. `jobs`: job id, attempt and signal reach the transport

**Branch:** `feat/mail-t2b-jobs-context` · Depends on: T2 · Status: todo · Model: sonnet · Estimate: S (2 to 3 h)

Versions: none (integration branch); the `jobs` minor and its `requiresCore` move to the new core in T7.

Why: `runSendMail` forwards only `organizationId`, so the stable `idempotencyKey` (the job id), the attempt number and the abort signal never reach a transport (spec [Current state][current], row on `send-mail-job.ts`; [D15][d15] fourth bullet). A permanent failure must also show its status in the job failure message.

Seams:

- `src/features/jobs/services/send-mail-job.ts`: `runSendMail(payload: SendMailPayload, ctx?: Pick<JobContext<"organization" | "system">, "organizationId" | "jobId" | "attempt" | "signal">): Promise<void>`; calls `deliverQueuedMail(payload, { organizationId, jobId, attempt, signal })`; a refusal throws `JobFailure` with message `queued mail refused: <code>` + (` (<status>)` when set) + (`: <reason>` when set), `retryable: false`.
- Tests: `src/features/jobs/services/__tests__/send-mail-job.test.ts`, `src/features/jobs/__tests__/send-mail.integration.test.ts`.

### Behaviors

1. `runSendMail(payload, { organizationId: "org-1", jobId: "job-7", attempt: 1, signal })` with a recording transport (`useMailTransport`) -> context `idempotencyKey: "job-7"`, `attempt: 1`, and `context.signal` is the same object as `signal`.
2. A retry of the same job (`attempt: 2`) -> `idempotencyKey: "job-7"`, `attempt: 2`.
3. Transport throws `new MailTransportError("rejected", { permanent: true, status: "550" })` -> `runSendMail` rejects with `JobFailure`, `retryable: false`, message `"queued mail refused: mail.provider-failed (550): rejected"`.
4. Transport throws `new Error("socket hang up")` -> rejects with a plain `Error` (not `JobFailure`) `"mail provider failed: socket hang up"`, so BullMQ retries.
5. An aborted signal (`controller.abort()` before the call) -> the transport receives `signal.aborted === true`.
6. Integration (Redis, own container): a `jobs.send-mail` job whose transport fails permanently ends in the failed set after 1 attempt; a transient failure makes 2 attempts when the job is configured with `attempts: 2` in the test.

### Mutations to kill

- `jobId` not forwarded -> behaviors 1, 2.
- `signal` not forwarded -> behaviors 1, 5.
- `retryable: true` for a refusal -> behaviors 3, 6.
- Status or reason dropped from the message -> behavior 3.

Gates: `npm run verify`; `npm run test:integration`; the `gato-code-review` skill.

Done when: behaviors green and `/admin/jobs` (local, `npm run dev:local` with jobs) shows the failure message of behavior 3 for a mail sent to an address the local Mailpit is configured to reject, or the integration test proves it.

## T4. Test helpers, raw MIME helper, dev console transport

**Branch:** `feat/mail-t4-helpers-devtools` · Depends on: T2 · Status: todo · Model: sonnet · Estimate: M (3 to 4 h)

Versions: none (integration branch).

Why: a transport author needs a valid message to test field mapping without the whole pipeline (spec [D9][d9]); an HTTP API transport that takes raw MIME (SES) needs the same MIME builder as SMTP without importing nodemailer, which the `gato-new-module` skill forbids (open question 4); and the dev console should name the transport a mail went to (spec [D10][d10]).

Seams:

- `src/shared/lib/mail/testing.ts`: `export function mailTransportMessage(overrides?: { message?: Partial<MailTransportMessage>; context?: Partial<MailTransportContext> }): { message: MailTransportMessage; context: MailTransportContext }`.
- `src/shared/lib/mail/raw-message.ts` (new): `export async function buildRawMailMessage(message: MailTransportMessage): Promise<Uint8Array>` (wraps `new MailComposer(...).compile().build()` from `nodemailer/lib/mail-composer`); exported from `src/shared/lib/mail/index.ts`.
- `src/shared/lib/mail/observe.ts`: `observeMail(entry: CapturedMail, transport?: string | null): void`; `send-email.ts` passes the transport id on the direct path after a send or a transport failure, `null` otherwise.
- `src/shared/lib/devtools/kinds.ts`: `MailEntryData.transport: string | null`.
- `src/features/devtools/contracts/views/mail.ts`: `isMailData` accepts `transport` as a nullable string and treats a missing field as `null`.
- `src/features/devtools/components/mail-tab.tsx`: the summary line appends ` · <transport>` when not null.
- `src/features/devtools/services/snapshot.ts`: `SnapshotInput.mailTransports: readonly MailTransportDescriptor[]`; `mailProvider(env, mailTransports)` passes them to `resolveMailConfig`; `readSnapshot` reads `mailTransportDescriptors` from the registry.

### Behaviors

1. `mailTransportMessage()` -> message `{ from: { address: "noreply@example.com", name: "Gato Project" }, to: "jan@example.com", subject: "Test message", html: "<p>Test message</p>", text: "Test message", headers: { "Auto-Submitted": "auto-generated" }, attachments: [] }` and context `{ templateId: "test.message", sensitive: false, delivery: "direct", idempotencyKey: "test-idempotency-key", attempt: 1 }` with a non-aborted `signal`.
2. `mailTransportMessage({ context: { attempt: 3 }, message: { to: "anna@example.com" } })` -> `attempt: 3`, `to: "anna@example.com"`, the rest as behavior 1.
3. `buildRawMailMessage(mailTransportMessage().message)` decoded as UTF-8 -> contains `"Auto-Submitted: auto-generated"`, `"Subject: Test message"`, `"To: jan@example.com"`, `"From: Gato Project <noreply@example.com>"`; with one attachment `{ filename: "a.txt", contentType: "text/plain", content: new TextEncoder().encode("hello") }` -> contains `"Content-Disposition: attachment; filename=a.txt"` and `"aGVsbG8="`.
4. Direct send through a recording transport with id `rec` -> the dev console entry has `transport: "rec"`; a failed direct send -> `transport: "rec"` and `error: "mail.provider-failed"`; console delivery, captured mail and queued mail -> `transport: null`.
5. Mail tab row `{ to: "an**@example.com", templateId: "users.welcome", delivery: "direct", transport: "ses", ... }` -> summary text `"an**@example.com · users.welcome · direct · ses"`; with `transport: null` -> `"an**@example.com · users.welcome · direct"`.
6. `buildMailRows` with an entry lacking `transport` -> one row with `transport: null`; with `transport: 5` -> no row.
7. Snapshot: `MAIL_PROVIDER=ses` and descriptors `[{ id: "ses", module: "mail-ses", enabled: true }]` -> `providers.mail` `"ses"`; `MAIL_PROVIDER=sess` -> `"misconfigured"`; `SMTP_URL` set -> `"smtp"`; nothing -> `"console"`; `RESEND_API_KEY=re_1` with the enabled `mail-resend` descriptor (`detectFrom: "RESEND_API_KEY"`) -> `"resend"`; the snapshot never contains the value `re_1`.

### Mutations to kill

- `transport` set on captured or console entries -> behavior 4.
- The separator appended when `transport` is null -> behavior 5.
- Descriptors not passed to `resolveMailConfig` in the snapshot -> behavior 7 (`"misconfigured"` instead of `"ses"`).
- Headers not passed to the composer -> behavior 3.

Gates: `npm run verify`; the `gato-ui-screenshots` skill (dev console Mail tab with a transport id, light and dark, desktop); the `gato-code-review` skill.

Done when: behaviors green and the screenshots are on the PR.

## T6. Module `mail-ses`

**Branch:** `feat/mail-t6-ses` · Depends on: T2, T3, T4 · Status: todo · Model: opus · Estimate: L (6 to 8 h)

Versions: none (integration branch); `mail-ses` starts at 0.1.0 (set in this task, it is a new manifest) with `requiresCore` filled in T7.

Why: projects on AWS that cannot hand out SMTP secrets (IAM-only policies, workload identity on EKS or ECS) need SES over the API; it is also the first real consumer of the transport contract and the reference example for the docs. Spec: [D11][d11], [D12][d12] option (a2), [D13][d13], [D14][d14]; assumptions to confirm in [Current state][current] (last three rows: 40 MB limit, tag charset and length, exception names).

Seams:

- `gato/modules/mail-ses.json` (new): `name: "mail-ses"`, `version: "0.1.0"`, `description: "Send mail through Amazon SES over the AWS API (MAIL_PROVIDER=ses)"`, `requires: []`, `files: ["src/features/mail-ses/**"]`, `dependencies: { "@aws-sdk/client-sesv2": "^3.1192.0" }`, `env: [{ name: "SES_REGION", example: "", required: false }, { name: "SES_CONFIGURATION_SET", example: "", required: false }]`, `schemaRelations: []`, `compose: null`, `workspaces: []`.
- `src/features/mail-ses/module.ts`: `defineModule({ key: "mail-ses", nav: [], routePrefixes: [] })`.
- `src/features/mail-ses/env.ts`: `envSchema` with `SES_REGION`, `SES_CONFIGURATION_SET`, `AWS_REGION` as optional strings, plus a raw rule (the `rawMailRules` pattern: `z.unknown().superRefine(...).overwrite(() => ({}))`) for the conditions below; it never declares `MAIL_PROVIDER` or `MAIL_MAX_MESSAGE_BYTES` as fields, because a second field with another output type breaks the intersection with the core schema. `export function readMailSesEnv(source?: Record<string, string | undefined>): { region: string; configurationSet: string | undefined }`.
- `src/features/mail-ses/services/ses-transport.ts`: `export const SES_MAX_RAW_MESSAGE_BYTES = 40_000_000` (confirm against the AWS quotas page; if AWS means 2^20 bytes per MB, use `41_943_040` and adjust behavior 7); `export function sesTagValue(templateId: string): string`; `export function classifySesError(error: unknown): MailTransportError`; `export function createSesTransport(deps: { client: () => Promise<{ send(command: SendEmailCommand, options: { abortSignal: AbortSignal }): Promise<{ MessageId?: string }> }>; settings: () => { configurationSet: string | undefined }; maxRawBytes?: number }): MailTransport`.
- `src/features/mail-ses/mail-transport.ts`: `export const mailTransport = defineMailTransport(createSesTransport({ client: <lazy SESv2Client created once per process with the region from readMailSesEnv, through a dynamic import of @aws-sdk/client-sesv2>, settings: <readMailSesEnv> }))`, id `ses`.
- `src/features/mail-ses/extension-points.json`: `{}` if the module has no rows (check `src/features/storage/extension-points.json` for the shape).
- `.gato/state.json` via `npm run gato -- state sync`; regenerated registries and `.env.example` region; `package.json` and `package-lock.json` (`@aws-sdk/client-sesv2`); `.github/workflows/gatojs.yml` "all" combos gain `mail-ses`, plus `src/__tests__/gatojs-workflow-matrix.test.ts`.
- Tests: `src/features/mail-ses/__tests__/ses-transport.test.ts`, `env.test.ts`, `mail-transport.test.ts` (fake client only; no network, no AWS credentials).

Fixture: `({ message, context } = mailTransportMessage({ message: { from: { address: "noreply@example.com", name: "Acme" } }, context: { templateId: "users.welcome", signal } }))`; `client.send` resolves `{ MessageId: "0100-abc" }`.

### Behaviors

1. `send(message, context)`, configuration set `"app"` -> `{ id: "0100-abc" }`; `client.send` called once; its command's `input` equals `{ FromEmailAddress: "noreply@example.com", Destination: { ToAddresses: ["jan@example.com"] }, Content: { Raw: { Data: <Uint8Array> } }, ConfigurationSetName: "app", EmailTags: [{ Name: "template", Value: "users_welcome" }] }`; the second argument is `{ abortSignal: signal }` with the same signal object.
2. The raw `Data` decoded -> contains `"Auto-Submitted: auto-generated"` and `"From: Acme <noreply@example.com>"`.
3. No configuration set -> no `ConfigurationSetName` key; `templateId: null` (raw mail) -> no `EmailTags` key.
4. `sesTagValue("users.welcome")` -> `"users_welcome"`; `"billing.invoice-sent"` -> `"billing_invoice-sent"`; the 300-character id `"billing." + "a".repeat(292)` -> `"billing_" + "a".repeat(239) + "_fa963889"` (length 256); `"billing." + "a".repeat(291) + "b"` -> ends with `"_10af08aa"` (the hashes are SHA-256 prefixes of the full ids, computed once with `printf '%s' <id> | shasum -a 256` and typed as literals).
5. `classifySesError`: errors with `name` `"TooManyRequestsException"`, `"LimitExceededException"`, `"InternalFailure"`, `"AbortError"`, and `new Error("x")` -> `permanent: false`; `"MessageRejected"`, `"MailFromDomainNotVerifiedException"`, `"AccountSuspendedException"`, `"SendingPausedException"`, `"BadRequestException"`, `"NotFoundException"` -> `permanent: true`, `status` equal to the name. The test-writer checks every name against the exception classes exported by the installed `@aws-sdk/client-sesv2` and lists any mismatch in the PR.
6. `client.send` rejects with an error named `MessageRejected`, message `"Email address is not verified. jan@example.com"` -> `send` rejects with `MailTransportError`, `permanent: true`, `status: "MessageRejected"`; through `deliverQueuedMail` the outcome `reason` is `"Email address is not verified. ja*@example.com"`.
7. `createSesTransport({ ..., maxRawBytes: 100 })` with a message whose raw MIME is over 100 bytes -> rejects with `MailTransportError` `permanent: true`, `status: "MessageTooLarge"`, and `client.send` is not called; `SES_MAX_RAW_MESSAGE_BYTES` -> `40000000`.
8. An aborted signal -> `client.send` still receives it (the fake rejects with an `AbortError`) and `send` rejects with `permanent: false`.
9. Two sends -> the client factory runs once (one `SESv2Client` per process).
10. Env, `MAIL_PROVIDER=ses`: no `SES_REGION` and no `AWS_REGION` -> `[{ name: "SES_REGION", message: 'SES_REGION or AWS_REGION is required when MAIL_PROVIDER is "ses"' }]`; `AWS_REGION=us-east-1` only -> ok, `readMailSesEnv` region `"us-east-1"`; both, `SES_REGION=eu-west-1` -> `"eu-west-1"`.
11. Env, `MAIL_PROVIDER=ses`, `AWS_ACCESS_KEY_ID` set without `AWS_SECRET_ACCESS_KEY` -> `[{ name: "AWS_ACCESS_KEY_ID", message: "AWS credentials is half-configured: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY must all be set or all be omitted (missing: AWS_SECRET_ACCESS_KEY)" }]`; neither set -> ok (default credential chain); `MAIL_PROVIDER=smtp` with the half pair -> no issue from this module.
12. Env, `MAIL_PROVIDER=ses`, `MAIL_MAX_MESSAGE_BYTES=28000001` -> `[{ name: "MAIL_MAX_MESSAGE_BYTES", message: 'MAIL_MAX_MESSAGE_BYTES must be at most 28000000 when MAIL_PROVIDER is "ses": Amazon SES counts the encoded message' }]`; `28000000` -> ok; unset -> ok; `MAIL_PROVIDER=smtp`, `41943040` -> ok.
13. `checkEnv` with the generated descriptors and `MAIL_PROVIDER=ses`, module enabled -> ok; `modules: { "mail-ses": { enabled: false } }` -> T1 behavior 4's message.
14. Worker bundle (`src/features/jobs/worker/esbuild-options.ts` build) -> succeeds; `@aws-sdk/client-sesv2` is loaded only inside `send` (the registry import of `mail-transport.ts` does not import it at top level: a test asserts the file has no static import of the SDK).
15. The value of `AWS_SECRET_ACCESS_KEY` (`"wJalr-secret"`) never appears in a logged failure line.

### Mutations to kill

- `abortSignal` not passed -> behaviors 1, 8.
- The size check removed or placed after `client.send` -> behavior 7.
- `ConfigurationSetName` or `EmailTags` always present -> behavior 3.
- The tag hash or length cut changed -> behavior 4.
- An unknown error name classified permanent -> behavior 5 (`"InternalFailure"`).
- `AWS_REGION` preferred over `SES_REGION` -> behavior 10.
- The byte cap applied when another provider is selected -> behavior 12.
- The client created per send -> behavior 9.

Gates: `npm run verify`; `npm run gato -- generate && git diff --exit-code`; the worker build; the `gato-code-review` skill; the `gato-security-review` skill (credentials, IAM chain, logs).

Done when: behaviors green, the three spec assumptions are confirmed or corrected in the PR body (with links to the AWS pages), and `npm run gato -- doctor --files` passes.

## T6b. Module `mail-resend`

**Branch:** `feat/mail-t6b-resend` · Depends on: T2, T3, T4 · Status: todo · Model: sonnet · Estimate: M (4 to 5 h)

Versions: none (integration branch); `mail-resend` starts at 0.1.0 with `requiresCore` filled in T7.

Why: the owner moved Resend out of core in this release (spec open question 4 = (b), [D7][d7]); this module gives Resend users the same behavior back behind the transport contract, with the D6 classification and Resend's idempotency key, which core never sent before.

Seams:

- `gato/modules/mail-resend.json` (new): `name: "mail-resend"`, `version: "0.1.0"`, `description: "Send mail through Resend (MAIL_PROVIDER=resend, or RESEND_API_KEY alone)"`, `files: ["src/features/mail-resend/**"]`, `dependencies: { "resend": "^6.44.0" }`, `env: [{ name: "RESEND_API_KEY", example: "", required: false }]`, the other fields empty as in `gato/modules/legal.json`.
- `src/features/mail-resend/module.ts`: `defineModule({ key: "mail-resend", nav: [], routePrefixes: [] })`.
- `src/features/mail-resend/env.ts`: `envSchema` with `RESEND_API_KEY` optional, plus `requiredForProvider("MAIL_PROVIDER", "resend", ["RESEND_API_KEY"])` from `@gatojs/env` as a raw rule; `export function readMailResendEnv(source?: Record<string, string | undefined>): { apiKey: string }`.
- `src/features/mail-resend/services/resend-transport.ts`: `export function classifyResendError(error: { statusCode: number | null; name?: string; message: string } | unknown): MailTransportError`; `export function createResendTransport(deps: { client: () => Promise<{ emails: { send(payload: object, options?: { idempotencyKey?: string }): Promise<{ data: { id: string } | null; error: { statusCode: number | null; name: string; message: string } | null }> } }> }): MailTransport`.
- `src/features/mail-resend/mail-transport.ts`: `export const mailTransport = defineMailTransport({ ...createResendTransport({ client: <lazy Resend created once, dynamic import of resend> }), detectFrom: "RESEND_API_KEY" })`, id `resend`.
- `.gato/state.json`, regenerated registries, `.env.example` region (the `RESEND_API_KEY=` line comes back inside `# gato:modules:start/end`), workflow combos and matrix test, as in T6.
- Tests: `src/features/mail-resend/__tests__/*.test.ts`; the Resend cases the T2 test-writer listed as moved.

### Behaviors

1. `send(message, context)` with `idempotencyKey: "job-7"` and a fake client returning `{ data: { id: "re-1" }, error: null }` -> `{ id: "re-1" }`; `emails.send` received payload `{ from: "Acme <noreply@example.com>", to: ["jan@example.com"], subject: "Test message", html: "<p>Test message</p>", text: "Test message", headers: { "Auto-Submitted": "auto-generated" } }` (no `attachments` key when there are none) and options `{ idempotencyKey: "job-7" }`.
2. One attachment -> payload `attachments: [{ filename: "a.txt", content: <Buffer "hello">, contentType: "text/plain" }]`; `replyTo: "help@example.com"` -> payload `replyTo: "help@example.com"`.
3. `classifyResendError({ statusCode: 422, name: "validation_error", message: "bad" })` -> `permanent: true`, `status: "422 validation_error"`; `400`, `401`, `403`, `499` -> `true`; `408`, `429`, `500`, `503` -> `false`; `statusCode: null` -> `false`; `new TypeError("fetch failed")` -> `false`.
4. The client returns `{ data: null, error: { statusCode: 403, name: "invalid_from_address", message: "jan@example.com is not allowed" } }` -> `send` rejects with `MailTransportError` `permanent: true`; through `deliverQueuedMail` -> `{ ok: false, code: "mail.provider-failed", status: "403 invalid_from_address", reason: "ja*@example.com is not allowed" }`.
5. Env: `MAIL_PROVIDER=resend` without `RESEND_API_KEY` -> `[{ name: "RESEND_API_KEY", message: 'RESEND_API_KEY is required when MAIL_PROVIDER is "resend"' }]`; module disabled, `MAIL_PROVIDER=resend` -> `'mail transport "resend" comes from module "mail-resend", which is disabled'`.
6. Detection: generated descriptors, only `RESEND_API_KEY=re_1` set -> `resolveMailConfig` -> `{ provider: "transport", id: "resend" }` and a direct `sendEmail` reaches the fake client; `SMTP_URL` also set -> SMTP (unchanged order).
7. Repository without the module (fixture: descriptors `[]`), `RESEND_API_KEY=re_1` only -> T1 behavior 9's message.
8. Two sends -> the Resend client is created once with the key from `readMailResendEnv`.
9. `mail-transport.ts` has no static import of `resend` (loaded inside `send`).

### Mutations to kill

- `idempotencyKey` not passed -> behavior 1.
- 408 or 429 treated as permanent, or 4xx as transient -> behavior 3.
- `detectFrom` missing -> behavior 6.
- `attachments: []` sent when empty -> behavior 1.

Gates: `npm run verify`; `npm run gato -- generate && git diff --exit-code`; the worker build; the `gato-code-review` skill.

Done when: behaviors green and every Resend case removed in T1 and T2 has a counterpart here (the PR body maps old test names to new ones).

## T5. Skills, `AGENTS.md`, ADR 102

**Branch:** `docs/mail-t5-docs` · Depends on: T6, T6b · Status: todo · Model: sonnet · Estimate: S (2 h)

Versions: none (integration branch).

Why: agents and newcomers find features through the Task Router and the `gato-extend` skill; without a row nobody will know a transport is a module file, and the decision needs an ADR. Spec: [Docs to update][docs] (last bullet), [D15][d15] (ADR text).

Seams:

- `docs/adrs/102-mail-transports-are-module-files-selected-by-mail-provider.md` (new): "Mail transports are module files selected by `MAIL_PROVIDER`; vendor adapters ship as modules", including Resend as `mail-resend`, links to ADR-18, ADR-64, ADR-93, ADR-96; row in `docs/adrs/README.md`.
- `AGENTS.md` Task Router "Mail" row: adds `mail-transport.ts` (`defineMailTransport`, `MAIL_PROVIDER=<id>`) and the modules `mail-resend`, `mail-ses`.
- `.agents/skills/gato-extend/SKILL.md`: row "send mail through another provider" -> mail transport, `mailTransport = defineMailTransport({ id, send, detectFrom? })` in `src/features/<x>/mail-transport.ts`; worker-safe; variables in the module `env.ts`; throw `new MailTransportError("rejected", { permanent: true })` for failures a retry cannot fix; test with `mailTransportMessage()` and `useMailTransport()`.
- `.agents/skills/gato-new-module/SKILL.md`: the file list gains `mail-transport.ts`; the "Send an email" section keeps "never import nodemailer" and points transport authors to `buildRawMailMessage`.

### Behaviors

1. `npm run gato -- doctor --agents` -> passes (`AGENTS.md` size budget).
2. `src/__tests__/architecture/cited-paths-exist.test.ts` and `mail-api-docs.test.ts` -> pass.
3. `docs/adrs/README.md` -> has a row `| [102](102-mail-transports-are-module-files-selected-by-mail-provider.md) | Mail transports are module files selected by MAIL_PROVIDER; vendor adapters ship as modules | Accepted |`.

### Mutations to kill

None (documentation only).

Gates: `npm run verify`; the `gato-code-review` skill.

Done when: the rows exist and a fresh agent asked "add Postmark as a mail provider" lands on the `gato-extend` row (check by reading, not by running an agent).

## T7. Versions, release note, branch review

**Branch:** `chore/mail-t7-release` · Depends on: T1 to T6b, T7b, T7c · Status: todo · Model: sonnet · Estimate: M (3 to 4 h)

Versions: the one bump (see Versions).

Why: the integration branch carries a breaking change for Resend users and a behavior change for every SMTP user on the queued path (permanent failures no longer retried, spec open question 1); both must be in the release note, and the versions must move together so `gato update` and `create-gato-app` agree.

Seams:

- `gato/modules/core.json`, `gato/modules/jobs.json` (`requiresCore` the new core), `gato/modules/mail-ses.json` and `gato/modules/mail-resend.json` (`requiresCore` the new core); `packages/env/package.json`; `packages/gato-cli/package.json`; `packages/create-gato-app/package.json` (depends on the new `gato-cli`); `gato/gato.json` `gatoFormat` to the next free value and `packages/gato-cli/src/source/format.ts` adds it to `SUPPORTED_GATO_FORMATS` and `SUPPORTED_BASE_FORMATS` (the test that uses format 21 as the unsupported example moves to the next number); `npm run gato -- state sync`; rebuilt `.gato/bin/gato.mjs`.
- Release note (the final PR body, merged with a `feat(mail)!:` subject): (1) Resend users run `npm run gato -- add mail-resend`, otherwise startup fails with the message of T1 behavior 5 or 9, and `gato update` prints the hint of T7b; (2) the mail job no longer retries permanent failures (SMTP 5xx, `EAUTH` or `EENVELOPE` without a response code, Resend 4xx except 408 and 429): they show in `/admin/jobs` after one attempt; (3) new: mail transports (`mail-transport.ts`), the `mail-ses` module, the wizard's SES choice; (4) `@gatojs/env`: `MAIL_PROVIDERS` is now `["smtp", "console"]` and `MailConfig` has a `transport` variant.
- Fixture tests in `packages/gato-cli/src/commands/__tests__/` (`update-format-<new>.test.ts`, modelled on `update-format-20.test.ts`).

### Behaviors

1. `gato update` from 0.118.0 on a fixture with `RESEND_API_KEY=re_1` in `.env` -> prints the T7b hint line and the update succeeds; after `gato add mail-resend` in that fixture, `npm run verify` is green.
2. The same fixture without Resend -> no hint; `npm run verify` green.
3. The previous `gato-cli` on the new `gatoFormat` -> exits with the existing "update gato-cli" message.
4. `npm run test:e2e` on the integration branch -> green (mail through Mailpit, SMTP transport).

### Mutations to kill

- The new format missing from `SUPPORTED_GATO_FORMATS` -> behavior 3.

Gates: `npm run verify`; `npm run test:integration`; `npm run test:e2e`; the whole-branch `gato-code-review` and `gato-security-review` skills; the PR from `feat/mail-transports` to `main` (a human merges).

Done when: the PR to `main` is green and its body holds the release note above.

## T8. gatojs-docs pages

**Branch:** `docs/mail-transports` in the gatojs-docs repository · Depends on: T7 merged to `main` · Status: todo · Model: sonnet · Estimate: M (3 to 4 h)

Versions: none (separate repository).

Why: the public docs still say SES works only over SMTP and list Resend as built in (spec [Current state][current], docs row). Spec: [Docs to update][docs], every gatojs-docs bullet.

Seams:

- `guides/email.mdx`: "Choosing the transport" lists `smtp`, `console`, `resend` (module), `ses` (module) and custom transports; new section "Write a mail transport" (module file, id rules, `env.ts`, `MailTransportError`, tests with `mailTransportMessage` and `useMailTransport`, the `mail-ses` tests as the example); keep the sentence that Mailgun and SES also work over SMTP.
- New `modules/mail-ses.mdx` (install, IAM policy `ses:SendEmail` and `ses:SendRawEmail` on the identity, region, configuration set and the click-tracking warning for secret links, sandbox mode, credentials on ECS, EKS and outside AWS) and `modules/mail-resend.mdx` (install, migration from core Resend); `modules/overview.mdx`.
- `configuration/environment-variables.mdx`: `MAIL_PROVIDER` is "a built-in id or a transport id", the unknown-id error, `RESEND_API_KEY` belongs to `mail-resend`, `SES_REGION`, `SES_CONFIGURATION_SET`, the `MAIL_MAX_MESSAGE_BYTES` cap with SES.
- `concepts/module-registry.mdx`, `concepts/extension-points.mdx`: the `mail-transport.ts` file kind; deployment pages (`deployment/docker.mdx`, `kubernetes.mdx`, `self-hosting.mdx`): one line each on IAM roles for SES; release notes for the core minor and the two modules with the Resend migration line.

### Behaviors

1. The docs build passes; every link added resolves.
2. Every error message quoted in the docs equals the literal in T1 behaviors 2 to 9 or T6 behaviors 10 to 12.

### Mutations to kill

None (documentation only).

Gates: the gatojs-docs build and link check; a human review.

Done when: the gatojs-docs PR is merged; the gatojs-website needs no change unless it lists mail providers (check its features page).

## Versions (the one bump, in T7)

| Item                            | Change                                                                     | Why                                                                                                |
| ------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `gato/modules/core.json`        | minor, next free (0.73.0 -> 0.74.0; 0.73.1 from #477 does not change that) | transport contract and dispatch, SMTP on the interface, Resend removed (breaking for Resend users) |
| `gato/modules/jobs.json`        | minor (0.13.1 -> 0.14.0), `requiresCore` `>=0.74.0`                        | `runSendMail` forwards job id, attempt and signal; worker env check passes transport ids           |
| `gato/modules/mail-ses.json`    | new, 0.1.0, `requiresCore` `>=0.74.0`                                      | SES transport                                                                                      |
| `gato/modules/mail-resend.json` | new, 0.1.0, `requiresCore` `>=0.74.0`                                      | Resend transport moved out of core                                                                 |
| other modules                   | unchanged                                                                  | `storage` keeps its own S3 credentials (spec non-goal)                                             |
| `packages/env` (`@gatojs/env`)  | minor (0.6.0 -> 0.7.0)                                                     | open `MAIL_PROVIDER`, `mailTransports` option, `resend` out of `MAIL_PROVIDERS` and `MailConfig`   |
| `packages/gato-cli`             | minor (0.34.0 -> 0.35.0)                                                   | `mail-transport.ts` file kind, `moduleMailTransports`, update hint                                 |
| `packages/create-gato-app`      | minor (0.5.1 -> 0.6.0); depends on the new `gato-cli`                      | SES choice, Resend and SES choices add modules                                                     |
| `gato/gato.json` `gatoFormat`   | next free value (20 -> 21)                                                 | a new module file kind changes the generated registry layout (ADR-96 precedent)                    |
| ADR                             | 102                                                                        | mail transports are module files; vendor adapters ship as modules                                  |
| GatoJS version                  | minor via semantic-release                                                 | `feat(mail)!:` (breaking marker, minor while GatoJS is 0.x, as `feat(ids)!:` was)                  |

If another lane bumps core, `gato-cli` or the format first, take the next free value. Verified on `origin/main` at `df06c0db`: core 0.73.0, `jobs` 0.13.1, `@gatojs/env` 0.6.0, `gato-cli` 0.34.0, `create-gato-app` 0.5.1, `gatoFormat` 20, latest ADR 100.

## Open questions

Decisions this plan had to make that the spec did not settle. Each has the plan's choice, so the owner can answer "yes".

1. **How a module transport declares auto-detection.** The spec keeps `RESEND_API_KEY` detection and leaves the mechanism to T1 and T3. Plan: an optional `detectFrom: "<ENV_NAME>"` on `defineMailTransport`, passed as data in the descriptor; detection runs after SMTP; two enabled transports whose variables are both set fail at startup and ask for `MAIL_PROVIDER` (T1 behavior 10), so the result never depends on install order. Alternative: allow `detectFrom` only for GatoJS modules.
2. **Vendor names in `@gatojs/env`.** The spec's error "provided by module mail-resend; run gato add mail-resend" needs to know which module owns `resend` when that module is not installed. Plan: a static `MODULE_MAIL_TRANSPORT_HINTS` table (`resend`/`mail-resend`/`RESEND_API_KEY`, `ses`/`mail-ses`) used only for error text; no SDK, no behavior. Alternative: a generic "unknown mail provider" with a docs link and no module name.
3. **How a permanent queued failure reaches the job.** Plan: `deliverQueuedMail` returns `{ ok: false, code: "mail.provider-failed", status, reason }`, which `runSendMail` already turns into `JobFailure({ retryable: false })`; core does not import job classes into the mail path.
4. **Raw MIME for API transports.** Spec D12 (a2) has `mail-ses` import `nodemailer/lib/mail-composer` itself; the `gato-new-module` skill (checked by `mail-api-docs.test.ts`) tells modules never to import nodemailer. Plan: core exports `buildRawMailMessage(message)` (T4), the same composer, and `mail-ses` uses it.
5. **`useMailTransport` moves from T4 to T2.** Twelve existing test files mock `resend`; T2's test-writer needs a replacement before the Resend code goes.
6. **The direct path's abort signal never aborts.** No new timeout on `sendEmail`; behavior as today. A timeout can follow in a later minor.
7. **The production rule's message stays word for word** (it still names `RESEND_API_KEY`, which still counts as configured per D3), so goal 8 holds and existing literals (`selfhost-stack.test.ts`) do not change.
8. **The `gato update` hint is generic**: a variable with a non-empty value in the project's `.env` that a not-installed target module declares. gato-cli holds no vendor name. `MAIL_PROVIDER=resend` without `RESEND_API_KEY` is already invalid today, so the key alone is enough.
9. **New error texts** not worded in the spec: T1 behaviors 7, 9, 10; T7c behaviors 2 and 5; T6 behaviors 10 and 12. Review the wording once in the T1 PR.
10. **Resend and the abort signal.** The Resend SDK takes no abort option; the transport ignores `context.signal` and the docs say so.
11. **`create-gato-app` with an older source** (`--gato-version` before this release): the Resend choice works as before without the module; the SES choice fails with a clear message.
12. **Task split.** The spec's T7 becomes T7 (versions and release), T7b (update hint, which D7 already names) and T7c (wizard), so the two code changes can run in early waves.
13. **The root `package.json` keeps `resend`** for the whole branch: T2 drops it from `core.json` only, T6b's manifest claims it, so `npm install` never churns.
14. **SES `FromEmailAddress`** carries the bare address (`noreply@example.com`); the display name lives in the raw `From` header.

[terms]: ../specs/2026-12-17-mail-transports.md#terms-used-in-this-spec
[current]: ../specs/2026-12-17-mail-transports.md#current-state
[decisions]: ../specs/2026-12-17-mail-transports.md#decisions
[docs]: ../specs/2026-12-17-mail-transports.md#docs-to-update
[d1]: ../specs/2026-12-17-mail-transports.md#d1-where-is-a-transport-declared
[d2]: ../specs/2026-12-17-mail-transports.md#d2-transport-id-and-mail_provider-validation
[d3]: ../specs/2026-12-17-mail-transports.md#d3-detection-order-and-the-production-rule
[d5]: ../specs/2026-12-17-mail-transports.md#d5-the-transport-contract-message-and-context
[d6]: ../specs/2026-12-17-mail-transports.md#d6-errors-and-retries
[d7]: ../specs/2026-12-17-mail-transports.md#d7-what-stays-in-core-and-in-which-order
[d8]: ../specs/2026-12-17-mail-transports.md#d8-worker-safety-and-loading-cost
[d9]: ../specs/2026-12-17-mail-transports.md#d9-test-helpers-for-a-transport
[d10]: ../specs/2026-12-17-mail-transports.md#d10-dev-console
[d11]: ../specs/2026-12-17-mail-transports.md#d11-where-does-ses-live
[d12]: ../specs/2026-12-17-mail-transports.md#d12-how-does-the-ses-transport-send
[d13]: ../specs/2026-12-17-mail-transports.md#d13-ses-feature-mapping
[d14]: ../specs/2026-12-17-mail-transports.md#d14-ses-environment-and-credentials
[d15]: ../specs/2026-12-17-mail-transports.md#d15-versions-format-and-adr
