// @vitest-environment node
import { fc, test } from "@fast-check/vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  USER_WRITE_METHODS,
  USER_WRITE_OWNERS,
  findForbiddenUserWrites,
  findUserWriteSites,
  findUserWrites,
  isUserWriteOwner,
} from "../../../scripts/lib/architecture/user-writes";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const isGatoRepository = fs.existsSync(path.join(repoRoot, "gato/gato.json"));

const OWN_A_MODEL_MESSAGE =
  "Only the users feature, the auth code and the admin scripts write the better-auth User model. " +
  "Own a model keyed by userId in your module instead (for example UserProfile { userId @unique }) " +
  "and add only the back-relation to User through schemaRelations. " +
  'See "Extending the user" in .agents/skills/gato-new-module/SKILL.md.';

const GUIDE_FILE = ".agents/skills/gato-new-module/SKILL.md";

const P = 'import { prisma } from "@/shared/lib/prisma";';

const lines = (...rows: string[]) => rows.join("\n");

describe("USER_WRITE_METHODS", () => {
  it("lists exactly the Prisma delegate methods that write rows", () => {
    expect([...USER_WRITE_METHODS]).toEqual([
      "create",
      "createMany",
      "createManyAndReturn",
      "update",
      "updateMany",
      "upsert",
      "delete",
      "deleteMany",
    ]);
  });
});

describe("USER_WRITE_OWNERS", () => {
  it("lists exactly the users feature, the auth code and the admin scripts", () => {
    expect([...USER_WRITE_OWNERS]).toEqual([
      "src/features/users/**",
      "src/features/auth/**",
      "src/shared/lib/auth/**",
      "scripts/admin-*.ts",
      "scripts/lib/admin-*.ts",
    ]);
  });
});

