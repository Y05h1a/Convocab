import { SignIn, SignUp } from "@clerk/nextjs";
import { registrationMessage } from "@/lib/registration-policy";
import { registrationCapacity } from "@/lib/registration-capacity";
import { features } from "@/lib/config";
export async function AccountPage({ signUp = false }: { signUp?: boolean }) {
  const status = await registrationCapacity(signUp);
  return (
    <main className="account-page">
      <a href="/">← Convocab</a>
      <h1>{signUp ? "Create your account" : "Welcome back"}</h1>
      {(signUp || status !== "available") && (
        <p role="status">{registrationMessage[status]}</p>
      )}
      <div className="account-form">
        {features().auth &&
          (signUp ? (
            status === "available" && (
              <SignUp
                routing="path"
                path="/sign-up"
                signInUrl="/sign-in"
                forceRedirectUrl="/learn"
              />
            )
          ) : (
            <SignIn
              routing="path"
              path="/sign-in"
              signUpUrl="/sign-up"
              transferable={false}
              withSignUp={false}
              forceRedirectUrl="/learn"
            />
          ))}
      </div>
      <div className="account-links">
        {signUp && <a href="/sign-in">Sign in to an existing account</a>}
        <a href="/learn">Continue as a guest →</a>
        {signUp && status === "unavailable" && (
          <a href="/sign-up">Check availability again</a>
        )}
      </div>
      <details>
        <summary>Trouble signing in?</summary>
        <p>
          If sign-in or verification messages are temporarily limited, try again
          later or continue as a guest. If the sign-in page cannot connect, try
          another network.
        </p>
      </details>
    </main>
  );
}
