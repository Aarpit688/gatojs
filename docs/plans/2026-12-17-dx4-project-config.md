# Project settings in `gato.config.ts` (DX 4 + 6): plan

Spec: [`2026-12-17-dx4-project-config.md`](../specs/2026-12-17-dx4-project-config.md) (decided by the owner on 2026-12-16: D1 to D16 as recommended). Base: `origin/main` at `45cd6094` (GatoJS 0.114.0, core 0.71.0, `packages/gato-cli` 0.32.0, `create-gato-app` 0.4.16, `gatoFormat` 18, latest ADR 98, Next.js 16.5.0). Task mode: strict.

Integration branch: `feat/dx4-project-config`, created from `origin/main` **after DX 3 (`feat/dx3-locales`) merges to `main`**. Each task is one branch and one PR into it; versions are bumped once, in T8, to the next free core minor at that time (0.73.0 if DX 3 shipped 0.72.0).

## Process per task

1. `test-writer` writes the tests from the Behaviors and shows the red run for the right reason.
2. The implementer makes them green with the tests locked (`.gato/phase` = `implement` in its worktree).
3. `test-reviewer` runs its checklist, then `npm run test:mutation:task -- <task files>`; every surviving mutant in changed lines is killed or justified.
4. Gates, as listed in each task.

Rules for every task:

- Expected values are literals: problem lines, header values and metadata objects typed in the test. Never the output of `buildContentSecurityPolicy`, `appProblems` or `securityProblems`.
- Tests use the Vitest test locales from DX 3 (`pl`, `en`, default `pl`), never the repository's `.gato/state.json`.
- Config problems are developer text in English (`<path>: <problem>`), as in the existing `GatoConfigError`.
- `next.config.ts`, `src/gato.next.ts` and `src/shared/lib/next-config/**` use relative imports only (spec, Current state: `@/` fails when Next loads the config).

## Messages and locale

No new app keys. The user menu reuses existing keys; T6 asserts both texts:

| Key               | pl      | en       |
| ----------------- | ------- | -------- |
| `sidebar.account` | Konto   | Account  |
| `sidebar.logout`  | Wyloguj | Sign out |

The welcome email already takes `{projectName}` (`users.emails.welcome.subject`: "Witamy w {projectName}" / "Welcome to {projectName}"); T2 only changes the value passed in.

## Overlaps with DX 3

DX 4 starts after DX 3 is on `main`, so these are rebases, not parallel edits. Files both plans touch:

| File                                               | DX 3                                                             | DX 4                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- |
| `gato/gato.json`                                   | `gatoFormat` 19 (T10)                                            | `seedFiles` gains four entries (T1, T4, T5)                     |
| `gato/modules/core.json`                           | core 0.72.0 (T10)                                                | next free minor (T8)                                            |
| `AGENTS.md`, `.agents/skills/gato-extend/SKILL.md` | i18n wording (T8)                                                | task router row, extension rows (T7)                            |
| `e2e/`                                             | `helpers.ts`, `labels.ts`, `playwright.config.ts` rewritten (T9) | new `e2e/csp.spec.ts` only, built on the DX 3 label helper (T4) |
| ADR numbering                                      | one new ADR (likely 99)                                          | the next free number (T7)                                       |

Avoided on purpose: `src/shared/lib/mail/layout-context.ts` (DX 3 T1 changed the footer chain; DX 4 changes only its callers `layout-store.ts` and `send-email.ts`), `src/i18n/config.ts` (read only), `tsconfig*.json`, `vitest.config.ts`, `package.json`, `.github/workflows/gatojs.yml`, the CLI packages.

## Waves

| Wave | Tasks  | Notes                                                                                                                                      |
| ---- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | T1     | the config contract (`app`, `security`) and the `gato.config.ts` seed every later task reads                                               |
| 2    | T2, T3 | disjoint: identity and metadata (layout, sidebar, mail, admin script); home path (redirect sites, `safe-next-path.ts`)                     |
| 3    | T4, T5 | disjoint code: proxy and CSP; `next.config` hook and font; both append to `gato/gato.json` `seedFiles` (the second rebases one array line) |
| 4    | T6, T7 | disjoint: user menu slot (sidebar, account); docs, ADR, skills                                                                             |
| 5    | T8     | versions, release note, whole-branch review                                                                                                |

## Task table

