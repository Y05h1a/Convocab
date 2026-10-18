"use client";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { Button } from "./ui/button";

export function AccountControl({
  enabled,
  label = "Log in",
}: {
  enabled: boolean;
  label?: string;
}) {
  return enabled ? (
    <ConnectedAccount label={label} />
  ) : (
    <Button
      className="topbar-sign-in"
      disabled
      title="Sign-in is not configured on this installation"
    >
      {label}
    </Button>
  );
}
function ConnectedAccount({ label }: { label: string }) {
  const { user, isLoaded, isSignedIn } = useUser();
  if (!isLoaded)
    return (
      <Button className="topbar-sign-in" disabled>
        {label}
      </Button>
    );
  if (!isSignedIn)
    return (
      <SignInButton
        mode="modal"
        forceRedirectUrl="/learn"
        signUpForceRedirectUrl="/learn"
      >
        <Button className="topbar-sign-in">{label}</Button>
      </SignInButton>
    );
  const name = user.username || user.firstName || "My account";
  return (
    <div className="header-account">
      <span className="header-account-name" title={name}>
        {name}
      </span>
      <UserButton />
    </div>
  );
}
