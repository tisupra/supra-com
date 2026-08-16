import { redirect } from "next/navigation";
import { currentUser, landingFor, userCount } from "@/lib/auth";
import { LoginForm, SetupForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect(landingFor(user.role));

  const firstRun = userCount() === 0;

  return (
    <div style={{ minHeight: "100vh", display: "flex" }}>
      {/* left: brand panel */}
      <div
        style={{
          flex: "1 1 0", background: "var(--sb)", color: "#fff", padding: "48px 44px",
          display: "flex", flexDirection: "column", justifyContent: "space-between",
        }}
        className="max-md:hidden"
      >
        <div>
          <div style={{ fontSize: 19, fontWeight: 660, letterSpacing: "-.3px" }}>Georgian Supra</div>
          <div style={{ fontSize: 11, color: "#9aa0a8", letterSpacing: ".6px", textTransform: "uppercase", fontWeight: 560, marginTop: 4 }}>
            Operations Intelligence
          </div>
        </div>
        <div style={{ maxWidth: 380 }}>
          <p style={{ fontSize: 20, lineHeight: 1.45, fontWeight: 500, letterSpacing: "-.3px" }}>
            Every number here is built from one two-minute form at the end of service.
          </p>
          <p style={{ fontSize: 13, color: "#9aa0a8", lineHeight: 1.6, marginTop: 16 }}>
            Revenue, guests, break-even, and a record of every decision you have taken and whether it worked.
          </p>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {["#2a78d6", "#1baf7a", "#eda100", "#eb6834", "#e87ba4"].map((c) => (
            <span key={c} style={{ width: 34, height: 4, borderRadius: 2, background: c }} />
          ))}
        </div>
      </div>

      {/* right: form */}
      <div style={{ flex: "0 0 460px", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", padding: 32 }}
        className="max-md:flex-1">
        <div style={{ width: "100%", maxWidth: 340 }}>
          <h1 style={{ fontSize: 21, fontWeight: 670, letterSpacing: "-.5px" }}>
            {firstRun ? "Set up your account" : "Sign in"}
          </h1>
          <p style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 6, marginBottom: 22, lineHeight: 1.5 }}>
            {firstRun
              ? "No accounts exist yet. Create the owner account to get started — this only happens once."
              : "Enter the email and password you were given."}
          </p>
          {firstRun ? <SetupForm /> : <LoginForm />}
        </div>
      </div>
    </div>
  );
}
