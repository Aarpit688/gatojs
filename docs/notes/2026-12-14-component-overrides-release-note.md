# Release note: component overrides in a client-only file (squash body for `fix(modules)`)

GatoJS releases are cut by semantic-release from the squash commits (ADR-54), so this text is the body of the squash merge of `fix/worker-graph-component-overrides` and the source for the GitHub release. See ADR-95.

## What changed

- A component handle choice (`replace`, `wrap`, `module`, `null`) now lives in the optional `src/gato.components.ts`, keyed by handle id, written with `defineGatoComponents`. Only the client registry imports it, so a lazy `import()` of a client component no longer reaches the worker graph or the worker bundle.
- `modules.<key>.components` in `src/gato.config.ts` is rejected: a type error in `defineGatoConfig` and a `GatoConfigError` at boot, naming `src/gato.components.ts`.
- `gato generate` detects the file and wires it into `modules.client.generated.ts`; it never creates it. The conflict message now says `choose one in src/gato.components.ts`, and problem paths read `components.<handle>`.
- `modules.<key>.emails` stays in `gato.config.ts`.

## Upgrade

1. Cut every `modules.<key>.components.<handle>` entry out of `src/gato.config.ts`.
2. Create `src/gato.components.ts`:

```ts
import { defineGatoComponents } from "@/shared/lib/modules/component-overrides";

export default defineGatoComponents({
  "users.invite-dialog": { wrap: () => import("@/components/project/invite-dialog-wrapper") },
});
```

3. Run `npm run gato -- generate`.

Projects without component overrides need no change.

## Follow-ups

- `bundle-check.ts` `moduleFileOf` names the `.tsx` itself when no feature file is on the trail, so the worker-build message hides the `gato.config.ts` chain.
- Docs site (`gatojs-docs`): component overrides page.