describe("findUserWrites", () => {
  it("reports prisma.user.update with its method and 1-based line", () => {
    const source = lines(
      P,
      "export async function rename(id: string) {",
      '  await prisma.user.update({ where: { id }, data: { name: "x" } });',
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "update", line: 3 }]);
  });

  it("reports the line where a multi-line call starts", () => {
    const source = lines(
      P,
      "export async function rename(id: string) {",
      "  await prisma.user.updateMany({",
      "    where: { id },",
      '    data: { name: "x" },',
      "  });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "updateMany", line: 3 }]);
  });

  it("reports tx.user.upsert inside a prisma.$transaction callback", () => {
    const source = lines(
      P,
      "export async function save(id: string) {",
      "  await prisma.$transaction(async (tx) => {",
      "    await tx.user.upsert({ where: { id }, create: {}, update: {} });",
      "  });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "upsert", line: 4 }]);
  });

  it("reports a write through a transaction parameter with any name", () => {
    const source = lines(
      P,
      "export async function save() {",
      "  await prisma.$transaction(async (trx) => trx.user.createMany({ data: [] }));",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "createMany", line: 3 }]);
  });

  it("reports a write through a tx parameter of a helper outside the transaction", () => {
    const source = lines(
      "type TransactionClient = unknown;",
      "export async function wipe(tx: TransactionClient, id: string) {",
      "  await tx.user.deleteMany({ where: { id } });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "deleteMany", line: 3 }]);
  });

  it("reports a write through the Prisma client imported under an alias", () => {
    const source = lines(
      'import { prisma as db } from "@/shared/lib/prisma";',
      "export async function remove(id: string) {",
      "  await db.user.delete({ where: { id } });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "delete", line: 3 }]);
  });

  it("reports a write through a module constant aliasing the Prisma client", () => {
    const source = lines(
      P,
      "const database = prisma;",
      "export async function add() {",
      "  await database.user.create({ data: {} });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "create", line: 4 }]);
  });

  it("reports a transaction opened on an aliased client", () => {
    const source = lines(
      'import { prisma as db } from "@/shared/lib/prisma";',
      "export async function add() {",
      "  await db.$transaction(async (t) => t.user.createManyAndReturn({ data: [] }));",
      "}",
    );

    expect(findUserWrites(source)).toEqual([
      { method: "createManyAndReturn", line: 3 },
    ]);
  });

  it("reports a write spelled with string element access", () => {
    const source = lines(
      P,
      "export async function rename(id: string) {",
      '  await prisma["user"]["update"]({ where: { id }, data: {} });',
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "update", line: 3 }]);
  });

  it("reports every write in a file in source order", () => {
    const source = lines(
      P,
      "export async function many(id: string) {",
      "  await prisma.user.create({ data: {} });",
      "  await prisma.user.findUnique({ where: { id } });",
      "  await prisma.user.delete({ where: { id } });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([
      { method: "create", line: 3 },
      { method: "delete", line: 5 },
    ]);
  });

  it("reports a write in the array form of $transaction", () => {
    const source = lines(
      P,
      "export async function both(id: string) {",
      "  await prisma.$transaction([prisma.user.update({ where: { id }, data: {} })]);",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "update", line: 3 }]);
  });

  it("allows reads: findUnique, findFirst, findMany, count, aggregate and groupBy", () => {
    const source = lines(
      P,
      "export async function read(id: string) {",
      "  await prisma.user.findUnique({ where: { id } });",
      "  await prisma.user.findFirst({ where: { id } });",
      "  await prisma.user.findMany();",
      "  await prisma.user.count();",
      "  await prisma.user.aggregate({ _count: true });",
      '  await prisma.user.groupBy({ by: ["role"] });',
      "  await prisma.$transaction(async (tx) => tx.user.findMany());",
      "}",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("allows writes to other models, including a module model keyed by userId", () => {
    const source = lines(
      P,
      "export async function save(userId: string) {",
      "  await prisma.userProfile.upsert({ where: { userId }, create: { userId }, update: {} });",
      "  await prisma.session.deleteMany({ where: { userId } });",
      "  await prisma.member.update({ where: { id: userId }, data: {} });",
      "  await prisma.$transaction(async (tx) => tx.account.delete({ where: { id: userId } }));",
      "}",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("ignores a user.update on an object that is not the Prisma client", () => {
    const source = lines(
      'import { crm } from "@/features/crm/client";',
      "export async function sync(id: string) {",
      "  await crm.user.update({ id });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("ignores the text of a write inside strings and comments", () => {
    const source = lines(
      'const example = "await prisma.user.update({ where: { id } })";',
      "const template = `prisma.user.delete({})`;",
      "/* prisma.user.create({ data: {} }) */",
      "export const shown = [example, template];",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("ignores a property chain named like a write that is not called", () => {
    const source = lines(
      P,
      "export const hook = prisma.user.create;",
      "export const before = options.databaseHooks?.user?.create?.before;",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("does not make the callback parameter of a client method other than $transaction a client", () => {
    const source = lines(
      P,
      "prisma.$use(async (params, next) => {",
      "  await params.user.update({ where: {}, data: {} });",
      "  return next(params);",
      "});",
      "prisma.$extends((client) => client.user.delete({}));",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("does not make the callback parameter of a non-client forEach a client", () => {
    const source = lines(
      P,
      "export async function each(items: { user: { update(): void } }[]) {",
      "  items.forEach((row) => row.user.update());",
      "}",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("reports a write through an alias declared before the alias it copies", () => {
    const source = lines(
      P,
      "export async function change() {",
      "  const db = client;",
      "  await db.user.update({ where: {}, data: {} });",
      "}",
      "const client = prisma;",
    );

    expect(findUserWrites(source)).toEqual([{ method: "update", line: 4 }]);
  });

  it("reports a write through a chain of aliases", () => {
    const source = lines(
      P,
      "const first = prisma;",
      "const second = first;",
      "const third = second;",
      "export async function change() {",
      "  await third.user.delete({ where: {} });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "delete", line: 6 }]);
  });

  it("reports a transaction opened on a transaction parameter that is found later in the file", () => {
    const source = lines(
      P,
      "function nested() {",
      "  return outer.$transaction(async (inner) => inner.user.upsert({}));",
      "}",
      "export async function run() {",
      "  await prisma.$transaction(async (outer) => nested());",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "upsert", line: 3 }]);
  });

  it("does not make a constant initialized with a string or a call a client", () => {
    const source = lines(
      P,
      'const label = "prisma";',
      "const built = createClient();",
      "const delegate = prisma.user;",
      "export async function change() {",
      "  await label.user.update({});",
      "  await built.user.update({});",
      "  await delegate.user.update({});",
      "}",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("does not make a destructured binding a client", () => {
    const source = lines(
      P,
      "const { $transaction: open } = prisma;",
      "const [copy] = [prisma];",
      "export async function change() {",
      "  await open.user.update({});",
      "  await copy.user.update({});",
      "}",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("handles declarations without an initializer", () => {
    const source = lines(
      P,
      "let pending;",
      "let later: string;",
      "export async function change() {",
      "  await prisma.user.create({ data: {} });",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "create", line: 5 }]);
  });

  it("does not invent clients from short names", () => {
    const source = lines(
      'import { prisma as t } from "@/shared/lib/prisma";',
      "export async function change() {",
      "  await S.user.update({});",
      "  await t.user.update({});",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "update", line: 4 }]);
  });

  it("does not report a call whose callee is not a member of the user delegate", () => {
    const source = lines(
      P,
      "export async function change() {",
      "  await prisma.user({});",
      "  await update({});",
      "  await user.update({});",
      "  await prisma.update({});",
      "  await prisma.users.update({});",
      "}",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  it("parses JSX by default so a write after markup is still reported", () => {
    const source = lines(
      P,
      "export async function View({ name }: { name: string }) {",
      '  const view = <div className="card">{name}</div>;',
      "  await prisma.user.update({ where: {}, data: {} });",
      "  return view;",
      "}",
    );

    expect(findUserWrites(source)).toEqual([{ method: "update", line: 4 }]);
  });

  it("parses JSX by default so a write on the same line after a closing tag is reported", () => {
    const source = lines(
      P,
      'const view = <a href="x">{name}</a>; prisma.user.update({ where: { path: "/x" } });',
    );

    expect(findUserWrites(source)).toEqual([{ method: "update", line: 2 }]);
  });

  it("parses JSX by default so the text of a write inside markup is not a call", () => {
    const source = lines(
      P,
      "export const view = <p>call prisma.user.update({}) from the users feature</p>;",
    );

    expect(findUserWrites(source)).toEqual([]);
  });

  test.prop([
    fc.constantFrom(
      "create",
      "createMany",
      "createManyAndReturn",
      "update",
      "updateMany",
      "upsert",
      "delete",
      "deleteMany",
    ),
    fc.constantFrom("prisma.user", "tx.user"),
    fc.nat({ max: 20 }),
  ])(
    "reports any write method on the user delegate at the line it is on",
    (method, receiver, blankLines) => {
      const source = [
        P,
        ...Array.from({ length: blankLines }, () => ""),
        `export async function write(tx: unknown) { await ${receiver}.${method}({}); }`,
      ].join("\n");

      expect(findUserWrites(source)).toEqual([
        { method, line: blankLines + 2 },
      ]);
    },
  );

  test.prop([
    fc.constantFrom(
      "findUnique",
      "findUniqueOrThrow",
      "findFirst",
      "findFirstOrThrow",
      "findMany",
      "count",
      "aggregate",
      "groupBy",
    ),
  ])("never reports a read method on the user delegate", (method) => {
    const source = lines(
      P,
      `export async function read() { await prisma.user.${method}({}); }`,
    );

    expect(findUserWrites(source)).toEqual([]);
  });
});

describe("isUserWriteOwner", () => {
  it.each([
    "src/features/users/services/commands/account-write.ts",
    "src/features/users/services/commands/nested/deeper/write.ts",
    "src/features/auth/services/commands/sign-up.ts",
    "src/shared/lib/auth/index.ts",
    "src/shared/lib/auth/admin/guard.ts",
    "scripts/admin-create.ts",
    "scripts/admin-remove.ts",
    "scripts/lib/admin-create.ts",
    "scripts/lib/admin-remove.ts",
  ])("allows %s", (repoPath) => {
    expect(isUserWriteOwner(repoPath)).toBe(true);
  });

  it.each([
    "src/features/billing/services/commands/sync-customer.ts",
    "src/features/users-profile/services/commands/save.ts",
    "src/features/auth-2fa/services/commands/enable.ts",
    "src/features/organizations/services/commands/add-member.ts",
    "src/features/account/services/commands/update-name.ts",
    "src/shared/lib/authz/index.ts",
    "src/shared/lib/prisma.ts",
    "src/app/api/users/route.ts",
    "src/app/[locale]/(app)/users/actions.ts",
    "scripts/setup-organizations.ts",
    "scripts/lib/setup-organizations.ts",
    "scripts/gato/admin-create.ts",
    "scripts/lib/nested/admin-create.ts",
    "prisma/seed.ts",
    "packages/env/src/admin-create.ts",
    "users/services/commands/account-write.ts",
    "other/src/features/users/write.ts",
  ])("refuses %s", (repoPath) => {
    expect(isUserWriteOwner(repoPath)).toBe(false);
  });

  test.prop([
    fc
      .stringMatching(/^[a-z][a-z0-9-]{0,15}$/)
      .filter((name) => name !== "users" && name !== "auth"),
    fc.constantFrom(
      "services/commands/write.ts",
      "services/queries/read.ts",
      "jobs.ts",
      "subscribers.ts",
      "components/form.tsx",
    ),
  ])(
    "refuses every feature other than users and auth, including project modules",
    (feature, rest) => {
      expect(isUserWriteOwner(`src/features/${feature}/${rest}`)).toBe(false);
    },
  );

  test.prop([
    fc.stringMatching(/^[a-z][a-z0-9-]{0,15}(\/[a-z0-9-]{1,10}){0,3}\.tsx?$/),
  ])("allows any file under the users feature", (rest) => {
    expect(isUserWriteOwner(`src/features/users/${rest}`)).toBe(true);
  });
});

describe("findForbiddenUserWrites and findUserWriteSites on a fixture repository", () => {
  let root: string;

  const write = (relative: string, content: string) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };

  const updateUser = lines(
    P,
    "export async function change(id: string) {",
    '  await prisma.user.update({ where: { id }, data: { name: "x" } });',
    "}",
  );

  const upsertInTransaction = lines(
    P,
    "export async function change(id: string) {",
    "  await prisma.$transaction(async (tx) => {",
    "    await tx.user.upsert({ where: { id }, create: {}, update: {} });",
    "  });",
    "}",
  );

  const readUser = lines(
    P,
    "export async function load(id: string) {",
    "  return prisma.user.findUnique({ where: { id } });",
    "}",
  );

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "user-writes-"));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("reports nothing in an empty repository", () => {
    expect(findForbiddenUserWrites(root)).toEqual([]);
    expect(findUserWriteSites(root)).toEqual([]);
  });

  it("reports prisma.user.update in another feature as path:line user.method", () => {
    write("src/features/billing/services/commands/sync.ts", updateUser);

    expect(findForbiddenUserWrites(root)).toEqual([
      "src/features/billing/services/commands/sync.ts:3 user.update",
    ]);
  });

  it("reports tx.user.upsert in another feature", () => {
    write(
      "src/features/billing/services/commands/sync.ts",
      upsertInTransaction,
    );

    expect(findForbiddenUserWrites(root)).toEqual([
      "src/features/billing/services/commands/sync.ts:4 user.upsert",
    ]);
  });

  it("reports a write in a project module, a shared library, a route, a seed and a non-admin script", () => {
    write("src/features/reports/services/commands/a.ts", updateUser);
    write("src/shared/lib/profile/save.ts", updateUser);
    write("src/app/api/profile/route.ts", updateUser);
    write("src/features/billing/components/form.tsx", updateUser);
    write("prisma/seed.ts", updateUser);
    write("scripts/setup-organizations.ts", updateUser);
    write("scripts/lib/setup-organizations.ts", updateUser);

    expect(findForbiddenUserWrites(root)).toEqual([
      "prisma/seed.ts:3 user.update",
      "scripts/lib/setup-organizations.ts:3 user.update",
      "scripts/setup-organizations.ts:3 user.update",
      "src/app/api/profile/route.ts:3 user.update",
      "src/features/billing/components/form.tsx:3 user.update",
      "src/features/reports/services/commands/a.ts:3 user.update",
      "src/shared/lib/profile/save.ts:3 user.update",
    ]);
  });

  it("reports a write in a .mts and a .mjs script", () => {
    write("scripts/backfill.mts", updateUser);
    write(
      "scripts/cleanup.mjs",
      lines(
        P,
        "export async function cleanup(id) {",
        "  await prisma.user.update({ where: { id }, data: {} });",
        "}",
      ),
    );

    expect(findForbiddenUserWrites(root)).toEqual([
      "scripts/backfill.mts:3 user.update",
      "scripts/cleanup.mjs:3 user.update",
    ]);
  });

  it("allows writes in the users feature, the auth code and the admin scripts", () => {
    write(
      "src/features/users/services/commands/account-write.ts",
      upsertInTransaction,
    );
    write("src/features/auth/services/sign-up.ts", updateUser);
    write("src/shared/lib/auth/index.ts", updateUser);
    write("scripts/admin-create.ts", updateUser);
    write("scripts/lib/admin-create.ts", updateUser);
    write("scripts/lib/admin-remove.ts", updateUser);

    expect(findForbiddenUserWrites(root)).toEqual([]);
    expect(findUserWriteSites(root)).toEqual([
      "scripts/admin-create.ts:3 user.update",
      "scripts/lib/admin-create.ts:3 user.update",
      "scripts/lib/admin-remove.ts:3 user.update",
      "src/features/auth/services/sign-up.ts:3 user.update",
      "src/features/users/services/commands/account-write.ts:4 user.upsert",
      "src/shared/lib/auth/index.ts:3 user.update",
    ]);
  });

  it("allows reads of User in any feature", () => {
    write("src/features/billing/services/queries/owner.ts", readUser);
    write("src/features/reports/services/queries/author.ts", readUser);

    expect(findForbiddenUserWrites(root)).toEqual([]);
    expect(findUserWriteSites(root)).toEqual([]);
  });

  it("skips test files, test helpers, end-to-end tests and the generated Prisma client", () => {
    write("src/features/billing/__tests__/sync.ts", updateUser);
    write("src/features/billing/services/sync.test.ts", updateUser);
    write("src/features/billing/services/sync.spec.ts", updateUser);
    write("src/features/billing/components/form.test.tsx", updateUser);
    write("src/test/integration/database.ts", updateUser);
    write("e2e/helpers/users.ts", updateUser);
    write("src/generated/prisma/models/User.ts", updateUser);
    write("scripts/__tests__/admin-remove.integration.test.ts", updateUser);

    expect(findForbiddenUserWrites(root)).toEqual([]);
    expect(findUserWriteSites(root)).toEqual([]);
  });

  it("skips files that are not source code", () => {
    write("src/features/billing/README.md", updateUser);
    write(
      "src/features/billing/i18n/en.json",
      JSON.stringify({ a: updateUser }),
    );

    expect(findForbiddenUserWrites(root)).toEqual([]);
  });

  it("skips node_modules", () => {
    write("src/features/billing/node_modules/lib/index.ts", updateUser);
    write("scripts/node_modules/lib/index.ts", updateUser);

    expect(findForbiddenUserWrites(root)).toEqual([]);
  });

  it("reports only the forbidden file when owners and others both write", () => {
    write("src/features/users/services/commands/account-write.ts", updateUser);
    write(
      "src/features/billing/services/commands/sync.ts",
      upsertInTransaction,
    );

    expect(findForbiddenUserWrites(root)).toEqual([
      "src/features/billing/services/commands/sync.ts:4 user.upsert",
    ]);
    expect(findUserWriteSites(root)).toEqual([
      "src/features/billing/services/commands/sync.ts:4 user.upsert",
      "src/features/users/services/commands/account-write.ts:3 user.update",
    ]);
  });

  it("parses a .ts file as TypeScript so a write after an angle-bracket assertion is reported", () => {
    write(
      "src/features/billing/services/commands/cast.ts",
      lines(
        P,
        "export async function change(value: unknown) {",
        "  const count = <number>value;",
        "  await prisma.user.update({ where: {}, data: { name: String(count) } });",
        "}",
      ),
    );

    expect(findForbiddenUserWrites(root)).toEqual([
      "src/features/billing/services/commands/cast.ts:4 user.update",
    ]);
  });

  it("parses a .tsx file as JSX so a write after markup is reported", () => {
    write(
      "src/features/billing/components/card.tsx",
      lines(
        P,
        "export async function Card({ name }: { name: string }) {",
        '  const view = <div className="card">{name}</div>;',
        "  await prisma.user.update({ where: {}, data: {} });",
        "  return view;",
        "}",
      ),
    );

    expect(findForbiddenUserWrites(root)).toEqual([
      "src/features/billing/components/card.tsx:4 user.update",
    ]);
  });

  it("still scans a file inside a folder whose name only looks like a test file", () => {
    write("src/features/billing/a.test.helpers/writer.ts", updateUser);
    write("src/features/billing/sync.spec.d/writer.ts", updateUser);

    expect(findForbiddenUserWrites(root)).toEqual([
      "src/features/billing/a.test.helpers/writer.ts:3 user.update",
      "src/features/billing/sync.spec.d/writer.ts:3 user.update",
    ]);
  });
});

describe("the User model in this repository", () => {
  it("has User write sites to check", () => {
    expect(findUserWriteSites(repoRoot).length).toBeGreaterThan(0);
  });

  it("is written only by the users feature, the auth code and the admin scripts", () => {
    expect(findForbiddenUserWrites(repoRoot), OWN_A_MODEL_MESSAGE).toEqual([]);
  });

  it("documents the own-a-model pattern where the failure message points", () => {
    const guide = fs.readFileSync(path.join(repoRoot, GUIDE_FILE), "utf8");

    expect(guide).toMatch(/^#{2,3} .*Extending the user/m);
    expect(guide).toContain("userId");
    expect(guide).toContain("schemaRelations");
  });
});

describe.runIf(isGatoRepository)(
  "User write sites in the GatoJS repository",
  () => {
    it("are exactly the account writes of the users feature and the admin-create script", () => {
      const files = [
        ...new Set(
          findUserWriteSites(repoRoot).map((site) => site.split(":")[0]),
        ),
      ];

      expect(files).toEqual([
        "scripts/lib/admin-create.ts",
        "src/features/users/services/commands/account-write.ts",
      ]);
    });
  },
);
