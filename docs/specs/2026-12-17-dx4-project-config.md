# Project settings in `gato.config.ts` (DX 4 + 6): spec

Date: 2026-12-17 · Status: decided (owner, 2026-12-16: D1 to D12 and open questions 1 to 4 as recommended)

From the 2026-12-13 audit of eject-only customization gaps in projects created by `create-gato-app`; DX 6 (user menu slot, font) was merged into DX 4 by the owner: one spec, one PR. Base: `origin/main` at `45cd6094` (GatoJS 0.114.0, core 0.71.0, `packages/gato-cli` 0.32.0, `create-gato-app` 0.4.16, `gatoFormat` 18, latest ADR 98, Next.js 16.5.0). Task mode: strict. DX 3 (locales, `docs/specs/2026-12-16-dx3-locales.md`) is decided and lands first; this spec uses its rules for per-locale text.

## Brief

A project can change these only by ejecting a Gato file today: the app name and metadata (title, description, icons, Open Graph), the home path after sign-in, security headers and a Content Security Policy, `next.config` options, logic in the proxy, items in the user menu, and the font. Every eject stops `gato update` from merging that file cleanly.

This spec gives each of them a project-owned place: data settings in `src/gato.config.ts` (next to `branding`, `timezone`, `logging` and `modules`), and the three settings that must be code (a `next.config` hook, a proxy hook, a `next/font` call) in small seed files that GatoJS creates once and then leaves to the project. The user menu gets a slot. Gato files stay Gato files and read the project's choices. GatoJS stays international: no setting assumes a market or a language.

## Goals

1. A project sets its display name, description, title template, icons and Open Graph image in `src/gato.config.ts` (`app`), with per-locale text for every configured locale.
2. A project sets the path users land on after sign-in, after choosing an organization and on `/` (`app.homePath`), and a wrong path fails at startup, not with a 404 for users.
3. Every page response carries a Content Security Policy by default, with a per-request nonce; a project adds origins, switches to report-only or turns it off in `security.csp`, and overrides other security headers in `security.headers`.
4. A project changes `next.config` (plugins, images, redirects, extra headers) in `src/gato.next.ts` without losing the options GatoJS needs.
5. A project runs its own code in the proxy before and after the GatoJS proxy logic (`src/gato.proxy.ts`).
6. A project swaps the font through `src/gato.fonts.ts` plus `src/theme.css`, and only the chosen font files are preloaded.
7. Modules and project modules add items to the user menu through a slot; reorder and removal use the existing `modules.<module>.slots` config.
8. Invalid settings fail loudly with the existing `<path>: <problem>` list (`GatoConfigError`), in `npm run typecheck`, at startup and in the shipped architecture test.
9. Existing projects need no change: `gato update` adds the new seed files with today's behavior, and without any setting the app renders as today apart from the CSP header (D13).

## Non-goals

- A home path per role or per organization; a project that needs it redirects from its home page.
- Changing the proxy `matcher`, or running the proxy for `/api` routes and static files.
- Customizing headers of `/api` routes through `gato.config.ts` (possible through `src/gato.next.ts` headers, D8).
- A `gato rename` command or changing `project.slug` (database names, compose files, job prefixes stay as created).
- Shipping a default GatoJS favicon or app icon set; `robots`, `sitemap` and web app manifest settings.
- Hash-based CSP (`experimental.sri`), CSP reporting endpoints hosted by GatoJS.
- Theme switching (dark mode toggle) or a language switcher; both can be contributed to the new slot later.

## Current state

