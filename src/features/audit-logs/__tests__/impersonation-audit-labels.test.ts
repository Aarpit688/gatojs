import { describe, expect, it } from "vitest";
import auditLogsModule from "../module";
import en from "../i18n/en.json";
import pl from "../i18n/pl.json";

describe("audit-logs impersonation actions", () => {
  it("declares impersonation.started and impersonation.stopped with label keys", () => {
    const actions = auditLogsModule.auditActions ?? [];

    expect(actions).toContainEqual({
      action: "impersonation.started",
      labelKey: "action-impersonation-started",
    });
    expect(actions).toContainEqual({
      action: "impersonation.stopped",
      labelKey: "action-impersonation-stopped",
    });
  });

  it("labels the actions in Polish", () => {
    const messages = pl as Record<string, string>;

    expect(messages["action-impersonation-started"]).toBe(
      "Rozpoczęto podszywanie się",
    );
    expect(messages["action-impersonation-stopped"]).toBe(
      "Zakończono podszywanie się",
    );
    expect(messages["impersonated-by"]).toBe("jako {target}, przez {actor}");
  });

  it("labels the actions in English", () => {
    const messages = en as Record<string, string>;

    expect(messages["action-impersonation-started"]).toBe(
      "Impersonation started",
    );
    expect(messages["action-impersonation-stopped"]).toBe(
      "Impersonation ended",
    );
    expect(messages["impersonated-by"]).toBe("as {target}, by {actor}");
  });
});