| Task | Title                                                     | Branch                         | Depends on     | Model  | Estimate              |
| ---- | --------------------------------------------------------- | ------------------------------ | -------------- | ------ | --------------------- |
| T1   | Config contract: `app`, `security`, `gato.config.ts` seed | `feat/dx4-config-t1-contract`  | DX 3 on `main` | opus   | M (4 to 6 h)          |
| T2   | Display name and metadata                                 | `feat/dx4-config-t2-identity`  | T1             | sonnet | M (3 to 4 h)          |
| T3   | Home path                                                 | `feat/dx4-config-t3-home-path` | T1             | sonnet | S (2 to 3 h)          |
| T4   | Proxy hook, header overrides, CSP with nonce              | `feat/dx4-config-t4-proxy-csp` | T1             | opus   | L (6 to 8 h plus e2e) |
| T5   | `next.config` hook and font seed                          | `feat/dx4-config-t5-next-font` | T2             | opus   | M (4 h)               |
| T6   | User menu slot, Account as a contribution                 | `feat/dx4-config-t6-user-menu` | T2             | sonnet | M (3 to 4 h)          |
| T7   | Docs, ADR, skills                                         | `docs/dx4-config-t7-docs`      | T1             | sonnet | S (2 h)               |
| T8   | Versions, release note, branch review                     | `chore/dx4-config-t8-release`  | T1 to T7       | sonnet | S (2 h)               |

Total: about 27 to 35 hours of agent work.

## T1. Config contract: `app`, `security`, `gato.config.ts` seed

**Branch:** `feat/dx4-config-t1-contract` · Depends on: DX 3 merged to `main` · Status: todo · Model: opus · Estimate: M (4 to 6 h)

Versions: none (integration branch).

Seams:

- `src/shared/lib/modules/gato-config-app.ts` (new): `export interface GatoImage { src: string; width: number; height: number; alt?: string }`; `export interface GatoApp { name?: string; description?: string | Partial<Record<Locale, string>>; titleTemplate?: string; icons?: { icon?: GatoImage; apple?: GatoImage }; openGraph?: { image?: GatoImage }; homePath?: string }`; `export const DEFAULT_HOME_PATH = "/dashboard"`; `export function appProblems(modules: readonly ModuleDef[], config: GatoConfig): string[]`.
- `src/shared/lib/modules/gato-config-security.ts` (new): `export type CspMode = "enforce" | "report-only" | "off"`; `export interface GatoCsp { mode?: CspMode; directives?: Partial<Record<CspDirective, readonly string[]>>; reportUri?: string }`; `export interface GatoSecurity { headers?: Record<string, string>; csp?: GatoCsp }`; `export const CSP_DIRECTIVES` (`default-src`, `script-src`, `style-src`, `img-src`, `font-src`, `connect-src`, `media-src`, `frame-src`, `worker-src`, `manifest-src`, `object-src`, `base-uri`, `form-action`, `frame-ancestors`); `export function securityProblems(config: GatoConfig): string[]`.
- `src/shared/lib/modules/gato-config.ts`: `GatoConfig` gains `app?: GatoApp; security?: GatoSecurity`; `gatoConfigProblems` appends `appProblems(modules, config)` and `securityProblems(config)`.
- `src/gato.config.ts` (new seed): `export default defineGatoConfig({});`.
- `gato/gato.json`: `seedFiles` gains `src/gato.config.ts`.
- Regenerated: `src/modules*.generated.ts`, `src/server-registry.generated.ts` now import `@/gato.config`.

### Behaviors

