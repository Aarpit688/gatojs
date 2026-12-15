# App log sink flush on shutdown: plan

Base: `origin/main` at `ca4cff7d` (0.112.0), Next.js 16.5.0, `@opentelemetry/sdk-trace-base` 2.7.1, `@opentelemetry/sdk-logs` 0.218.0. Task mode: strict (`gato/gato.json`). One task, one PR, branch `fix/app-log-sink-flush`.

## Goal

The Next.js server flushes module log sinks (`flushLogSinks(LOG_SINK_FLUSH_TIMEOUT_MS)`) on `SIGTERM` and `SIGINT`, after Next has drained in-flight requests and `after()` callbacks and before the process exits, as the worker does in `src/features/jobs/worker/shutdown.ts`. Same order as the worker: sinks, then telemetry.

## Findings

1. **Next owns the signals and exits itself.** `startServer` (`node_modules/next/dist/server/lib/start-server.js`) registers `cleanup` on `SIGINT` and `SIGTERM` at 431-434 unless `NEXT_MANUAL_SIG_HANDLE` is set. `cleanup` (353-428) ignores repeated signals (355-363), closes the server and waits for pending requests (372-383; dev also calls `closeAllConnections`), awaits `nextServer.close()` (385-388), then calls `process.exit(130)` for `SIGINT`, `143` for `SIGTERM` (414-426). The standalone `server.js` calls the same `startServer` (`dist/build/utils.js:1261-1271`), and so does `next start`; `next-start.js:102-103` adds only a CPU-profile listener.
2. **A naive listener races.** `register()` runs inside `getRequestHandlers` (start-server.js:436) via `NextNodeServer.prepareImpl` (`dist/server/next-server.js:608-613`), so an instrumentation listener is added after Next's and both start on the same signal. Flushing there starts before requests drain (late log lines miss the flush), and Next's `process.exit` does not wait for it (an idle server exits within milliseconds, a network sink needs longer). Node's default exit is not at stake: Next's listener already replaced it.
3. **No official hook.** Next 16.5.0 has no instrumentation `onShutdown` (no match in `dist/`); `after()` is per request. The only documented route is `NEXT_MANUAL_SIG_HANDLE=true` plus your own handler (`dist/docs/app/guides/self-hosting.md:279-308`), which is Pages-only, unavailable in `next dev` (285), and leaves the HTTP server undrained because the handler has no server handle. The App Router section (271) says Next finishes in-flight requests and `after()` callbacks before exiting.
4. **Runtime guard.** `src/instrumentation.ts:4` returns early unless `NEXT_RUNTIME === "nodejs"`; everything after it, `installLogging` included, is Node-only. The new call goes after that guard.
5. **Dev and hot reload.** `register()` runs once per process: `ensureInstrumentationRegistered` caches a module-level promise (`dist/server/lib/router-utils/instrumentation-globals.external.js:190-196`). Editing `instrumentation.ts` or `next.config` restarts the dev child process (fresh listeners). The `next dev` parent forwards signals (`dist/cli/next-dev.js:200-213`) and the child runs the same `cleanup` with exit codes 130/143, so the fix also works in dev. Still guard against a second install (Vitest, a bundle evaluated twice): one flag per process on `globalThis`, like the sink registry (`Symbol.for("gatojs.log-sinks")` in `packages/observability/src/log-sinks.ts:21`).
6. **Telemetry has no shutdown in the app.** No `registerOTel`/`@vercel/otel`. The OTel SDK registers no signal or exit listener (no `SIGTERM`, `beforeExit` or `exit` in `sdk-trace-base`, `sdk-trace-node`, `sdk-logs`, `core`), and its batch timers are `unref`ed (`BatchSpanProcessorBase.js:201`, `BatchLogRecordProcessorBase.js:254`). `src/instrumentation.ts` creates a `LoggerProvider` and a `NodeTracerProvider` and keeps no handle, so buffered spans and OTLP logs are dropped on every app shutdown. The worker shuts both providers down last (`src/features/jobs/worker/telemetry.ts:53-57`, step order in `shutdown.ts:90-100`).

## Design

Arm on the signal, flush on Next's exit. A new app-only module `src/shared/lib/shutdown-flush.ts` adds a `SIGTERM`/`SIGINT` listener that does nothing but wrap `process.exit` once. When Next's `cleanup` calls `process.exit(code)` after draining, the wrapper runs the flush steps in order (each failure to `process.stderr`, never through the logger), bounded by one overall timeout, then calls the original `exit(code)` with Next's code. An `exit` call without a prior signal (crash, dev restart `RESTART_EXIT_CODE`) passes straight through. If `NEXT_MANUAL_SIG_HANDLE` is set, the module installs nothing: the project owns the signals, and a listener of ours would swallow the default exit.

Steps: `flushLogSinks` (`flushLogSinks(LOG_SINK_FLUSH_TIMEOUT_MS)`), then `flushTelemetry` (`Promise.all([loggerProvider.shutdown(), tracerProvider.shutdown()])` when `register()` created providers, else nothing). Overall cap `SHUTDOWN_FLUSH_TIMEOUT_MS = 5000`, below the usual 10 s container grace period, because OTLP exporters wait up to 30 s by default.

Alternatives rejected:

