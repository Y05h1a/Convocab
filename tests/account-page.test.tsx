import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
const mocks = vi.hoisted(() => ({ status: "full" }));
vi.mock("../src/lib/registration-capacity", () => ({
  registrationCapacity: async () => mocks.status,
}));
vi.mock("../src/lib/config", () => ({ features: () => ({ auth: true }) }));
vi.mock("@clerk/nextjs", () => ({
  SignUp: () => <div>Registration form</div>,
  SignIn: (props: { transferable: boolean }) => (
    <div>Existing sign-in {String(props.transferable)}</div>
  ),
}));
import { AccountPage } from "../src/components/account-page";
it("shows capacity warning before registration and keeps existing sign-in available", async () => {
  for (const status of ["full", "unavailable"]) {
    mocks.status = status;
    const html = renderToStaticMarkup(await AccountPage({ signUp: true }));
    expect(html).not.toContain("Registration form");
    expect(html).toContain("Continue as a guest");
    expect(renderToStaticMarkup(await AccountPage({}))).toContain(
      "Existing sign-in false",
    );
  }
  mocks.status = "available";
  expect(renderToStaticMarkup(await AccountPage({ signUp: true }))).toContain(
    "Registration form",
  );
});