1. `appProblems(modules, { app: { name: "" } })` -> `["app.name: must not be blank"]`; a 61-character name -> `["app.name: must be at most 60 characters"]`.
2. `{ app: { titleTemplate: "Acme" } }` -> `['app.titleTemplate: must contain "%s" exactly once']`; `"%s | %s"` -> the same line.
3. `{ app: { description: { de: "x" } } }` -> `["app.description.de: unknown locale: de"]`; `{ en: <301 characters> }` -> `["app.description.en: must be at most 300 characters"]`; a 301-character string -> `["app.description: must be at most 300 characters"]`.
4. `{ app: { icons: { icon: { src: "icon.png", width: 32, height: 32 } } } }` -> `['app.icons.icon.src: must be an https:// URL or start with a single "/": icon.png']`; `width: 0` -> `["app.icons.icon.width: must be a positive integer: 0"]`; `openGraph.image.src: "//cdn.x/og.png"` -> `['app.openGraph.image.src: must be an https:// URL or start with a single "/": //cdn.x/og.png']`.
5. `{ app: { homePath: "dashboard" } }` -> `['app.homePath: must start with a single "/": dashboard']`; `"//evil.com"` -> `['app.homePath: must start with a single "/": //evil.com']`.
6. `homePath: "/a?b=1"` -> `['app.homePath: must be a path without "?", "#", "\\" or control characters: /a?b=1']`; `"/en/projects"` -> `["app.homePath: must not start with a locale segment: /en/projects"]`.
7. `homePath: "/reports"` with no enabled module declaring a nav item with that `href` -> `["app.homePath: no enabled module has a page at /reports"]`; `"/dashboard/stats"` (under the `dashboard` route prefix, no nav item) -> `["app.homePath: no enabled module has a page at /dashboard/stats"]`; `"/dashboard"` -> `[]`; `"/account"` with `modules.account.nav: { "account.home": { hidden: true } }` -> `[]`; `"/account"` with `modules.account.enabled: false` -> `["app.homePath: no enabled module has a page at /account"]`.
8. `{ modules: { dashboard: { enabled: false } } }` without `homePath` -> `["app.homePath: modules.dashboard is disabled; set app.homePath to a page of an enabled module"]`; the same with `homePath: "/account"` -> `[]`.
9. `securityProblems({ security: { headers: { "X Frame": "a" } } })` -> `["security.headers.X Frame: not a valid header name"]`; `{ "Content-Security-Policy": "x" }` -> `["security.headers.Content-Security-Policy: set the policy in security.csp"]`; `{ "Set-Cookie": "a" }` -> `["security.headers.Set-Cookie: not allowed"]`.
10. `{ "X-Frame-Options": "" }` -> `["security.headers.X-Frame-Options: must not be blank"]`; `"a\nb"` -> `["security.headers.X-Frame-Options: must not contain line breaks"]`; `{ "x-frame-options": "a", "X-Frame-Options": "b" }` -> `["security.headers.X-Frame-Options: duplicates x-frame-options"]`.
11. `{ csp: { mode: "strict" } }` -> `['security.csp.mode: must be "enforce", "report-only" or "off": strict']`; `directives: { "scripts-src": [] }` -> `["security.csp.directives.scripts-src: unknown directive"]`.
12. `directives: { "img-src": ["https://a.com; script-src *"] }` -> `["security.csp.directives.img-src[0]: must be one source without ';', ',' or spaces: https://a.com; script-src *"]`; `"script-src": ["'unsafe-inline'"]` -> `["security.csp.directives.script-src[0]: 'unsafe-inline' is not allowed in script-src"]`; `"'unsafe-eval'"` -> the same with `'unsafe-eval'`.
13. `csp: { reportUri: "http://x" }` -> `['security.csp.reportUri: must be an https:// URL or start with a single "/": http://x']`.
14. `applyGatoConfig(modules, { app: { name: "" }, security: { csp: { mode: "strict" } } })` throws `GatoConfigError` whose `problems` equal both lines in that order.
15. `{}` -> `appProblems` `[]`, `securityProblems` `[]`; the full valid example from the spec (name, description `{ pl, en }`, icons, homePath `/dashboard`, headers, csp with `img-src`) -> `[]`.
16. `npm run gato -- generate` in the repository -> `src/modules.generated.ts` line 2 is `import gatoConfig from "@/gato.config";`; `defineGatoConfig({ app: { homePath: 1 } })` -> `tsc` error.
17. Property (`test.prop`): any string with a `;`, `,`, space or newline as a CSP source -> exactly one problem for that index.

### Mutations to kill

- The check accepting a path under a `routePrefixes` entry instead of an exact nav `href` -> behavior 7 (`/dashboard/stats`).
- Hidden nav items excluded, or disabled modules included -> behavior 7 (`/account` cases).
- The disabled-dashboard check removed -> behavior 8.
- Locale segment check removed -> behavior 6.
- Header names compared case-sensitively -> behavior 10.
- `'unsafe-inline'` check applied to every directive or to none -> behavior 12 plus `style-src` `'unsafe-inline'` -> `[]`.
- `appProblems` or `securityProblems` not called from `gatoConfigProblems` -> behavior 14.

Gates: `npm run verify`; the `gato-code-review` skill.

## T2. Display name and metadata

**Branch:** `feat/dx4-config-t2-identity` · Depends on: T1 · Status: todo · Model: sonnet · Estimate: M (3 to 4 h)

Versions: none (integration branch).

Seams:

- `src/shared/lib/app/identity.ts` (new): `export function appNameOf(config: GatoConfig, fallback: string): string`; `export function appName(): string` (`@/gato.config`, fallback `project.name`); `export function appMetadataOf(input: { config: GatoConfig; fallbackName: string; locale: string; defaultLocale: string; appUrl: string }): Metadata`.
- `src/app/layout.tsx`: `export async function generateMetadata(): Promise<Metadata>` replaces `metadata`.
- `src/shared/components/app-sidebar.tsx`: `BrandHeading` uses `appName()`.
- `src/shared/lib/mail/layout-store.ts`, `send-email.ts`, `emails/welcome-set-password.tsx`: `projectName: appName()`.
- `scripts/lib/admin-create.ts`: default organization name `appName()`.

### Behaviors

