# Vitest environment and import cost: plan

Base: `origin/main` at `a3c9ecb6`, Vitest 4.1.12, 10-core Apple machine. Task mode: strict (`gato/gato.json`). Follows the CI speed-up of #374 and #375 (GatoJS workflow about 65 to 14 minutes; Generate + verify 9.8 minutes).

## Goal

Cut the time `npm test` (inside `npm run verify`, job `verify` in `.github/workflows/ci.yml`) spends creating jsdom for files that never touch a DOM, without breaking the tests that ship into generated projects, Stryker, or `scripts/mutation-task.ts`.

## Measurements

Baseline, `npx vitest run` on a clean tree (all numbers local, 10 cores, one run each unless noted):

| Item | Value |
| --- | --- |
| Test files / tests | 791 / 16551 (768 in project `app`, 23 in `packages`; `gato-cli` has its own config) |
| Wall time | 135 s (dot reporter), 160 s (json reporter) |
| Vitest summary | transform 33 s, setup 77 s, import 311 s, tests 352 s, environment 352 s (all summed over workers) |
| Import total (self / total) | 350 s / 1148 s over 17496 imports (`experimental.importDurations`) |

How the environment is chosen: `vitest.config.ts` has two projects. `app` sets `environment: "jsdom"` for everything under `src/`, `scripts/`, `e2e/`; `packages` is `node`. 332 of the 768 `app` files already opt out with `// @vitest-environment node`. `packages/gato-cli/vitest.config.ts` is `node`. No file declares `jsdom` (it is the default). `vitest.setup.ts` imports `@testing-library/jest-dom/vitest` in every environment.

Classification of the 768 `app` files (grep heuristic on `@testing-library`, `renderHook`, `react-dom`, `from "react"`, `render(`, `document.`, `window.`, `userEvent`, `screen.`, then checked by running them):

| Group | Files | Summed duration |
| --- | --- | --- |
| Declare `node` already | 332 | 209 s |
| jsdom by default, heuristic says DOM | 168 | 97 s |
| jsdom by default, heuristic says no DOM | 268 | 29 s (but about 211 s of "environment" time) |

Proof that the 268 do not need jsdom: a throwaway config with `environment: "node"` ran them with 1 failure (`src/features/devtools/client/__tests__/clear-entries.test.ts` uses `window`; the other failing file in that run was a `packages/` test matched by the path filter, unrelated). Same files, same machine, two runs each:

| Environment | Wall | environment (summed) |
| --- | --- | --- |
| jsdom | 47 s | 211 s |
| node | 24.5 s | 0.02 s |

Convention experiment (throwaway config, nothing committed): project `dom` = `src/**/*.test.tsx` on jsdom, project `node` = `src/**/*.test.ts`, `scripts/**`, `e2e/**` on node. Result: 760 of 768 files pass, wall 102 s (was 135 s), environment 124 s (was 352 s). The 8 failures are `.ts` tests that touch `window`/`localStorage`/`document` and need the jsdom directive:

- `src/features/devtools/client/__tests__/{clear-entries,outline-children,outline,popout-channel-sink,settings-store,window-sink}.test.ts`
- `src/features/devtools/contracts/__tests__/storage.test.ts`
- `src/features/legal/consent/__tests__/consent-store.test.ts`

Top import offenders (from `importDurations`, per test file, cold):

| Module | Cost | Reached through |
| --- | --- | --- |
| `src/server-registry.generated.ts` | 1.3 to 2.1 s | `src/env.ts`, `src/shared/lib/audit.ts`, `src/modules.generated.ts`, devtools `snapshot.ts`, jobs runtime; nearly every service test |
| `src/shared/lib/auth/index.ts` (better-auth) | 1.5 to 2.4 s | about 20 auth tests, `org-context.ts` |
| `node_modules/date-fns/locale.js` | 1.39 s self | `src/features/users/components/users-manager.tsx` (`import { pl, enUS } from "date-fns/locale"`); every users-manager and user-account-columns test pays it |
| `src/modules.generated.ts` | 1.4 s | devtools snapshot tests |
| `src/features/audit-logs/components/audit-trail.tsx` | 2.1 s | via `org-context.ts` and the registry |

Lucide: only 23 `.tsx` files import `lucide-react`; it did not appear in the top 60. Prisma client, next-intl and react-email did not appear either.

Pool experiments (same two-project config): `pool: "threads"` gave 99 s vs 102 s (noise; no gain). `isolate: false` gave 66 s but 179 files and 1622 tests failed (module and mock state leak); rejected.

