// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { ModuleDef } from "@/shared/lib/modules/define-module";
import { createClock, createHexRandom } from "./collector-helpers";

vi.mock("@/modules.data.generated", () => {
  const modules: ModuleDef[] = [
    {
      key: "devtools",
      public: true,
      nav: [],
      routePrefixes: ["/gato-devtools"],
    },
  ];
  return { modules };
});

async function setup() {
  const { createCollector } = await import("../collector");
  const { createSink } = await import("../sink");
  const collector = createCollector({
    now: createClock().now,
    random: createHexRandom(),
  });
  const onUnknownKind = vi.fn();
  const sink = createSink(collector, {
    secretValues: () => new Map(),
    attribute: async () => ({
      session: session,
      page: null,
      requestId: null,
    }),
    sqlParams: () => false,
    onUnknownKind,
  });
  const session = collector.openSession();
  return { collector, sink, onUnknownKind, session };
}

describe("sink and the devtools.mail kind", () => {
  it("stores a devtools.mail entry without reporting an unknown kind", async () => {
    const { collector, sink, onUnknownKind, session } = await setup();

    sink.record("devtools.mail", {
      templateId: "test.greeting",
      to: "an*@example.com",
      subject: "Hello Ann",
      locale: "en",
      delivery: "console",
      organizationId: null,
      sensitive: false,
      html: "<p>Hello Ann</p>",
      attachments: [],
      error: null,
    });
    await vi.waitFor(() => {
      expect(
        collector.entriesFor(session, {
          since: 0,
          limit: 100,
          loopback: true,
        }).entries,
      ).toHaveLength(1);
    });

    const [stored] = collector.entriesFor(session, {
      since: 0,
      limit: 100,
      loopback: true,
    }).entries;
    expect(stored.kind).toBe("devtools.mail");
    expect(stored.module).toBe("devtools");
    expect(onUnknownKind).not.toHaveBeenCalled();
  });

  it("still rejects a mail.sent kind of a module that is not installed", async () => {
    const { collector, sink, onUnknownKind, session } = await setup();

    sink.record("mail.sent", { subject: "x" });
    await vi.waitFor(() => {
      expect(onUnknownKind).toHaveBeenCalledWith("mail.sent");
    });

    expect(
      collector.entriesFor(session, { since: 0, limit: 100, loopback: true })
        .entries,
    ).toHaveLength(0);
  });
});