1. `appNameOf({}, "Gato Project")` -> `"Gato Project"`; `appNameOf({ app: { name: "Acme" } }, "Gato Project")` -> `"Acme"`.
2. `appMetadataOf({ config: { app: { name: "Acme", description: { pl: "Opis", en: "Description" } } }, fallbackName: "Gato Project", locale: "en", defaultLocale: "pl", appUrl: "https://app.example.com" })` -> `{ title: { default: "Acme", template: "%s · Acme" }, description: "Description", metadataBase: new URL("https://app.example.com") }`.
3. The same with `locale: "pl"` -> `description: "Opis"`; with description `{ pl: "Opis" }` and `locale: "en"` -> `"Opis"`; with description `"Plain"` -> `"Plain"` for both locales; without description -> no `description` key.
4. `titleTemplate: "Acme | %s"` -> `title.template` `"Acme | %s"`.
5. `icons: { icon: { src: "/icon.png", width: 32, height: 32 }, apple: { src: "/apple.png", width: 180, height: 180 } }` -> `icons: { icon: [{ url: "/icon.png", sizes: "32x32" }], apple: [{ url: "/apple.png", sizes: "180x180" }] }`.
6. `openGraph: { image: { src: "/og.png", width: 1200, height: 630 } }` with name `Acme` -> `openGraph: { siteName: "Acme", images: [{ url: "/og.png", width: 1200, height: 630, alt: "Acme" }] }`; with `alt: "Logo"` -> `alt: "Logo"`.
7. Sidebar without a logo, config name `Acme` -> heading text `"Acme"`.
8. The welcome email with config name `Acme` -> subject `"Welcome to Acme"` (`en`), `"Witamy w Acme"` (`pl`).
9. `admin:create` without `--org-name`, config name `Acme` -> organization name `"Acme"`.

### Mutations to kill

- Description fallback to `defaultLocale` removed -> behavior 3.
- Template ignoring `titleTemplate` -> behavior 4.
- `alt` not defaulting to the name -> behavior 6.
- A display site left on `project.name` -> behaviors 7 to 9.

Gates: `npm run verify`; the `gato-code-review` skill.

## T3. Home path

**Branch:** `feat/dx4-config-t3-home-path` · Depends on: T1 · Status: todo · Model: sonnet · Estimate: S (2 to 3 h)

Versions: none (integration branch).

Seams:

- `src/shared/lib/app/home-path.ts` (new): `export function homePathOf(config: GatoConfig): string`; `export function homePath(): string`.
- `src/shared/lib/auth/safe-next-path.ts`: `safeNextPath(value: unknown, fallback: string = homePath()): string`; `DEFAULT_NEXT_PATH` removed.
- `src/shared/lib/modules/gato-config-app.ts`: `appProblems` also rejects a `.` or `..` path segment and any `%` in `app.homePath`.
- `src/app/[locale]/page.tsx`, `src/app/[locale]/no-organization/page.tsx`, `src/features/organizations/components/{accept-invitation-button,create-organization-form,enter-organization-list}.tsx`: `homePath()` instead of `"/dashboard"`.

### Behaviors

1. `homePathOf({})` -> `"/dashboard"`; `homePathOf({ app: { homePath: "/projects" } })` -> `"/projects"`.
2. `safeNextPath(undefined)` with config `homePath: "/projects"` -> `"/projects"`; `safeNextPath("//evil.com")` -> `"/projects"`; `safeNextPath("/users")` -> `"/users"`.
3. `/` page, locale `en`, config `homePath: "/projects"` -> redirect `{ href: "/projects", locale: "en" }`.
4. No-organization page for a user who has an organization -> redirect to `"/projects"`.
5. Accept invitation, create organization, enter organization (success) -> `router.push("/projects")`; on failure -> no push.
6. `appProblems(modules, { app: { homePath: "/dashboard/.." } })` -> `['app.homePath: must not contain "." or ".." segments: /dashboard/..']`; `"/./dashboard"` -> the same line with `/./dashboard`; `"/dashboard/v1.2"` and `"/dashboard/...x"` -> no dot-segment problem; `applyGatoConfig` with `homePath: "/dashboard/.."` throws `GatoConfigError` with that line.
7. `homePath: "/dashboard/%2e%2e"` -> `["app.homePath: must not contain percent-encoding: /dashboard/%2e%2e"]`; `"/dashboard/.%2e"` -> `["app.homePath: must not contain percent-encoding: /dashboard/.%2e"]`; `"/dashboard/a%20b"` -> the same line with `/dashboard/a%20b`.
8. `git grep '"/dashboard"' src -- ':!**/__tests__/**'` -> only `src/features/dashboard/module.ts` and `gato-config-app.ts` (`DEFAULT_HOME_PATH`).

