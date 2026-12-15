import { APIError } from "better-auth/api";

interface SignupPolicyInput {
  publicSignup: boolean;
  hasInvitation: boolean;
}

export function assertSignupAllowed({
  publicSignup,
  hasInvitation,
}: SignupPolicyInput): void {
  if (!publicSignup && !hasInvitation) {
    throw new APIError("FORBIDDEN", {
      code: "SIGNUP_DISABLED",
      message: "Sign-up is disabled",
    });
  }
}
