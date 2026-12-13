import { describe, expect, it } from "vitest";
import { test, fc } from "@fast-check/vitest";
import {
  buildImpersonationStarted,
  buildImpersonationStopped,
} from "../impersonation-events";

const CREATED_AT = new Date("2026-12-13T10:00:00.000Z");
const EXPIRES_AT = new Date("2026-12-13T10:30:00.000Z");

function session(overrides: Record<string, unknown> = {}) {
  return {
    id: "s-1",
    userId: "u-target",
    impersonatedBy: "u-super",
    impersonationReason: "TICKET-42",
    activeOrganizationId: "org-a",
    createdAt: CREATED_AT,
    expiresAt: EXPIRES_AT,
    ...overrides,
  };
}

function at(seconds: number, milliseconds = 0): Date {
  return new Date(CREATED_AT.getTime() + seconds * 1000 + milliseconds);
}

describe("buildImpersonationStarted", () => {
  it("files the event in the session's organization with the impersonator as actor and the target and reason in the payload", () => {
    const emit = buildImpersonationStarted(session(), false);

    expect(emit).toMatchObject({
      name: "users.impersonation-started",
      origin: {
        organizationId: "org-a",
        actorUserId: "u-super",
        serviceMode: true,
      },
      payload: {
        targetUserId: "u-target",
        reason: "TICKET-42",
        sessionId: "s-1",
        expiresAt: "2026-12-13T10:30:00.000Z",
      },
    });
  });

  it("carries exactly targetUserId, reason, sessionId and expiresAt in the payload", () => {
    const emit = buildImpersonationStarted(session(), false);

    expect(Object.keys(emit?.payload ?? {}).sort()).toEqual([
      "expiresAt",
      "reason",
      "sessionId",
      "targetUserId",
    ]);
  });

  it("marks the actor as service mode when the actor has no membership in the organization", () => {
    expect(
      buildImpersonationStarted(session(), false)?.origin.serviceMode,
    ).toBe(true);
  });

  it("does not mark service mode when the actor is a member of the organization", () => {
    expect(buildImpersonationStarted(session(), true)?.origin.serviceMode).toBe(
      false,
    );
  });

  it("does not attribute the event to a further impersonator", () => {
    const emit = buildImpersonationStarted(session(), true);

    expect(emit?.origin.impersonatedBy ?? null).toBeNull();
  });

  it("returns null for a session without an active organization", () => {
    expect(
      buildImpersonationStarted(session({ activeOrganizationId: null }), false),
    ).toBeNull();
  });

  it.each([
    ["null", { impersonationReason: null }],
    ["omitted", { impersonationReason: undefined }],
  ])(
    "uses an empty reason when the session's reason is %s",
    (_label, overrides) => {
      const emit = buildImpersonationStarted(session(overrides), false);

      expect(emit?.payload).toMatchObject({ reason: "" });
    },
  );

  it("serializes expiresAt as the ISO string of the session's expiry", () => {
    const emit = buildImpersonationStarted(
      session({ expiresAt: new Date("2027-01-02T03:04:05.678Z") }),
      false,
    );

    expect(emit?.payload).toMatchObject({
      expiresAt: "2027-01-02T03:04:05.678Z",
    });
  });
});

describe("buildImpersonationStopped", () => {
  it("files the event in the session's organization with the impersonator as actor and a 120 second duration", () => {
    const emit = buildImpersonationStopped(session(), at(120), false);

    expect(emit).toMatchObject({
      name: "users.impersonation-stopped",
      origin: {
        organizationId: "org-a",
        actorUserId: "u-super",
        serviceMode: true,
      },
      payload: {
        targetUserId: "u-target",
        sessionId: "s-1",
        durationSeconds: 120,
        endedBy: "actor",
      },
    });
  });

  it("carries exactly targetUserId, sessionId, durationSeconds and endedBy in the payload, no reason", () => {
    const emit = buildImpersonationStopped(session(), at(120), false);

    expect(Object.keys(emit?.payload ?? {}).sort()).toEqual([
      "durationSeconds",
      "endedBy",
      "sessionId",
      "targetUserId",
    ]);
  });

  it.each([
    [0, 0, 0],
    [0, 999, 0],
    [1, 0, 1],
    [119, 999, 119],
    [120, 0, 120],
    [120, 500, 120],
    [3600, 0, 3600],
  ])(
    "%i s and %i ms after creation is %i whole seconds",
    (seconds, milliseconds, expected) => {
      const emit = buildImpersonationStopped(
        session(),
        at(seconds, milliseconds),
        false,
      );

      expect(emit?.payload).toMatchObject({ durationSeconds: expected });
    },
  );

  it("marks service mode only when the actor has no membership", () => {
    expect(
      buildImpersonationStopped(session(), at(5), false)?.origin.serviceMode,
    ).toBe(true);
    expect(
      buildImpersonationStopped(session(), at(5), true)?.origin.serviceMode,
    ).toBe(false);
  });

  it("returns null for a session without an active organization", () => {
    expect(
      buildImpersonationStopped(
        session({ activeOrganizationId: null }),
        at(5),
        false,
      ),
    ).toBeNull();
  });
});

describe("impersonation events carry no personal data", () => {
  test.prop([
    fc.string({ minLength: 1, maxLength: 40 }),
    fc.string({ minLength: 1, maxLength: 40 }),
    fc.string({ minLength: 1, maxLength: 40 }),
    fc.integer({ min: 0, max: 86_400 }),
    fc.boolean(),
  ])(
    "the payload keys stay fixed whatever the ids, reason, duration and membership",
    (targetId, actorId, reason, seconds, member) => {
      const input = session({
        userId: targetId,
        impersonatedBy: actorId,
        impersonationReason: reason,
        email: "target@a.example",
        name: "Target Name",
        ipAddress: "10.0.0.1",
      });

      const started = buildImpersonationStarted(input, member);
      const stopped = buildImpersonationStopped(input, at(seconds), member);

      expect(Object.keys(started?.payload ?? {}).sort()).toEqual([
        "expiresAt",
        "reason",
        "sessionId",
        "targetUserId",
      ]);
      expect(Object.keys(stopped?.payload ?? {}).sort()).toEqual([
        "durationSeconds",
        "endedBy",
        "sessionId",
        "targetUserId",
      ]);
      expect(stopped?.payload).toMatchObject({ durationSeconds: seconds });
      expect(JSON.stringify([started, stopped])).not.toContain("a.example");
      expect(JSON.stringify([started, stopped])).not.toContain("10.0.0.1");
    },
  );
});