### Mutations to kill

- `homePathOf` ignoring the config -> behavior 1.
- A site keeping the literal -> behaviors 3 to 5, 8.
- The dot-segment check removed, or matching any `.` in the path instead of whole segments -> behavior 6.
- The percent check removed -> behavior 7.

Gates: `npm run verify`; the `gato-code-review` skill.

## T4. Proxy hook, header overrides, CSP with nonce

**Branch:** `feat/dx4-config-t4-proxy-csp` · Depends on: T1 · Status: todo · Model: opus · Estimate: L (6 to 8 h plus e2e)

Versions: none (integration branch).

Seams:

- `src/shared/lib/proxy/csp.ts` (new): `export function buildContentSecurityPolicy(input: { nonce: string; development: boolean; csp: GatoCsp | undefined }): { header: "Content-Security-Policy" | "Content-Security-Policy-Report-Only"; value: string } | null`.
- `src/shared/lib/proxy/nonce.ts` (new): `export function createNonce(): string` (16 random bytes, base64).
- `src/shared/lib/proxy/proxy-hooks.ts` (new): `export interface ProxyHooks { before?: (request: NextRequest) => Response | undefined | Promise<Response | undefined>; after?: (request: NextRequest, response: Response) => void | Promise<void> }`; `export function defineProxyHooks(hooks: ProxyHooks): ProxyHooks`.
- `src/shared/lib/proxy/gato-proxy.ts` (new): `export function createGatoProxy(deps: { intl: (request: NextRequest) => Response | Promise<Response>; hooks: ProxyHooks; config: GatoConfig; development: boolean; nonce?: () => string }): (request: NextRequest) => Promise<Response>`; validates `securityProblems` at creation; order: nonce, `before`, intl with request headers `x-nonce` and the CSP, security headers and CSP on the response, `after`.
- `src/shared/lib/proxy/static-file-extensions.ts` (new): `export const STATIC_FILE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "svg", "ico", "bmp", "woff", "woff2", "ttf", "otf", "eot", "css", "js", "mjs", "map", "txt", "xml", "json", "webmanifest", "pdf", "mp4", "webm", "mp3", "wasm", "csv", "tsv", "zip", "gz", "docx", "xlsx", "pptx", "odt", "ods", "rtf", "epub", "ics", "vcf"] as const`; `export function staticFileMatcher(extensions: readonly string[]): string` (builds the matcher string for the architecture test).
- `src/proxy.ts`: default export from `createGatoProxy`; `config.matcher` becomes the literal `["/((?!api(?:/|$)|_next/|_vercel|favicon\\.ico$|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|bmp|woff|woff2|ttf|otf|eot|css|js|mjs|map|txt|xml|json|webmanifest|pdf|mp4|webm|mp3|wasm|csv|tsv|zip|gz|docx|xlsx|pptx|odt|ods|rtf|epub|ics|vcf)$).*)"]` (spec D9).
- `src/__tests__/architecture/proxy-static-extensions.test.ts` (new): the literal equals `staticFileMatcher(STATIC_FILE_EXTENSIONS)`; no page route segment under `src/app` (route groups `(x)` and dynamic segments `[x]` excluded) ends with `.<listed extension>`; every file under `public/` has a listed extension (or is `favicon.ico`).
- `src/shared/lib/proxy/csp-nonce.ts` (new): `export async function getCspNonce(): Promise<string | undefined>` (reads `x-nonce` with `headers()` from `next/headers`; for Server Components that render a project `next/script`).
- `src/gato.proxy.ts` (new seed): `export default defineProxyHooks({});`; `gato/gato.json` `seedFiles` gains it.
- `e2e/csp.spec.ts` (new), added to the explicit `testMatch` lists of both production Playwright projects, `core-auth` and `multi-org` (`playwright.config.ts`).

### Behaviors

