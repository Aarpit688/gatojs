# Data, reports and MCP: initial plan

Status: draft (initial, before the specs are decided). Date: 2026-12-16, against `main` at `e5f966a7` (GatoJS 0.114.0, core 0.71.0).
Behaviors and mutations per task are written when each spec is accepted, as `gato-plan` requires; this file fixes the phases, order, estimates and who can do what for the shared GatoJS modules only.
Architecture: [`docs/architecture/data-reports-mcp.md`](../architecture/data-reports-mcp.md). Specs: [data-sync](../specs/2026-12-16-data-sync.md), [metrics and reports](../specs/2026-12-16-metrics-and-reports.md), [delivery channels](../specs/2026-12-16-delivery-channels.md), [MCP](../specs/2026-11-28-mcp-module.md), [business records](../specs/2026-12-16-business-records.md).

Estimates are person-days for one person, tests included. **J**: suitable for a junior developer with review; **S**: needs a senior.

## Phase 1. data-sync (16 to 22 days)

| Task                                                                                                                                                                                                                                         | Days   | Who             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------- |
| T1.1 Models `SyncSource`, `SyncCursor`, `SyncRun`; registry `defineConnectors` in `gato generate`                                                                                                                                            | 3 to 4 | S               |
| T1.2 Run engine on `jobs`: stream modes (`snapshot`, `incremental`, `batch`), cursor, overlap, page transaction, `jobKey` per window, deletions only after a snapshot run                                                                    | 3 to 4 | S               |
| T1.3 Errors: permanent vs transient, `needs-attention`, rejected rows                                                                                                                                                                        | 2      | S               |
| T1.4 Admin view of sources and runs                                                                                                                                                                                                          | 2 to 3 | J               |
| T1.5 Example connector and its tests (fixture HTTP source)                                                                                                                                                                                   | 1 to 2 | J               |
| T1.6 CSV/XLSX connector: upload, column mapping UI, row validation, related sheets, dry run, snapshot or batch per source or upload (default `batch`), dedupe on an encrypted field's blind index; can ship first, right after T1.1 and T1.2 | 5 to 7 | J with S review |

## Phase 2. delivery (6 to 9 days)

| Task                                                                            | Days   | Who |
| ------------------------------------------------------------------------------- | ------ | --- |
| T2.1 Contract `defineDeliveryChannel`, `Delivery` model, idempotency key        | 3 to 4 | S   |
| T2.2 `mail` adapter wrapping the existing `sendEmail` (queued, idempotency key) | 1      | J   |
| T2.3 Slack incoming webhook channel                                             | 1 to 2 | J   |
| T2.4 Teams Workflows webhook channel                                            | 1 to 2 | J   |

## Phase 3. metrics and reports (13 to 17 days; 11 to 14 without T3.3)

| Task                                                                                                          | Days   | Who      |
| ------------------------------------------------------------------------------------------------------------- | ------ | -------- |
| T3.1 Registry `defineMetrics`, live mode, permission check                                                    | 3      | S        |
| T3.2 Snapshot mode, refresh on `data-sync.run-finished`, organization-filter SQL helper and architecture test | 3 to 4 | S        |
| T3.3 `defineDataScope` (row scopes: owner, team, transitive) if decision D6 puts it in core                   | 2 to 3 | S        |
| T3.4 `defineReport`, thresholds, attention lists, schedule, per-recipient rendering, delivery                 | 2 to 3 | S with J |
| T3.5 Charting spike and dashboard sections                                                                    | 3 to 4 | J        |

## Phase 4. MCP read-only (14 to 18 days)

Resume [the MCP spec](../specs/2026-11-28-mcp-module.md) with the changes in architecture section 3.6.

| Task                                                                                          | Days   | Who |
| --------------------------------------------------------------------------------------------- | ------ | --- |
| T4.1 Spec refresh (Redis rate limit, read-only first, generated metric tools, audit of reads) | 1      | S   |
| T4.2 Request principal (redo T0.1 on `main`), `authPlugins[]` (redo T0.2)                     | 2 to 3 | S   |
| T4.3 OAuth provider, organization picker, consent, `.well-known` routes                       | 4 to 5 | S   |
| T4.4 `/api/mcp`, tool registry, serializer, pagination in the database                        | 3 to 4 | S   |
| T4.5 Generated tools from metrics and reports, audit channel `MCP`, rate limit                | 2 to 3 | S   |
| T4.6 Connected apps page, tool documentation                                                  | 2      | J   |

## Order and dependencies

```
P1 -> P2 -> P3 -> P4
P1 (T1.1, T1.2, T1.6) can ship alone for projects that need only import
P4 can run in parallel with domain work in a project once P1 and P3 have a first version
```

Shared part (P1 to P4): 49 to 66 days (47 to 63 if row scopes stay out of core, decision D6).

If D6 keeps row scopes out of core, each project that needs them builds them in its domain module instead of T3.3 (about 3 to 4 days, S, per project), outside the shared total.

A document-centric project typically needs from this plan: T1.1, T1.2 and T1.6 (import), T3.1 to T3.4 (row scopes and forward-looking metrics), mail delivery (T2.1, T2.2).

## Business records

The blocks in the [business records spec](../specs/2026-12-16-business-records.md) (workflows, numbering, identifiers core and packs, archive, document generation) are planned separately; their rough estimates are in that spec. GatoJS versions are planned per phase when the specs are accepted.
