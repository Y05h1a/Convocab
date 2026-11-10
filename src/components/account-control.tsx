"use client";
import { UserButton, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const { user, isLoaded, isSignedIn } = useUser();
  if (!isLoaded)
    return (
      <Button className="topbar-sign-in" disabled>
        {label}
      </Button>
    );
  if (!isSignedIn)
    return (
      <Button
        className="topbar-sign-in"
        onClick={() => router.push("/sign-in")}
      >
        {label}
      </Button>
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