1. `buildContentSecurityPolicy({ nonce: "abc", development: false, csp: undefined })` -> `{ header: "Content-Security-Policy", value: "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" }`.
2. `development: true` -> `script-src 'self' 'nonce-abc' 'strict-dynamic' 'unsafe-eval'`, the rest equal to behavior 1.
3. `csp: { directives: { "img-src": ["https://cdn.example.com", "'self'"], "frame-src": ["https://www.youtube.com"] } }` -> `img-src 'self' data: blob: https://cdn.example.com` (no duplicate `'self'`) and the value ends with `; frame-ancestors 'none'; frame-src 'self' https://www.youtube.com`. `csp: { directives: { "media-src": ["https://cdn.example.com"] } }` -> the value ends with `; media-src 'self' https://cdn.example.com` (seeded from the `default-src` fallback); `"worker-src": ["blob:"]` -> `; worker-src 'self' blob:`.
4. `csp: { mode: "report-only" }` -> header `"Content-Security-Policy-Report-Only"`, value as behavior 1; `mode: "off"` -> `null`; `reportUri: "/api/csp"` -> value ends with `; report-uri /api/csp`.
5. Proxy, `GET /dashboard`, nonce stub `"abc"`, intl stub returning `200` -> response `content-security-policy` equals behavior 1; the request the intl stub received has `x-nonce: abc` and the same `content-security-policy`.
6. Config `security: { headers: { "X-Frame-Options": "SAMEORIGIN" } }` -> response `x-frame-options: SAMEORIGIN`, even when the intl response set `DENY`.
7. `before` returning `new Response("maintenance", { status: 503 })` -> status `503`, intl stub not called, response carries the CSP header; `after` setting `X-Project: 1` -> response `x-project: 1`.
8. `before` throwing `new Error("boom")` -> the proxy rejects with `"boom"`; `mode: "off"` -> no CSP header, no `x-nonce` on the request.
9. `createGatoProxy({ config: { security: { csp: { mode: "strict" } } }, ... })` throws `GatoConfigError` with `['security.csp.mode: must be "enforce", "report-only" or "off": strict']`.
10. `createNonce()` twice -> two different strings matching `/^[A-Za-z0-9+/]{22}==$/`.
11. `src/__tests__/proxy-matcher.test.ts`: the existing cases keep their results; `/en/dashboard/v1.2` and `/dashboard/v1.2` -> matched; `/logo.svg`, `/_next/static/x.js`, `/_next/image`, `/robots.txt`, `/site.webmanifest`, `/fonts/inter.woff2`, `/exports/report.csv`, `/files/a.docx` -> not matched.
12. The architecture test on a temporary tree: matcher literal missing `csv` while the list has it -> fails with `src/proxy.ts matcher does not match STATIC_FILE_EXTENSIONS: missing csv`; a page folder `src/app/[locale]/(app)/report.csv/page.tsx` -> fails with `src/app/[locale]/(app)/report.csv: page route segment ends with a static file extension (csv); the proxy would skip it`; `src/app/[locale]/files/[file]/route.ts` -> passes (dynamic segment); `public/data.parquet` -> fails with `public/data.parquet: extension parquet is not in STATIC_FILE_EXTENSIONS; rename the file or extend the list in GatoJS`; the repository tree -> passes.
13. Proxy on `GET /en/dashboard/v1.2` (intl stub `200`) -> response `content-security-policy` equals behavior 1.
14. e2e (production build, both projects): `/sign-in` response `content-security-policy` contains `'strict-dynamic'`; sign-in, dashboard, users, account and terms pages log no console message containing `Content Security Policy`; sign-in and sign-out work.
15. `npm run test:e2e:dev-console` (development) -> green with `'unsafe-eval'`.
16. `getCspNonce()` with request header `x-nonce: abc` -> `"abc"`; without the header -> `undefined`.

### Mutations to kill

- `'strict-dynamic'` or `'nonce-<n>'` dropped -> behavior 1, 14.
- `'unsafe-eval'` added in production -> behavior 1.
- Additions replacing the GatoJS sources -> behavior 3.
- Report-only header name swapped -> behavior 4.
- Nonce not forwarded on the request headers -> behavior 5, 14 (Next does not apply it and scripts are blocked).
- A directive missing from the default policy created with project sources only (no `'self'` seed) -> behavior 3.
- `getCspNonce` reading another header or returning `""` when missing -> behavior 16.
- Header overrides applied before the intl response -> behavior 6.
- The matcher reverted to skip any path with a dot -> behavior 11 (`/en/dashboard/v1.2`).
- An extension dropped from the matcher literal (for example `txt`) -> behavior 11 (`/robots.txt`) and behavior 12 (literal and list differ).
- The page-segment or `public/` check removed, or dynamic segments not excluded -> behavior 12.
- Short-circuit response skipping security headers, or intl called after `before` returned -> behavior 7.
- A `catch` around the hooks -> behavior 8.

Gates: `npm run verify`; `npm run test:e2e`; `npm run test:e2e:dev-console`; the `gato-code-review` skill; the `gato-security-review` skill (headers, CSP).

## T5. `next.config` hook and font seed

**Branch:** `feat/dx4-config-t5-next-font` · Depends on: T2 (both edit `src/app/layout.tsx`) · Status: todo · Model: opus · Estimate: M (4 h)

Versions: none (integration branch).

Seams:

