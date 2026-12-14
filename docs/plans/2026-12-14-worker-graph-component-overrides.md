# Component overrides off the worker graph: plan

ClickUp: 1k61qura0da. Risk R4 of [`2026-12-14-mail-api-stage-2.md`](2026-12-14-mail-api-stage-2.md). Base: `main` at `93eaaf67` (release 0.110.0, `packages/gato-cli` 0.29.0). Task mode: strict (`gato/gato.json`). One task, branch `fix/worker-graph-component-overrides` into `main`.

## Goal

A project can replace or wrap a component handle with a lazy `import()` of a client `.tsx` and still pass the worker graph test and `npm run worker:build`, without weakening either guard for imports the worker really runs. Email template overrides (`modules.<key>.emails`), which the worker does run, keep working as they do today.

## Reproduction (main at `93eaaf67`)

Scratch `src/gato.config.ts`:

```ts
export default defineGatoConfig({
  modules: { users: { components: { "users.invite-dialog": {
    wrap: () => import("@/components/project/invite-dialog-wrapper"),
  } } } },
});
```

`src/components/project/invite-dialog-wrapper.tsx` is a `"use client"` component using `useState`. After `npm run gato -- generate`:

- `npx vitest run src/__tests__/architecture/worker-graph-stays-next-free.test.ts`: "finds no violation in the repository" fails with 8 lines, e.g.
  `src/server-registry.generated.ts reaches src/components/project/invite-dialog-wrapper.tsx via src/server-registry.generated.ts → src/gato.config.ts` and
  `src/features/users/subscribers.ts reaches src/components/project/invite-dialog-wrapper.tsx via src/features/users/subscribers.ts → src/shared/lib/events/index.ts → src/shared/lib/events/emit-event.ts → src/server-registry.generated.ts → src/gato.config.ts`.
- `npm run worker:build`: exit 1,
  `worker bundle: src/components/project/invite-dialog-wrapper.tsx imports a "use client" file` and `... imports React via react`.

Control: the same config with only `emails: { "users.welcome": { replace: () => import("@/features/users/emails/impersonation-notice") } }` passes both (74/74, bundle 16.8 MB). An email override pointing at a `.tsx` outside the email directories fails, correctly: the worker renders it.

## Root cause

`src/gato.config.ts` is one module with two audiences. The generator imports it (`import gatoConfig from "@/gato.config"`) into all registries: `modules.data.generated.ts` and `server-registry.generated.ts` (both on the worker graph: `main.ts`, subscribers, jobs, `emit-event.ts`, `enqueue-job.ts`, `audit.ts`, `setup.ts` reach them) and `modules.client.generated.ts`. Only `modules.client.generated.ts` reads `modules.<key>.components` (`componentOverrideRegistry`, consumed by `src/shared/lib/modules/overridable.tsx`). The loaders are literal `import()` calls, and both guards follow literal dynamic imports on purpose: esbuild inlines them into the single-file worker bundle, and `scripts/lib/architecture/worker-graph.ts` mirrors that ("flags a literal dynamic import of a .tsx file"). So the worker bundles a client component it never calls. `docs/19b-jobs-module-usage.md` item 6 already states the rule ("never reach a `.tsx` from a list the server registry exports") but `gato.config.ts` itself breaks it.

## Fix (recommended): a client-only `src/gato.components.ts`

Move component-handle choices out of `gato.config.ts` into a new optional project file `src/gato.components.ts`, imported only by `modules.client.generated.ts`. This mirrors the module split that already exists: `module.ts` (worker root) versus `components.ts` (client only). The worker graph and the bundle stay honest with no special case in either guard.

```ts
import { defineGatoComponents } from "@/shared/lib/modules/component-overrides";

export default defineGatoComponents({
  "users.invite-dialog": { wrap: () => import("@/components/project/invite-dialog-wrapper") },
});
```

Keys are handle ids (already globally unique and prefixed with the owner module), values the existing `GatoComponentOverride | null` (`replace`, `wrap`, `module`, or `null`).

### Alternatives considered

| Option | Verdict |
| --- | --- |
| Worker-only esbuild plugin that stubs `import()` targets from `gato.config.ts` outside the email directories, plus the same exemption in `worker-graph.ts` | Zero DX change, but both guards gain a special case keyed on one file; an email override stored outside the email directories would then be stubbed and fail at send time instead of at build time. A fallback if the owner rejects the new file. |
| Lexical exemption: skip `import()` calls inside a `components` property of `gato.config.ts` (AST) in the checker and rewrite them in an esbuild `onLoad` | Works only for inline literals; a loader held in a variable or spread breaks it; source rewriting in the worker build is fragile. Rejected. |
| Generator emits a worker-safe projection of the config | Needs the generator to evaluate the config and re-emit email loaders by specifier, which functions do not expose. Rejected. |
| Checker ignores lazy imports | esbuild still bundles them, and it weakens the guard for real lazy imports in subscribers. Rejected. |
| Docs only: use `{ module: "<project module>" }` and keep the loader in a project module's `components.ts` | Already works today, so it is the workaround until this ships; too indirect as the only way. |

