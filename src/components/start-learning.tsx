"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SignInButton, SignUpButton, useAuth } from "@clerk/nextjs";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

export const authPrivacy =
  "Convocab does not store your passwords or receive your Google or Microsoft password. Clerk manages sign-in and stores the account and session information needed to authenticate you. Convocab links your learning data to your account ID.";

export function StartLearning({
  auth,
  label = "Start learning",
  className,
}: {
  auth: boolean;
  label?: string;
  className?: string;
}) {
  return auth ? (
    <ConnectedStart label={label} className={className} />
  ) : (
    <Start signedIn={false} auth={false} label={label} className={className} />
  );
}
function ConnectedStart(props: { label: string; className?: string }) {
  const { isSignedIn, isLoaded } = useAuth();
  return <Start {...props} auth signedIn={!!isSignedIn} disabled={!isLoaded} />;
}
function Start({
  auth,
  signedIn,
  label,
  className,
  disabled,
}: {
  auth: boolean;
  signedIn: boolean;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button
        disabled={disabled}
        className={className}
        onClick={() => (signedIn ? router.push("/learn") : setOpen(true))}
      >
        {label}
        <ArrowRight size={18} />
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Make your learning yours"
        description="Sign in to keep your words, recordings, and lessons together across devices."
      >
        <div className="start-options">
          {auth ? (
            <div className="start-auth-actions">
              <SignInButton
                mode="modal"
                forceRedirectUrl="/learn"
                signUpForceRedirectUrl="/learn"
              >
                <Button onClick={() => setOpen(false)}>Sign in</Button>
              </SignInButton>
              <SignUpButton
                mode="modal"
                forceRedirectUrl="/learn"
                signInForceRedirectUrl="/learn"
              >
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Create an account
                </Button>
              </SignUpButton>
            </div>
          ) : (
            <p className="muted">
              Account sign-in is not configured on this installation. You can
              explore the local demo.
            </p>
          )}
          <div className="auth-privacy">
            <ShieldCheck size={20} aria-hidden="true" />
            <p>{authPrivacy}</p>
          </div>
          <button
            className="demo-continue"
            onClick={() => {
              setOpen(false);
              router.push("/learn");
            }}
          >
            Continue without an account <ArrowRight size={16} />
          </button>
          <p className="small muted">
            Demo words stay in this browser, without account sync. Guest imports
            use temporary server storage and expire with your 24-hour demo
            session. Signing in does not transfer demo data.
          </p>
        </div>
      </Dialog>
    </>
  );
}