- `src/shared/lib/next-config/apply-project-next-config.ts` (new, relative imports only): `export type ProjectNextConfig = (config: NextConfig, context: { phase: string }) => NextConfig`; `export class ProjectNextConfigError extends Error { name = "ProjectNextConfigError" }`; `export function applyProjectNextConfig(gato: NextConfig, project: ProjectNextConfig, phase: string): NextConfig`.
- `next.config.ts`: imports `./src/gato.next` and applies it after the next-intl and dev console wrappers.
- `src/gato.next.ts` (new seed): identity `projectNextConfig(config: NextConfig, context: { phase: string }): NextConfig`.
- `packages/eslint-config/next.mjs`: for `src/gato.next.ts` and `src/shared/lib/next-config/**`, `no-restricted-imports` pattern `@/*` with the message `next.config.ts loads this file without the @/ alias; use a relative import`.
- `src/gato.fonts.ts` (new seed): `export { fontVariables } from "@/app/fonts/fonts";`; `src/app/layout.tsx` imports `fontVariables` from `@/gato.fonts`.
- `src/app/globals.css`: `--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;`.
- `gato/gato.json` `seedFiles` gains `src/gato.next.ts`, `src/gato.fonts.ts`.

### Behaviors

1. Identity project hook, phase `phase-development-server` -> `serverExternalPackages` `["bullmq", "ioredis"]`, `output` `"standalone"`, the existing `next-config.test.ts` cases unchanged.
2. Hook adding `images: { remotePatterns: [{ protocol: "https", hostname: "cdn.example.com" }] }` -> the result has exactly that `images`.
3. Hook setting `output: "export"` -> throws `ProjectNextConfigError` `'src/gato.next.ts: output must stay "standalone"'`; hook setting `serverExternalPackages: ["sharp"]` -> throws `"src/gato.next.ts: serverExternalPackages must keep bullmq, ioredis"`.
4. Hook adding `headers: async () => [{ source: "/api/(.*)", headers: [{ key: "X-Api", value: "1" }] }]` -> `await result.headers()` -> `[{ source: "/(.*)", headers: <the five GatoJS headers> }, { source: "/api/(.*)", headers: [{ key: "X-Api", value: "1" }] }]`; a hook that deletes `headers` -> the GatoJS entry alone.
5. The hook receives `{ phase: "phase-production-build" }` in a production build call.
6. ESLint on `src/gato.next.ts` containing `import { env } from "@/env";` -> one error with the message above.
7. Root layout with `@/gato.fonts` mocked to `fontVariables = "font-x"` -> `<html>` `className` contains `font-x`.
8. `src/app/globals.css` -> contains `--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;` and no `--font-geist-mono`.
9. `npm run build` -> passes with the seeds in place.

### Mutations to kill

- Invariant checks removed -> behavior 3.
- Project headers placed before the GatoJS entry, or the GatoJS entry dropped -> behavior 4.
- The hook applied before the wrappers (dev console alias lost) -> behavior 1 (`turbopack.resolveAlias` case).
- The layout importing core fonts directly -> behavior 7.

Gates: `npm run verify`; the `gato-code-review` skill.

## T6. User menu slot, Account as a contribution

**Branch:** `feat/dx4-config-t6-user-menu` · Depends on: T2 (both edit `app-sidebar.tsx`) · Status: todo · Model: sonnet · Estimate: M (3 to 4 h)

Versions: none (integration branch).

Seams:

- `src/shared/lib/modules/slots.ts`: `ClientSlotContextMap["app.user-menu"]: { closeMenu: () => void }`; `coreSlotDefinitions` gains `{ id: "app.user-menu", kind: "client" }`.
- `src/shared/lib/modules/extension-points.json`: `app.user-menu`, `experimental`, "Client items in the user menu of the app sidebar, between the email and Sign out".
- `src/features/account/client-slots.ts` (new): contribution `account.user-menu-link`, priority 10.
- `src/features/account/components/account-menu-link.tsx` (new): `export default function AccountMenuLink({ closeMenu }: { closeMenu: () => void }): ReactNode`.
- `src/shared/components/app-sidebar.tsx`: controlled popover; `<ClientSlot id="app.user-menu" context={{ closeMenu }} viewer={{ userRole, orgRole }} />` replaces the hard-coded link.
- Regenerated: `src/modules.client.generated.ts`, `src/extension-points.generated.ts`, `EXTENSION_POINTS.md`.

### Behaviors

1. Open menu, default config, `en` -> in order: `"jan@example.com"`, link `"Account"` with `href="/account"`, button `"Sign out"`; `pl` -> `"Konto"`, `"Wyloguj"`.
2. `modules.account.enabled: false` -> no `"Account"` link; `"Sign out"` present.
3. `modules.account.slots: { "app.user-menu": { "account.user-menu-link": null } }` -> no `"Account"` link.
4. Clicking `"Account"` -> the popover closes (the link is no longer in the document).
5. A test module contribution with priority 5 and label `"Billing"` -> rendered before `"Account"`; with `roles: ["owner"]` and viewer `orgRole: "member"` -> not rendered.
6. `EXTENSION_POINTS.md` -> contains the row ``| `app.user-menu` | app | experimental | Client items in the user menu of the app sidebar, between the email and Sign out |``.