## Seams

- `src/shared/lib/modules/component-overrides.ts` (Gato file): `export type GatoComponents = CatalogKeyedMap<ComponentHandle, GatoComponentOverride | null>`-style type (`Partial<Record<ComponentHandle, …>>`, `Record<string, never>` with no handles); `defineGatoComponents(components: ProjectGatoComponents): GatoComponents`; `componentOverrideRegistry(entries, config, components: GatoComponents = {})` and `componentConfigProblems(entries, config, components = {})` read overrides from `components` (owner = the declared handle's owner) instead of `config.modules.<owner>.components`; `CONFIG_OVERRIDE_SOURCE` becomes `"src/gato.components.ts"`; problem paths become `components.<handle>`; the conflict text says `choose one in src/gato.components.ts`.
- `src/shared/lib/modules/gato-config.ts` (Gato file): `ProjectGatoModuleConfig` omits `components`; `moduleProblems` adds `modules.<key>.components: component overrides belong in src/gato.components.ts, not src/gato.config.ts` when the key is present (catches a stale config or a cast at boot, since `applyGatoConfig` throws).
- `packages/gato-cli/src/generate/registry.ts`, `index.ts`: option `hasGatoComponents` (file `src/gato.components.ts` exists); only the client file gets `import gatoComponents from "@/gato.components";` and passes it as the third argument of `componentOverrideRegistry`. Server, data, `modules.generated.ts` and devtools files never import it.
- `scripts/lib/architecture/gato-config-keys.ts`: `findGatoConfigKeyProblems` loads `src/gato.components.ts` when present and passes it to `componentConfigProblems` (also when `gato.config.ts` is absent).
- `scripts/lib/architecture/client-imports.ts`: `src/gato.components.ts` joins `CLIENT_ENTRY_FILES`.
- `scripts/lib/architecture/worker-graph.ts`: no change.
- `packages/gato-cli/src/generate/extension-points.ts`: the components heading text becomes "Replace or wrap from `components.ts` or in `src/gato.components.ts`." (regenerate `EXTENSION_POINTS.md`, update the fixture expectation in `extension-points.test.ts`).
- Docs: `docs/19b-jobs-module-usage.md` item 6; `.agents/skills/gato-extend/SKILL.md` rows 18, 33, 41; an ADR "component overrides live in a client-only project file"; release note with the migration (cut `modules.<key>.components.<handle>` entries into `src/gato.components.ts` keyed by handle, run `npm run gato -- generate`).
- Versions: core minor, `packages/gato-cli` minor (0.30.0), `gatoFormat` unchanged unless the generator output format requires it.

## Behaviors

Worker graph (`findWorkerGraphViolations` on a temp tree):

1. Tree: `src/server-registry.generated.ts` = `import gatoConfig from "@/gato.config";\nexport { gatoConfig };`, `src/gato.config.ts` = `export default {};`, `src/modules.client.generated.ts` = `import gatoComponents from "@/gato.components";\nexport { gatoComponents };`, `src/gato.components.ts` = `export default { "users.invite-dialog": { wrap: () => import("./components/project/wrapper") } };`, `src/components/project/wrapper.tsx` = `"use client";\nimport { useState } from "react";\nexport default useState;` -> `[]`.
2. Same tree but the loader sits in `src/gato.config.ts` (`export default { modules: { users: { components: { "users.invite-dialog": { wrap: () => import("./components/project/wrapper") } } } } };`) -> `["src/server-registry.generated.ts reaches src/components/project/wrapper.tsx via src/server-registry.generated.ts → src/gato.config.ts"]` (guard unchanged).

Generator (`renderRegistry`):

3. `{ hasGatoConfig: true, hasGatoComponents: true }` with the users module -> the client file contains `import gatoComponents from "@/gato.components";` and `export const clientComponentOverrides = componentOverrideRegistry([{ module: "users", value: usersComponents }], gatoConfig, gatoComponents);`.
4. Same options -> the server registry, data, `modules.generated.ts` and devtools outputs do not contain the string `@/gato.components`.
5. `{ hasGatoConfig: true, hasGatoComponents: false }` -> the client line is `export const clientComponentOverrides = componentOverrideRegistry([{ module: "users", value: usersComponents }], gatoConfig);` and no `@/gato.components` import.
6. `generate` on a fixture project with `src/gato.components.ts` -> `modules.client.generated.ts` imports it; on a fixture without it -> it does not.

Registry and validation (`component-overrides.ts`, entries: module `users` declaring `users.invite-dialog`):

7. `componentOverrideRegistry(entries, {}, { "users.invite-dialog": { wrap: loader } })` -> `get("users.invite-dialog")` is `{ handle: "users.invite-dialog", mode: "wrap", component: loader, source: "src/gato.components.ts" }`.
8. `componentOverrideRegistry(entries, {}, { "users.invite-dialog": null })` with a module override of the handle -> `get("users.invite-dialog")` is `undefined`.
9. `componentOverrideRegistry(entries, { modules: { users: { enabled: false } } }, {})` behaves as today for disabled modules (the config still decides which modules are enabled): an override from a disabled module is not registered.
10. `componentConfigProblems(entries, {}, { "users.unknown": { wrap: loader } })` -> `["components.users.unknown: unknown component handle: users.unknown"]`.
11. `componentConfigProblems(entries, {}, { "users.invite-dialog": { replace: "x" } })` -> `["components.users.invite-dialog.replace: must be a lazy import, () => import(\"…\")"]`.
12. `componentConfigProblems(entries, {}, { "users.invite-dialog": { replace: loader, wrap: loader } })` -> `["components.users.invite-dialog: set exactly one of replace, wrap or module, or null"]`.
13. `componentConfigProblems(entries, {}, { "users.invite-dialog": { module: "crm" } })` with no `crm` override -> `["components.users.invite-dialog.module: crm has no enabled override of users.invite-dialog"]`.
14. Two enabled modules `crm` and `sales` override `users.invite-dialog`, components `{}` -> the registry throws a `ComponentOverrideError` whose message contains `users.invite-dialog is overridden by both crm and sales; choose one in src/gato.components.ts`; with components `{ "users.invite-dialog": { module: "crm" } }` -> no throw and `get("users.invite-dialog").source` is `"crm"`.

Config (`gato-config.ts`):

15. `gatoConfigProblems([usersModule], { modules: { users: { components: { "users.invite-dialog": null } } } })` -> contains `"modules.users.components: component overrides belong in src/gato.components.ts, not src/gato.config.ts"`.
16. `applyGatoConfig([usersModule], same config)` throws `GatoConfigError` with that problem in `problems`.
17. `gatoConfigProblems([usersModule], { modules: { users: { emails: {} } } })` -> `[]` (emails stay in `gato.config.ts`).

Checks:

18. `findGatoConfigKeyProblems(root)` with `src/gato.components.ts` = `export default { "users.unknown": { wrap: () => import("./x") } };`, no `src/gato.config.ts`, and the users feature -> `["components.users.unknown: unknown component handle: users.unknown"]`.
19. `findGatoConfigKeyProblems(root)` with neither file -> `[]`.
20. Client-bundle check: `src/gato.components.ts` importing `@/shared/lib/prisma` -> reported as `"src/gato.components.ts: @/shared/lib/prisma"`.

Types (type test with `@ts-expect-error`):

21. `defineGatoConfig({ modules: { users: { components: {} } } })` is a type error.
22. `defineGatoComponents({ "users.nope": null })` is a type error; `defineGatoComponents({ "users.invite-dialog": null })` compiles.

End to end (gate, run by hand in the task worktree and reverted): the reproduction above moved into `src/gato.components.ts` -> the worker-graph test passes and `npm run worker:build` exits 0; the invite dialog still renders wrapped in `npm run dev` (or the existing component-override e2e, if any, passes).

## Mutations to kill

- Generator imports `@/gato.components` into the server or data registry -> behaviors 1, 4.
- Generator drops the third argument or imports the file when absent -> behaviors 3, 5, 6.
- Registry keeps reading `config.modules.<owner>.components` or ignores `components` -> behaviors 7, 8, 14.
- `null` in components treated as "not set" -> behavior 8.
- Validation path prefix or a single problem branch removed -> behaviors 10 to 13.
- `source` left as `src/gato.config.ts` -> behavior 7.
- The stale-`components` problem removed or emitted for other keys -> behaviors 15 to 17.
- `findGatoConfigKeyProblems` returning early when `gato.config.ts` is absent -> behavior 18.
- `src/gato.components.ts` missing from `CLIENT_ENTRY_FILES` -> behavior 20.

Critical files: none on the `critical` list; the reviewer runs `npm run test:mutation:task -- src/shared/lib/modules/component-overrides.ts,src/shared/lib/modules/gato-config.ts,packages/gato-cli/src/generate/registry.ts,scripts/lib/architecture/gato-config-keys.ts,scripts/lib/architecture/client-imports.ts`.

## Gates

`npm run verify`; `npm run verify:modules` (worker build and check); `npm run gato -- generate` leaves no diff; the end-to-end check above; `gato-code-review`. No integration or security review needed (no data path, no auth).

## Owner decisions

1. [decided 2026-12-14] Move component overrides to the client-only `src/gato.components.ts` (0.x minor with a migration note); the esbuild-stub fallback is rejected.
2. [decided 2026-12-14] The file is keyed by handle id: `defineGatoComponents({ "users.invite-dialog": { wrap: () => import(...) } })`.
3. Optional follow-up, not in this task: `bundle-check.ts` `moduleFileOf` names the `.tsx` itself as the module file when no feature file is on the trail, so the worker-build message hides the `gato.config.ts` chain.