| Claim                                                                                                                                                                                                                                                                                                       | Status   | Evidence or correction                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/gato.config.ts` is an optional project file created with `defineGatoConfig`; keys today: `timezone`, `logging.redactKeys`, `modules.<key>` (`enabled`, `nav`, `access`, `permissions`, `slots`, `schedules`, `emails`), `branding.logo`, `branding.email` (ADR-94)                                     | verified | `src/shared/lib/modules/gato-config.ts:56-106`; `.agents/skills/gato-extend/SKILL.md:14-36`; the GatoJS repository has no `src/gato.config.ts`                                                                                                                                                                    |
| The generator imports the project config only when the file exists, else `emptyGatoConfig`; the client registry derives `gatoBranding` from it                                                                                                                                                              | verified | `packages/gato-cli/src/generate/index.ts:31,141`; `registry.ts:48-51,103`; `src/modules.client.generated.ts` (`gatoBrandingOf(gatoConfig)`)                                                                                                                                                                       |
| Config problems are collected as `<path>: <problem>` and thrown as `GatoConfigError` when a registry is imported; a shipped architecture test runs the same check                                                                                                                                           | verified | `gato-config.ts:139-150,387-411,481-491`; `scripts/lib/architecture/gato-config-keys.ts`                                                                                                                                                                                                                          |
| `src/gato.config.ts` is imported by the worker and the client bundle, so it must stay plain data without Next or React imports                                                                                                                                                                              | verified | `server-registry.generated.ts` (`export { gatoConfig }`), `modules.client.generated.ts`; gato-extend skill line 36                                                                                                                                                                                                |
| The display name comes from `src/shared/config/project.ts`, a core file (`src/shared/**`) filled from `.gato/state.json` `project.name` by placeholder substitution at create time; editing it changes a hashed Gato file                                                                                   | verified | `gato/gato.json` `placeholders`, `placeholderFiles`; `gato/modules/core.json` `files` (`src/shared/**`); `packages/gato-cli/src/assemble/hash.ts:38-56`                                                                                                                                                           |
| The name is used for display in the root title, the sidebar heading, the welcome email, the mail layout and the default organization of `admin:create`; `slug` is used for infrastructure (job prefix, API key prefix, OTel service name)                                                                   | verified | `src/app/layout.tsx:7-9`; `src/shared/components/app-sidebar.tsx:65-68`; `src/shared/lib/mail/emails/welcome-set-password.tsx:13-24`; `scripts/lib/admin-create.ts:220`; `src/features/jobs/env.ts:66`; `src/features/api-keys/services/api-key-secret.ts:8`                                                      |
| App metadata is only `title: project.name`: no description, title template, icons, Open Graph or `metadataBase`; legal pages set a bare title                                                                                                                                                               | verified | `src/app/layout.tsx:7-14`; `src/app/[locale]/(legal)/terms/page.tsx:13-22`                                                                                                                                                                                                                                        |
| GatoJS ships no `public/` directory and no icon files; `APP_URL` is a core env variable                                                                                                                                                                                                                     | verified | `git ls-files public` and icon names: none; `Dockerfile:25` (`mkdir -p public`); `packages/env/src/core-env-schema.ts:85`                                                                                                                                                                                         |
| `/dashboard` is hard-coded in 6 places: `DEFAULT_NEXT_PATH` (sign-in fallback), `/` page, no-organization page, accept invitation, create organization, enter organization; impersonation pushes `/`                                                                                                        | verified | `src/shared/lib/auth/safe-next-path.ts:1`; `src/app/[locale]/page.tsx:9`; `no-organization/page.tsx:37`; `src/features/organizations/components/{accept-invitation-button.tsx:30,create-organization-form.tsx:46,enter-organization-list.tsx:30}`; `src/features/users/components/impersonate-user-dialog.tsx:73` |
| `dashboard` can be disabled (only `auth` and `organizations` cannot), which leaves every hard-coded redirect pointing at a disabled module                                                                                                                                                                  | verified | `gato-config.ts:131-134` (`UNDISABLEABLE_MODULES`); `src/features/dashboard/module.ts:14` (`routePrefixes`)                                                                                                                                                                                                       |
| Security headers are static, set in `next.config.ts` for every route; there is no CSP on pages; file responses of uploads and storage set `sandbox; default-src 'none'` themselves                                                                                                                          | verified | `next.config.ts:15-17`; `src/shared/lib/security-headers.ts`; `src/features/storage/services/download-headers.ts:27`; ADR-44                                                                                                                                                                                      |
| `next.config.ts` and `src/proxy.ts` are core files; the proxy is plain next-intl middleware with a constant matcher that skips `/api`, `_next`, `_vercel` and files                                                                                                                                         | verified | `gato/modules/core.json` `files`; `src/proxy.ts`; `src/__tests__/proxy-matcher.test.ts`                                                                                                                                                                                                                           |
| `next.config.ts` cannot load a module graph that uses the `@/` alias; relative imports work                                                                                                                                                                                                                 | verified | minimal project with Next 16.5.0 and Node 24: `loadConfig` failed with `Cannot find module './src/lib/helper'` for an `@/` import and passed with a relative one. The real `next.config.ts` imports only alias-free files                                                                                         |
| A header set by the proxy on a page response wins over the same header from `next.config` `headers()`; routes outside the matcher keep the `next.config` value                                                                                                                                              | verified | minimal Next 16.5.0 app, `next build` + `next start`: `X-Frame-Options` was `SAMEORIGIN` (proxy) on `/` and `DENY` (config) on `/api/x`                                                                                                                                                                           |
| The proxy runs on the Node.js runtime; the `matcher` must be a literal                                                                                                                                                                                                                                      | verified | `node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md:138,255-257`                                                                                                                                                                                                                             |
| A CSP nonce requires dynamic rendering: Next reads the nonce from the request's CSP header and adds it to its own framework scripts only; a project's `next/script` needs `nonce={nonce}`, read from the `x-nonce` request header with `headers()` in a Server Component; development needs `'unsafe-eval'` | verified | `node_modules/next/dist/docs/app/guides/content-security-policy.md:24-68,179-193,350-375,385-412`                                                                                                                                                                                                                 |
| GatoJS renders no inline `<script>`, no `next/script`, no third-party origin; the dev console uses a same-origin `EventSource` and is development-only                                                                                                                                                      | verified | `git grep "dangerouslySetInnerHTML\|next/script\|<script" src`: none outside tests; `src/features/devtools/client/stream-client.ts:163`                                                                                                                                                                           |
| The `legal` cookie consent only stores choices; a project loads its analytics behind `ConsentGate`                                                                                                                                                                                                          | verified | `src/features/legal/consent/consent-gate.tsx`; `src/features/legal/legal.config.ts` (`cookieCategories: []`)                                                                                                                                                                                                      |
| The font is Inter from two local files in core (`src/app/fonts/**`), applied as CSS variables on `<html>` by the root layout; `src/theme.css` (seed) documents overriding `--font-sans`                                                                                                                     | verified | `src/app/fonts/fonts.ts`; `src/app/layout.tsx:4,25`; `src/theme.css:18-23`                                                                                                                                                                                                                                        |
| `next/font` options must be literals at the call site, so a font cannot come from config data                                                                                                                                                                                                               | verified | SWC error text in `@next/swc-darwin-arm64`: "Font loader values must be explicitly written literals."                                                                                                                                                                                                             |
| `--font-mono` points at `--font-geist-mono`, which nothing defines                                                                                                                                                                                                                                          | verified | `src/app/globals.css:13`; no other match in `src/`                                                                                                                                                                                                                                                                |
| The user menu is a client popover in core with an email line, a hard-coded `/account` link and Logout; the only slot nearby is the server slot `app.sidebar.footer` under it                                                                                                                                | verified | `src/shared/components/app-sidebar.tsx:209-260`; `src/app/[locale]/(app)/layout.tsx` (`footer={<Slot id="app.sidebar.footer" />}`); `EXTENSION_POINTS.md` "Slots"                                                                                                                                                 |
| Core defines server slots only; client slots exist (`ClientSlotContextMap`, `ClientSlot`, `clientModuleSlots`)                                                                                                                                                                                              | verified | `src/shared/lib/modules/slots.ts:18-26,94-98`; `src/shared/components/client-slot.tsx:75`                                                                                                                                                                                                                         |
| Seed files are copied once and never updated; `gato update` adds a seed that a project lacks and leaves an existing one alone                                                                                                                                                                               | verified | `gato/gato.json` `seedFiles`; `packages/gato-cli/src/update/plan.ts:40-75`                                                                                                                                                                                                                                        |
| `create-gato-app` already asks for the display name                                                                                                                                                                                                                                                         | verified | `packages/create-gato-app/src/questions.ts:156`                                                                                                                                                                                                                                                                   |

## Decisions

Configuration errors are developer text in English, as in the existing `GatoConfigError`. No new GatoJS message is visible to app users except the user menu items, which come from each module's i18n (`pl` and `en`). Per-locale project text in `gato.config.ts` (`app.description`) is a record keyed by configured locales, validated like `branding.email.footer` (DX 3).

### D1. Which setting lives where?

Alternatives: (a) data in `src/gato.config.ts` (`app`, `security`), code in three seed files (`src/gato.next.ts`, `src/gato.proxy.ts`, `src/gato.fonts.ts`), the user menu as a slot; (b) everything in `src/gato.config.ts`, functions included; (c) a second data file for build-time settings (`gato.build.ts`).
Recommendation: (a). `gato.config.ts` is imported by the worker and the client bundle (Current state), so a proxy hook importing `next/server` or a `next.config` plugin cannot go there, and `next.config.ts` cannot load it anyway (`@/` imports). `next/font` needs literals in code. (c) splits data across two files with no gain, because the proxy can read `gato.config.ts` (D6, D7).
Decided by: owner, 2026-12-16 (as recommended)

### D2. How do the proxy and the root layout read `src/gato.config.ts`?

Alternatives: (a) make `src/gato.config.ts` a seed file holding `defineGatoConfig({})`, so core imports `@/gato.config` directly; `gato update` adds it to projects without one; the generator keeps its existence check; (b) a new generated `src/gato-config.generated.ts` that re-exports the project config or the empty one; (c) the proxy imports a generated registry.
Recommendation: (a). No generator change, a new project sees the file it is meant to edit, and an existing file is never touched (`plan.ts` treats a listed seed as unchanged). (c) pulls slot loaders and component overrides into the proxy bundle. `gato doctor --files` reports a missing `src/gato.config.ts` with the fix.
Decided by: owner, 2026-12-16 (as recommended)

### D3. App identity and metadata

Alternatives: (a) `app: { name?, description?, titleTemplate?, icons?: { icon?, apple? }, openGraph?: { image? } }`; the root layout switches to `generateMetadata` (locale-aware description, `title: { default: name, template }`, `metadataBase` from `APP_URL`); `titleTemplate` defaults to `"%s · <name>"`, so the terms page reads "Terms · Acme"; icon and image entries are `{ src, width, height, alt? }` with `src` a single-`/` path in `public/` or an `https://` URL; `description` is a string or a per-locale record; (b) Next file conventions (`src/app/icon.png`, `opengraph-image.png`); (c) metadata text as DX 2 message keys only.
Recommendation: (a). (b) puts project files in `src/app/*`, a core glob, where a later GatoJS icon would be an update conflict. (c) cannot hold icons; DX 2 overrides stay available for the shipped page titles. Validation: non-blank `name` up to 60 characters, `titleTemplate` contains `%s` exactly once, description up to 300 characters per locale, unknown locale keys rejected, positive integer sizes.
Decided by: owner, 2026-12-16 (as recommended)

### D4. Where does the display name come from?

Alternatives: (a) `app.name` in `gato.config.ts`, falling back to `project.name`; one `appName()` helper replaces the display uses (title, sidebar, welcome email, mail layout, `admin:create`); `slug` uses stay; (b) a `gato rename "<name>"` command that rewrites `state.project.name` and re-renders `src/shared/config/project.ts` with a new hash; (c) both.
Recommendation: (a). It needs no CLI change and lives with the rest of the identity. The legal templates are seed files that the project already owns, so they keep `project.name` and the project edits them.
Decided by: owner, 2026-12-16 (as recommended)

### D5. Home path

Alternatives: (a) `app.homePath`, default `"/dashboard"`; one `homePath()` helper replaces the 5 literal redirects and `DEFAULT_NEXT_PATH`; checks: a single leading `/`, no `//`, `\`, `?`, `#` or control characters, no `.` or `..` segment (`/dashboard/..` resolves to `/` and redirects in a loop), no leading configured locale segment (the router adds it), and the path falls under a `routePrefixes` entry of an enabled module; with `dashboard` disabled and no `homePath`, the error names both keys; (b) an env variable `HOME_PATH`; (c) a map per role.
Recommendation: (a). (b) cannot be checked against the module registry and can drift per deployment. (c) is a non-goal. `safeNextPath` keeps its rules and only changes its fallback.
Decided by: owner, 2026-12-16 (as recommended)

### D6. Security headers other than CSP

Alternatives: (a) the baseline stays in `next.config.ts` for every route; `security.headers` (`{ "X-Frame-Options": "SAMEORIGIN" }`) overrides values on page responses in the proxy, which wins (verified); names must be header tokens, values non-empty without CR or LF; `Content-Security-Policy*` (use `security.csp`) and `Set-Cookie` are rejected; no removal; (b) move all security headers into the proxy; (c) header changes only through `src/gato.next.ts`.
Recommendation: (a). (b) drops the headers from `/api` and static files, which the proxy does not see. (c) loses type checks and validation. `/api` headers change through `src/gato.next.ts` `headers()` (D8).
Decided by: owner, 2026-12-16 (as recommended)

### D7. Content Security Policy

Alternatives: (a) a GatoJS default policy with a per-request nonce, set by the proxy on page responses: `default-src 'self'; script-src 'self' 'nonce-<n>' 'strict-dynamic'` (plus `'unsafe-eval'` in development); `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:`; `font-src 'self'`; `connect-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`; the project sets `security.csp: { mode?: "enforce" | "report-only" | "off", directives?: { "<directive>": ["<source>", ...] }, reportUri? }`, where `directives` adds sources to a directive and never replaces the GatoJS ones; a fetch directive the default policy does not set (`media-src`, `frame-src`, `worker-src`, `manifest-src`) is first seeded with its effective fallback from the default policy (`'self'`), so adding `media-src https://cdn.example.com` keeps same-origin media working; (b) hash-based CSP with `experimental.sri`, keeping static pages; (c) `script-src 'unsafe-inline'` without a nonce; (d) no default, the project writes the whole policy string.
Recommendation: (a). It is the policy Next documents for the App Router; GatoJS loads nothing from other origins, so the default fits every shipped page and the dev console (same-origin stream). Styles keep `'unsafe-inline'` because UI libraries set inline `style` attributes. Pages become dynamically rendered; app pages already read the session, the cost falls on auth and legal pages. Uploads and storage keep their own sandbox CSP (route handlers outside the matcher). A project that loads analytics after `ConsentGate` renders `next/script` with `nonce={await getCspNonce()}` (a GatoJS helper reading the `x-nonce` request header in a Server Component) and adds the origins its scripts call under `directives`. Next does not add the nonce to project scripts by itself, and with `'strict-dynamic'` a host allowlist in `script-src` is ignored, so a project script without the nonce is blocked. Validation: known directive names only, sources without `;`, `,`, spaces or newlines, `'unsafe-inline'` and `'unsafe-eval'` rejected in `script-src`, `reportUri` an `https://` URL or a single-`/` path. (b) is experimental, (c) gives little protection, (d) breaks on every GatoJS change. Default mode: D13.
Decided by: owner, 2026-12-16 (as recommended)

### D8. `next.config` customization

Alternatives: (a) seed `src/gato.next.ts`: `export default function projectNextConfig(config: NextConfig, context: { phase: string }): NextConfig`, identity by default; `next.config.ts` applies it after the next-intl and dev console wrappers, then re-asserts what GatoJS needs (`output: "standalone"`, `serverExternalPackages` includes GatoJS's, GatoJS headers come before the project's in `headers()`) and throws a named error naming `src/gato.next.ts` when the project removed one; an ESLint rule forbids `@/` imports in that file; (b) a `next` data key in `gato.config.ts`; (c) eject `next.config.ts` (today).
Recommendation: (a). It covers plugins (`withSentryConfig`, bundle analyzer), `images.remotePatterns`, redirects and `/api` headers in one hook. (b) cannot be loaded by `next.config.ts` and cannot express plugins. The lint rule turns the verified alias failure into a clear message on all supported Node versions.
Decided by: owner, 2026-12-16 (as recommended)

### D9. Proxy hook

Alternatives: (a) seed `src/gato.proxy.ts` exporting `defineProxyHooks({ before?, after? })` (helper in `src/shared/lib/proxy/`); order: `before(request)` (a returned response ends the chain: maintenance page, IP block, custom redirect), next-intl, security headers and CSP (D6, D7), `after(request, response)`; the matcher stays GatoJS's literal; (b) an optional file detected by the generator; (c) `src/proxy.ts` becomes a seed the project owns.
Recommendation: (a), seed for the same reason as D2. (c) would freeze the i18n and CSP logic in every project. The hook sees page requests only (non-goal); route handlers keep their own guards. A hook error propagates (no silent catch).
Decided by: owner, 2026-12-16 (as recommended)

### D10. Font

Alternatives: (a) seed `src/gato.fonts.ts` exporting `fontVariables`, by default re-exported from `@/app/fonts/fonts` (Inter as today); the root layout imports `@/gato.fonts`; a project writes its own `next/font/local` or `next/font/google` call there and maps `--font-sans` (and `--font-mono`) in `src/theme.css`, as that file already documents; `--font-mono` defaults to a system monospace stack; (b) a `font: { family }` key in `gato.config.ts`; (c) CSS only.
Recommendation: (a). (b) is impossible because `next/font` needs literals. (c) can change the family but not load a file or stop the Inter preload. Because the default re-exports core, Inter updates still reach projects that keep it.
Decided by: owner, 2026-12-16 (as recommended)

### D11. User menu

Alternatives: (a) a core client slot `app.user-menu` (`kind: "client"`, context `{ closeMenu: () => void }`) rendered in the popover between the email line and Logout, filtered by the viewer's roles like other slots; the Account link becomes the `account` module's contribution, so disabling `account` removes it; reorder and removal through `modules.<module>.slots`; (b) declarative `userMenu` links in `defineModule`, like `nav`; (c) a server slot passed as a prop, like `app.sidebar.footer`.
Recommendation: (a). It takes links and interactive items (a later language or theme switcher), and fixes the hard-coded `/account` link. (b) cannot hold interactive items. (c) renders server components inside a client popover that they cannot close.
Decided by: owner, 2026-12-16 (as recommended)

### D12. Wizard, docs and versions

Alternatives: (a) `create-gato-app` asks nothing new (the display name is already asked and everything else has a default); docs: new ADR 99 ("project settings live in `gato.config.ts`, code hooks in seed files"), `gato-extend` skill rows, an AGENTS.md task router row, `gato/gato.json` `seedFiles` (four files), release note on the CSP and the user menu; gatojs-docs: a project configuration page and a security headers guide; (b) wizard questions for description, home path and CSP mode.
Recommendation: (a). Defaults work and every setting is one edit away. Versions: core minor, the next free one after DX 3 merges (0.73.0 if DX 3 takes 0.72.0); `account` is part of core, so no module bump; `gato-cli` and `create-gato-app` unchanged (seeds are read from `gato/gato.json`, no state or generator change), no `gatoFormat` bump (additive keys and slot).
Decided by: owner, 2026-12-16 (as recommended)

### D13. Is the CSP enforced by default?

Alternatives: (a) enforce by default for new and existing projects; (b) report-only by default; (c) off by default.
Recommendation: (a). GatoJS loads nothing from other origins, so only projects that added third-party scripts must add origins; the release note lists what to do: pass `nonce={await getCspNonce()}` to every project `next/script` (an origin in `script-src` alone does not help under `'strict-dynamic'`), and add the origins analytics call under `connect-src` and `img-src`.
Decided by: owner, 2026-12-16 (open question 1)

### D14. Where does the display name live?

Alternatives: (a) `app.name` in `gato.config.ts`, the creation-time name as fallback, no CLI change; (b) a `gato rename` command; (c) both.
Recommendation: (a), as in D4.
Decided by: owner, 2026-12-16 (open question 2)

### D15. Does the Account link move into the user menu slot?

Alternatives: (a) yes, as a contribution of the `account` module to `app.user-menu`; (b) keep it hard-coded next to the slot.
Recommendation: (a), as in D11.
Decided by: owner, 2026-12-16 (open question 3)

### D16. Do header overrides cover `/api`?

Alternatives: (a) pages only; `/api` headers through `src/gato.next.ts`; (b) also `/api` from `next.config.ts`.
Recommendation: (a), as in D6.
Decided by: owner, 2026-12-16 (open question 4)

### Phases (for the plan)

1. Config shape and validation: `app`, `security` types and problems in `gato-config.ts`, `gato.config.ts` as a seed (D2, D3, D5 to D7 checks).
2. Identity and home path: `generateMetadata`, `appName()`, `homePath()` at all sites.
3. Proxy: hook seed, header overrides, CSP with nonce; e2e asserts no CSP violation on the main pages in both projects.
4. `next.config` hook with invariants and lint rule; font seed and `--font-mono` fix.
5. User menu slot and the `account` contribution.
6. Docs, ADR, skills, release note; gatojs-docs pages.

## Open questions

None. All four questions were answered on 2026-12-16 and moved to D13 to D16.
