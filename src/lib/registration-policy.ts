export type RegistrationStatus = "available" | "full" | "unavailable";
export const registrationMessage: Record<RegistrationStatus, string> = {
  available: "Account places are limited. You can also continue as a guest.",
  full: "All demo account places are taken. Existing users can still sign in. Please continue as a guest.",
  unavailable:
    "We couldn't check account availability. Try again shortly, sign in to an existing account, or continue as a guest.",
};
