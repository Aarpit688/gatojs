# ADR-95: Component overrides live in a client-only project file

**Status:** Accepted
**Date:** 2026-12-14
**Decided by:** an agent with Patryk Omiotek (plan `docs/plans/2026-12-14-worker-graph-component-overrides.md`, decisions 1 and 2)

## Context

`src/gato.config.ts` held `modules.<key>.components`, and the generator imported it into every registry, including the server and data registries that the worker reaches. A component override is a literal `import()` of a client `.tsx`; the worker graph test and the worker bundle follow literal dynamic imports, so a project that wrapped a component failed `npm run worker:build` and the worker graph test.

## Decision

- Component handle choices move to the optional `src/gato.components.ts`: `export default defineGatoComponents({ "users.invite-dialog": { wrap: () => import("...") } })`, keyed by handle id, values `replace`, `wrap`, `module` or `null`.
- Only `modules.client.generated.ts` imports it, as the third argument of `componentOverrideRegistry`. `gato generate` never creates the file.
- `modules.<key>.components` in `gato.config.ts` is now a config error (and a type error in `defineGatoConfig`) that names the new file.
- The file is a client entry for the client-import check. Neither the worker graph test nor the worker bundle check gets an exception.

## Rejected alternatives

- A worker-only esbuild stub of `import()` targets in `gato.config.ts` with the same exemption in the graph test: two special cases keyed on one file, and an email override outside the email directories would fail at send time.
- Skipping lazy imports in the graph checker: weakens the guard for real lazy imports in subscribers.
- A generated worker-safe projection of the config: functions do not expose their import specifiers.

## Consequences

- A project that overrides components moves its entries once (release note); a stale `modules.<key>.components` fails at boot with a message naming the file.
- The server and worker graphs stay honest with no special case in either guard.
- `modules.<key>.emails` stays in `gato.config.ts` because the worker renders those templates.

## Enforcement

`src/shared/lib/modules/__tests__/component-overrides.test.ts`, `gato-config-types.test.ts`, `src/__tests__/architecture/worker-graph-stays-next-free.test.ts`, `gato-config-keys-exist.test.ts`, `client-bundles-stay-server-free.test.ts`, `scripts/lib/architecture/__tests__/bundle-check-component-overrides.test.ts` and the generator tests under `packages/gato-cli/src/generate/__tests__/`.