- (a) Plain `process.on("SIGTERM", flush)` in `register()`: races Next's exit and runs before the drain (finding 2).
- (b) `NEXT_MANUAL_SIG_HANDLE=true` in the Dockerfile and our own handler: Pages-only and not in dev, no handle to close Next's server, so requests are cut off (finding 3).
- (c) `process.on("exit")`: synchronous, can't await a network flush.
- (d) A custom server instead of `server.js`: changes the deploy contract of every project for one flush.

## Seams

- `src/shared/lib/shutdown-flush.ts` (new; Node API only, no Next or React import):
  - `export const SHUTDOWN_FLUSH_TIMEOUT_MS = 5000;`
  - `export interface ShutdownFlushStep { name: string; run(): Promise<void> }`
  - `export interface ShutdownFlushTarget { on(event: "SIGTERM" | "SIGINT", listener: () => void): unknown; exit(code?: number): never }`
  - `export function installShutdownFlush(input: { steps: readonly ShutdownFlushStep[]; timeoutMs: number; target?: ShutdownFlushTarget; env?: Record<string, string | undefined> }): void` (defaults `process`, `process.env`; one install per target, tracked in a `WeakSet` on `globalThis` under `Symbol.for("gatojs.shutdown-flush")`).
- `src/instrumentation.ts` `register()`: right after `installLogging(...)`, `installShutdownFlush({ steps: [{ name: "flushLogSinks", ... }, { name: "flushTelemetry", run: () => flushTelemetry() }], timeoutMs: SHUTDOWN_FLUSH_TIMEOUT_MS })`, with `flushTelemetry` a local `let` (no-op by default) reassigned once the two providers exist, keeping the providers in `const`s. The existing early return stays.

## Behaviors

Fake target: an `EventEmitter` with `exit` as a `vi.fn()`; steps record their names into an array; `process.stderr.write` spied; fake timers.

1. Install with steps `flushLogSinks`, `flushTelemetry`; emit `SIGTERM`; call `target.exit(143)` -> recorded `["flushLogSinks", "flushTelemetry"]`, then the original `exit` called once with `143`, after both steps resolved.
2. Emit `SIGINT`; `target.exit(130)` -> both steps run, original `exit` called with `130`.
3. No signal; `target.exit(1)` -> original `exit(1)` called synchronously, recorded `[]`.
4. Signal; `flushLogSinks` rejects `new Error("x")` -> stderr `shutdown flush step "flushLogSinks" failed: x\n`, recorded still contains `"flushTelemetry"`, original `exit(143)`.
5. Signal; `flushLogSinks` never resolves, `timeoutMs: 50`; `target.exit(143)`; advance 50 ms -> stderr `shutdown flush timed out after 50 ms\n`, original `exit(143)` called once.
6. Signal; `target.exit(143)` twice before the steps resolve -> each step runs once, original `exit` called once.
7. `installShutdownFlush` twice on the same target -> `target.listenerCount("SIGTERM")` is `1` and `listenerCount("SIGINT")` is `1`.
8. `env: { NEXT_MANUAL_SIG_HANDLE: "true" }` -> `listenerCount("SIGTERM")` is `0`, `target.exit` unchanged (same function reference).
9. Source check (extend the instrumentation architecture test): in `src/instrumentation.ts`, `installShutdownFlush(` comes after `installLogging(` and after `NEXT_RUNTIME !== "nodejs"`, and before `if (!endpoint && !hasDevtools)`; the step names appear in the order `"flushLogSinks"`, `"flushTelemetry"`.
10. Worker graph unchanged: `shutdown-flush.ts` imports nothing from `next` or `react` (`worker-graph-stays-next-free`).

## Mutations to kill

- Steps run before the signal (the wrapper armed at install) -> 3.
- Original `exit` called with a fixed code instead of the received one -> 1, 2.
- Step order swapped -> 1.
- A step failure stops the remaining steps or skips `exit` -> 4.
- Timeout removed or not cleared -> 5.
- Re-entry guard removed -> 6; install-once guard removed -> 7.
- `NEXT_MANUAL_SIG_HANDLE` check removed or negated -> 8.

## Gates

`npm run verify`; `npm run worker:build`; manual smoke (in the PR description): `npm run build`, run `node .next/standalone/server.js` with a temporary module sink whose `flush` writes `flushed` to stderr, send one slow request, `kill -TERM <pid>` -> the request completes, then `flushed`, exit code `143`. Same with `next dev` and Ctrl+C (exit `130`). `gato-code-review`.

Versions: core patch bump, release note "the Next.js server flushes module log sinks and OpenTelemetry on shutdown".

## Risks

- **Patching `process.exit`.** Bounded: only after `SIGTERM`/`SIGINT`, only once, with a 5 s cap, preserving the code. If a future Next stops calling `process.exit`, nothing flushes but nothing breaks; Behavior 9 plus the smoke test catch a changed `start-server.js` on the next Next upgrade (add a line to the `gato-upgrade-dependency` checklist).
- **Platform grace.** Drain time plus up to 5 s must fit the orchestrator's grace (Kubernetes 30 s default, Docker `stop` 10 s). Document it in the self-hosting docs.
- **Scope of the telemetry flush.** It also changes OTLP behaviour (buffered spans now exported on shutdown). Owner decides whether it stays in this PR (recommended: same seam, same order as the worker) or ships separately.

## Owner decisions (2026-12-15)

1. Wrap `process.exit` once after `SIGTERM`/`SIGINT` (accepted).
2. The OTel provider shutdown ships in the same pull request, after the log sinks, as in the worker.
3. `SHUTDOWN_FLUSH_TIMEOUT_MS` is 5000.
