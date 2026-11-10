"use client";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="account-page">
      <h1>We couldn't open this page</h1>
      <p>Convocab is temporarily unavailable. Sorry for the inconvenience.</p>
      <button onClick={retry}>Try again</button>
      <a href="/">Back to home</a>
    </main>
  );
}
