import { describe, expect, it } from "vitest";
import { assertSignupAllowed } from "../signup-policy";

describe("assertSignupAllowed", () => {
  it("odrzuca rejestrację bez zaproszenia gdy publiczna wyłączona", () => {
    expect(() =>
      assertSignupAllowed({ publicSignup: false, hasInvitation: false }),
    ).toThrow(
      expect.objectContaining({
        status: "FORBIDDEN",
        statusCode: 403,
        body: expect.objectContaining({
          code: "SIGNUP_DISABLED",
          message: "Sign-up is disabled",
        }),
      }),
    );
  });

  it.each([
    [true, false],
    [false, true],
    [true, true],
  ])("pozwala (%s,%s)", (publicSignup, hasInvitation) => {
    expect(() =>
      assertSignupAllowed({ publicSignup, hasInvitation }),
    ).not.toThrow();
  });
});
