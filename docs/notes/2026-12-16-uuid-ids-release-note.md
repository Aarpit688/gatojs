# Release note: native uuid ids (squash body for `feat(db)!:`)

GatoJS releases are cut by semantic-release from the squash commits (ADR-54), so this text is the body of the squash merge of `feat/uuid-ids` and the source for the GitHub release. The decision is ADR-98.

## What changed

- Ids are native Postgres `uuid` columns (`@db.Uuid`), including every foreign key and `organizationId`.
- GatoJS tables use UUIDv7 (`@default(uuid(7))`, `newId()` from `src/shared/lib/ids`); better-auth tables use UUIDv4 (`advanced.database.generateId: "uuid"`).
- A malformed id answers "not found" or `no-access` in commands, and a 400 `core.invalid-input` from better-auth endpoints, instead of reaching the database.
- better-auth endpoints accept only lower-case UUIDs (upper case answers 400 `core.invalid-input`), because better-auth and GatoJS compare ids as strings; commands still accept upper case and lower-case it.
- Versions: core 0.71.0, api-keys 0.9.0, audit-logs 0.9.0, encryption 0.4.0, jobs 0.13.0, uploads 0.11.0; each of these modules now requires core `>=0.71.0`.

## Upgrade

- Databases created before this version cannot be upgraded in place: recreate them. In development run `npx prisma migrate reset`; a project creates a new `init` migration.
- Contributors reset their local `_test` and `_e2e` databases once.
- Every deployed instance created before this version (including the demo) must be recreated; `gato update` does not warn about this.
- A project module with `organizationId String` (or any id or foreign key) without `@db.Uuid` fails the `prisma-ids-are-native-uuids` architecture test after the update: add `@db.Uuid` (and `@default(uuid(7))` on its ids).

BREAKING CHANGE: database ids changed from text to native uuid; existing databases must be recreated.
