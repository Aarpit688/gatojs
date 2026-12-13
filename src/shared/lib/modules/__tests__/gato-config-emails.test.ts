import { describe, expect, it } from "vitest";
import type { ModuleDef } from "../define-module";
import {
  applyGatoConfig,
  GatoConfigError,
  gatoConfigProblems,
  type GatoConfig,
} from "../gato-config";

function moduleNamed(key: string): ModuleDef {
  return { key, nav: [], routePrefixes: [] };
}

const MODULES = [
  moduleNamed("auth"),
  moduleNamed("users"),
  moduleNamed("organizations"),
];

const loader = () => Promise.resolve({ default: {} });

function emailsOf(
  module: string,
  emails: Record<string, { replace: typeof loader } | null>,
): GatoConfig {
  return { modules: { [module]: { emails } } };
}

describe("gatoConfigProblems: emails overrides", () => {
  it("an override of a template the module owns has no problems", () => {
    expect(
      gatoConfigProblems(
        MODULES,
        emailsOf("auth", { "auth.password-reset": { replace: loader } }),
      ),
    ).toEqual([]);
  });

  it("a null for a template the module owns has no problems", () => {
    expect(
      gatoConfigProblems(
        MODULES,
        emailsOf("auth", { "auth.password-reset": null }),
      ),
    ).toEqual([]);
  });

  it.each([
    ["users", "users.welcome"],
    ["users", "users.impersonation-notice"],
    ["organizations", "organizations.invitation"],
  ])("module %s may override %s", (module, id) => {
    expect(
      gatoConfigProblems(
        MODULES,
        emailsOf(module, { [id]: { replace: loader } }),
      ),
    ).toEqual([]);
  });

  it("an unknown template id is reported with the config path and the id", () => {
    expect(
      gatoConfigProblems(
        MODULES,
        emailsOf("users", { "users.unknown": { replace: loader } }),
      ),
    ).toEqual([
      "modules.users.emails.users.unknown: unknown email template: users.unknown",
    ]);
  });

  it("an unknown template id with a null value is reported too", () => {
    expect(
      gatoConfigProblems(MODULES, emailsOf("users", { "users.unknown": null })),
    ).toEqual([
      "modules.users.emails.users.unknown: unknown email template: users.unknown",
    ]);
  });

  it("a template of another module is reported as belonging to its owner", () => {
    expect(
      gatoConfigProblems(
        MODULES,
        emailsOf("users", { "auth.password-reset": { replace: loader } }),
      ),
    ).toEqual([
      "modules.users.emails.auth.password-reset: email template auth.password-reset belongs to module auth",
    ]);
  });

  it("organizations cannot override a users template", () => {
    expect(
      gatoConfigProblems(
        MODULES,
        emailsOf("organizations", { "users.welcome": { replace: loader } }),
      ),
    ).toEqual([
      "modules.organizations.emails.users.welcome: email template users.welcome belongs to module users",
    ]);
  });

  it("an Object.prototype name is an unknown template, not a known one", () => {
    expect(
      gatoConfigProblems(MODULES, emailsOf("users", { toString: null })),
    ).toEqual([
      "modules.users.emails.toString: unknown email template: toString",
    ]);
  });

  it("reports each wrong template once and keeps the valid one silent", () => {
    expect(
      gatoConfigProblems(
        MODULES,
        emailsOf("users", {
          "users.welcome": { replace: loader },
          "users.nope": null,
          "auth.password-reset": null,
        }),
      ),
    ).toEqual([
      "modules.users.emails.users.nope: unknown email template: users.nope",
      "modules.users.emails.auth.password-reset: email template auth.password-reset belongs to module auth",
    ]);
  });

  it("a module without an emails block has no email problems", () => {
    expect(gatoConfigProblems(MODULES, { modules: { users: {} } })).toEqual([]);
  });
});

describe("applyGatoConfig with email overrides", () => {
  it("throws GatoConfigError for an override under the wrong module", () => {
    expect(() =>
      applyGatoConfig(
        MODULES,
        emailsOf("users", { "auth.password-reset": { replace: loader } }),
      ),
    ).toThrow(
      new GatoConfigError([
        "modules.users.emails.auth.password-reset: email template auth.password-reset belongs to module auth",
      ]),
    );
  });

  it("keeps every module when the overrides are valid", () => {
    expect(
      applyGatoConfig(
        MODULES,
        emailsOf("auth", { "auth.password-reset": { replace: loader } }),
      ).map((moduleDef) => moduleDef.key),
    ).toEqual(["auth", "users", "organizations"]);
  });
});