### Mutations to kill

- The link left hard-coded in the sidebar -> behaviors 2, 3.
- `closeMenu` not called -> behavior 4.
- Viewer not passed (role filter off) -> behavior 5.

Gates: `npm run verify`; `npm run gato -- generate && git diff --exit-code`; the `gato-ui-screenshots` skill (menu open, light and dark, desktop and mobile); the `gato-code-review` skill.

## T7. Docs, ADR, skills

**Branch:** `docs/dx4-config-t7-docs` · Depends on: T1 · Status: todo · Model: sonnet · Estimate: S (2 h)

Versions: none (integration branch).

Seams:

- `docs/adrs/<next free>-project-settings-live-in-gato-config-and-code-hooks-in-seed-files.md` (new; 100 if DX 3 took 99).
- `AGENTS.md` Task Router: one row "Project settings (name, metadata, home path, headers, CSP, next.config, proxy, font)" -> `src/gato.config.ts`, `src/gato.next.ts`, `src/gato.proxy.ts`, `src/gato.fonts.ts`, skill `gato-extend`.
- `.agents/skills/gato-extend/SKILL.md`: rows for `app.name` and metadata, `app.homePath`, `security.headers`, `security.csp` with `getCspNonce()` for project `next/script` tags, `src/gato.next.ts`, `src/gato.proxy.ts`, `src/gato.fonts.ts`, the `app.user-menu` slot; the config file is a seed, not created by hand.

### Behaviors

1. `npm run gato -- doctor --agents` -> passes (AGENTS.md size).
2. `src/__tests__/architecture/cited-paths-exist.test.ts` -> passes for every path the new text cites.

### Mutations to kill

None (documentation only).

Gates: `npm run verify`; the `gato-code-review` skill.

## T8. Versions, release note, branch review

**Branch:** `chore/dx4-config-t8-release` · Depends on: T1 to T7 · Status: todo · Model: sonnet · Estimate: S (2 h)

Versions: the one bump (see Versions).

Seams:

- `gato/modules/core.json` version; `npm run gato -- state sync`.
- Release note: CSP enforced on pages for every project; what to add for third-party scripts (pass `nonce={await getCspNonce()}` to every project `next/script`, because Next does not add it and `'strict-dynamic'` ignores host allowlists in `script-src`; load them with `next/script`; add analytics origins under `security.csp.directives` `connect-src` and `img-src`; embeds under `frame-src`); `mode: "report-only"` as a first step; the new seed files `gato update` adds; the Account link is now an `app.user-menu` contribution.

### Behaviors

1. `gato update` from the previous release on a fixture without `src/gato.config.ts` -> adds the four seeds; a fixture that has `src/gato.config.ts` -> file unchanged; `npm run verify` in both fixtures green.
2. A fixture whose config sets `modules.dashboard.enabled: false` and no `homePath` -> startup fails with the line from T1 behavior 8 (release note names it).

### Mutations to kill

None beyond T1 to T6 (configuration only).

Gates: `npm run verify`; `npm run test:e2e`; the whole-branch `gato-code-review` skill and `gato-security-review`; the PR from `feat/dx4-project-config` to `main`.

## Versions (the one bump, in T8)

| Item                                            | Change                                                                | Why                                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `gato/modules/core.json`                        | minor, next free after DX 3 (0.72.0 -> 0.73.0 if DX 3 shipped 0.72.0) | config keys, proxy, layout, sidebar, account, seeds                                |
| `gato/gato.json` `seedFiles`                    | four entries (T1, T4, T5)                                             | `src/gato.config.ts`, `src/gato.proxy.ts`, `src/gato.next.ts`, `src/gato.fonts.ts` |
| other modules                                   | unchanged                                                             | `account`, `dashboard`, `organizations` are part of core                           |
| `packages/gato-cli`, `packages/create-gato-app` | unchanged                                                             | seeds are read from `gato/gato.json`; no state, generator or wizard change         |
| `gato/gato.json` `gatoFormat`                   | unchanged                                                             | no state change; new keys and the slot are additive                                |
| GatoJS version                                  | minor via semantic-release                                            | `feat(config):`                                                                    |

If another lane bumps core first, take the next free minor. Verified on `origin/main` at `45cd6094`: core 0.71.0, gato-cli 0.32.0, create-gato-app 0.4.16, `gatoFormat` 18; DX 3 plans core 0.72.0.