Slowest files by wall time are script tests that spawn processes (`scripts/__tests__/mutation-task-script.test.ts` 41 s, `task-guard-script.test.ts` 19 s, `scripts/gato/__tests__/ci-docs-only.test.ts` 15 s, `extension-points-exist.test.ts` 15 s, `run-manifest-sync.test.ts` 13 s, `auth-config.test.ts` 13 s). They set the lower bound of the wall time, not the environment.

## Options

| # | Option | Expected saving | Verdict |
| --- | --- | --- | --- |
| A | Default `node`; jsdom only for `*.test.tsx` through projects, plus a `// @vitest-environment jsdom` directive in the 8 `.ts` files above | local wall 135 to 102 s (-33 s, -24%); summed environment 352 to 124 s. On a 4-core runner the 228 s of summed saving is about 55 s of wall; on 2 cores about 110 s | Recommended |
| B | `happy-dom` instead of jsdom | at most a share of the remaining 124 s; adds a dependency (not installed), behaviour differences (`user-event`, `Intl`, `URL`) across 168 DOM files | Not now; revisit only if A leaves environment time significant |
| C | Pool `threads`, `isolate: false` | threads: none; isolate false: breaks 179 files | Rejected |
| D | `deps.optimizer` / `server.deps.inline` | Not measured; vite-node transform is only 33 s summed, import cost is in project modules, not dependencies | Rejected without a spike |
| E | Fix barrel imports: `date-fns/locale` to `date-fns/locale/pl` and `date-fns/locale/en-US` in `users-manager.tsx` | 1.39 s per file, 9 or more files, about 12 s summed (1 s wall) | Do, small, separate commit (touches a Gato file: `eject` or an upstream PR) |
| F | Make `src/env.ts` not pull `server-registry.generated.ts` eagerly (lazy registry read) | up to 1.4 s on most of the 400 service tests, plausibly 100 to 300 s summed; risky (registry cycle noted in the mail plan, worker-safety rule) | Separate spike, not part of this task |

## Recommended changes

1. `vitest.config.ts`: replace project `app` by two projects sharing the exclusions: `app-dom` (`environment: "jsdom"`, `include: ["src/**/*.test.tsx"]`) and `app` (`environment: "node"`, `include: ["src/**/*.test.ts", "scripts/**/*.test.ts", "e2e/**/*.test.ts"]`). Keep `packages` as it is. The two include sets must be disjoint (a file matching both would run twice).
2. Add `// @vitest-environment jsdom` to the 8 `.ts` tests listed above. A test-writer round is needed: tests are read-only for implementers.
3. Remove the now redundant `// @vitest-environment node` from `.ts` files (about 318) in a separate mechanical commit; keep it in the 14 `.tsx` files that render on the server (`renderToStaticMarkup`, devtools `*-server.test.tsx`, `gato-devtools/__tests__/page.test.tsx`, `console-slot.test.tsx`), which would otherwise get jsdom.
4. Architecture test `src/__tests__/architecture/vitest-environment-rule.test.ts` pins the rule (see Behaviors).
5. Optional follow-up E (date-fns locale), separate PR.

Compatibility:

- Shipped config: `vitest.config.ts` and `src/__tests__/vitest-setup.test.ts` are Gato files (`.gato/state.json`). A core release carries the change; a project that ejected the config keeps its own and the architecture test must tolerate that (it reads the config the project has, see Behaviors 6).
- `vitest.setup.ts` stays as is: `@testing-library/jest-dom/vitest` only extends `expect` and is safe under `node`.
- Stryker and `scripts/mutation-task.ts`: `relatedVitestConfigSource` imports the root config and intersects each project's `include` patterns with the related test files using `matchesGlob`, dropping projects with no match. With extension-based include patterns this keeps working (a `.tsx` file matches only `app-dom`). `stryker.config.json` runs the default `vitest.config.ts` through the vitest runner with `pool: "forks"`; nothing else to change. `packages/gato-cli/vitest.config.ts` is untouched.
- `npm run test:mutation:task` must be dry-run once after the change (one file, `--checkers typescript`), not a Stryker full run.

## Behaviors

Literal checks for `test-writer`:

1. Running `npx vitest run src/features/users/components/__tests__/user-status-badge.test.tsx` passes, and a probe test file `x.test.tsx` with `expect(typeof document).toBe("object")` passes (jsdom).
2. A probe `x.test.ts` (no directive) with `expect(typeof document).toBe("undefined")` and `expect(typeof window).toBe("undefined")` passes (node).
3. A `.ts` file with `// @vitest-environment jsdom` has `typeof window === "object"`.
4. A `.tsx` file with `// @vitest-environment node` has `typeof document === "undefined"` (directive beats the project).
5. `npx vitest run --reporter=dot` prints `Test Files  791 passed (791)` and `Tests  16551 passed (16551)` (counts at the base; they change only with other work) and the summed `environment` figure is under 150 s locally.
6. Architecture test, over every `*.test.ts` and `*.test.tsx` under `src/`, `scripts/`, `e2e/`: a test whose project environment is node (a `.ts` file without a jsdom directive, or any file with `// @vitest-environment node`) must not match `/@testing-library\/(react|user-event|dom)|\brenderHook\(|\bdocument\.|\bwindow\./`; a `.ts` file that does match must contain `// @vitest-environment jsdom`. A `.tsx` file that renders (`render(` from Testing Library) must not carry `@vitest-environment node`. The test reads the include patterns from the config it finds, so a project with an ejected config still passes when its config declares the same projects, and fails with a clear message otherwise.
7. `relatedVitestConfigSource(importPath, ["src/a/b.test.tsx"])` evaluated against the new config yields only the `app-dom` project with that file; with `["src/a/b.test.ts"]` only `app` (extends the existing `scripts/lib/__tests__/mutation-task.test.ts`, literal expectations).
8. `src/features/devtools/client/__tests__/clear-entries.test.ts` fails when its jsdom directive is removed with `ReferenceError: window is not defined`, and passes with it.

## Gates

- `npm run lint`, `npm run typecheck`, `npm test` (the new baseline wall time recorded in the PR), `npm run verify`.
- `npm run gato -- doctor --files` after the config edit: the config is a Gato file, use the upstream release path in GatoJS (this repository) and check that Assemble fixtures (parallel job from #374) still pass.
- `npm run test:mutation:task -- scripts/lib/mutation-task.ts` only if that file changes; otherwise a single dry run of `npm run test:mutation:task -- src/shared/lib/auth/org-context.ts --checkers typescript` to prove the related config still resolves projects. No full Stryker run.
- CI: compare the `verify` job time before and after on the PR (baseline 9.8 min). Expected 8.8 to 9.3 min on a 4-core runner. Say so honestly if the gain is below one minute.
- Task mode strict: reviewer runs mutations on the architecture rule's helper only if it lives in a `.ts` under `scripts/lib/` or `src/shared/lib/`; a rule written inside a test file needs no mutation run.

## Risks

- A `.ts` test that needs DOM globals only indirectly (through a helper that touches `window`) fails only at run time, in projects that add their own tests. The architecture rule catches direct use only; the failure message of node tests ("window is not defined") is clear and the fix is one directive. Document it in the testing guide (docs.gatojs.com, guides/testing) as part of the release note.
- Projects that ejected `vitest.config.ts` keep the old default; the new architecture test must not fail on them for the wrong reason (Behaviors 6).
- A `.tsx` helper test that renders nothing but sits in `.tsx` pays jsdom for no reason. Accepted; the naming convention is simple and enforced by the architecture test only in the direction that breaks.
- `jest-dom` matchers are imported under node too; harmless, but an `expect(...).toBeInTheDocument()` in a node file fails with a clear error.
- The saving shrinks on CI if runner cores are fewer than expected; the large fixed costs left are process-spawning script tests (41 s, 19 s, 15 s) and the registry import (option F).
- Measured on one machine, one run per cell except the 268-file comparison (two runs each, identical to 0.5 s). Treat the wall-time figures as estimates.

## Decisions for the owner

1. Convention: extension-based (`.tsx` is jsdom, `.ts` is node) versus an explicit `// @vitest-environment jsdom` in all 168 DOM files and node as the plain default. Recommended: extension-based, 8 directives, no mass edit.
2. Mass removal of the redundant `// @vitest-environment node` in about 318 `.ts` files: yes (cleaner) or leave (no churn).
3. Spike option F (lazy server registry in `src/env.ts`) as the next lever after A; it is the largest remaining import cost but touches core wiring.
4. Whether option E (`date-fns` locale subpaths) goes in this PR or its own.

## Owner decisions (2026-12-14)

1. Option A, by extension: `.test.tsx` on jsdom, `.test.ts` on node; the 8 DOM `.ts` tests declare `// @vitest-environment jsdom`; an architecture test pins the rule.
2. Existing `// @vitest-environment node` lines stay; removal is a later cleanup.
3. This pull request covers only the environment split. The `date-fns` locale import gets its own small pull request next; the lazy server registry gets a spike with a plan first.
