import { registrationMessage } from "./registration-policy";
// Clerk translateError resolves unstable__errors by API code, including keys newer
// than the SDK's localization type. Hosted OAuth/network pages remain external.
export const accountLocalization = {
  unstable__errors: {
    too_many_requests: "Sign-in is busy. Please wait a moment and try again.",
    user_locked:
      "Too many sign-in attempts. Please try again later or continue as a guest.",
    verification_code_rate_limit_exceeded:
      "Too many verification code requests. Please wait before trying again.",
    verification_code_too_many_attempts:
      "Too many verification attempts. Please wait before trying again.",
    verification_code_too_many_requests:
      "Please wait at least 30 seconds before requesting another code.",
    dev_monthly_sms_limit_exceeded:
      "The demo's shared monthly text-message allowance is used up. Use another sign-in method or continue as a guest.",
    user_quota_exceeded: registrationMessage.full,
    signup_rate_limit_exceeded:
      "Account creation is temporarily busy. Try again later or continue as a guest.",
    dev_daily_email_recipient_limit_exceeded:
      "The demo's shared daily verification email limit is reached. Try after midnight UTC or continue as a guest.",
    dev_monthly_email_limit_exceeded:
      "The demo's shared monthly verification email allowance is used up. Please continue as a guest.",
    dev_email_provider_blocked:
      "Verification emails cannot reach this email provider. Try another email address or continue as a guest.",
    action_blocked:
      "Sign-in is temporarily restricted. Please try again later or continue as a guest.",
    too_many_unverified_identifications:
      "Too many verification attempts are pending. Complete one before trying again.",
    captcha_unavailable:
      "The sign-in check is unavailable. Please try again later.",
    protect_check_timed_out: "The sign-in check timed out. Please try again.",
    protect_check_script_load_failed:
      "The sign-in check could not load. Try another network or continue as a guest.",
    avatar_file_size_exceeded:
      "This profile image is too large. Choose a smaller image.",
  },
};
