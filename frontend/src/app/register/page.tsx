"use client";
import { useState } from "react";
import { auth as authApi, users as usersApi, setTokens } from "@/lib/api";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Zap, Loader2 } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"org" | "account">("org");
  const [orgId, setOrgId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [orgForm, setOrgForm] = useState({ name: "", slug: "" });
  const [userForm, setUserForm] = useState({ name: "", email: "", password: "" });

  async function handleOrg(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const org = await usersApi.createOrg(orgForm);
      setOrgId(org.id);
      setStep("account");
    } catch (err: any) {
      setError(err.message || "Failed to create organisation");
    } finally {
      setLoading(false);
    }
  }

  async function handleAccount(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { user, accessToken, refreshToken } = await authApi.register({
        ...userForm, role: "owner", organizationId: orgId,
      });
      setTokens(accessToken, refreshToken);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-secondary/30 px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5 justify-center mb-8">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <span className="font-serif text-xl">EduBoard AI</span>
        </div>

        <div className="bg-card border rounded-2xl p-8 shadow-sm">
          {/* Steps */}
          <div className="flex items-center gap-2 mb-6">
            {["org","account"].map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
                  step === s ? "bg-primary text-white" :
                  (i === 0 && step === "account") ? "bg-primary/20 text-primary" : "bg-secondary text-muted-foreground"
                }`}>{i+1}</div>
                <span className="text-xs text-muted-foreground">{i === 0 ? "Your institute" : "Your account"}</span>
                {i === 0 && <div className="flex-1 h-px bg-border w-4" />}
              </div>
            ))}
          </div>

          {error && <div className="bg-destructive/10 text-destructive text-sm px-3 py-2 rounded-lg mb-4">{error}</div>}

          {step === "org" ? (
            <form onSubmit={handleOrg} className="space-y-4">
              <h1 className="text-lg font-semibold mb-4">Create your institute</h1>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Institute name</label>
                <input type="text" value={orgForm.name} onChange={e => setOrgForm(f => ({ ...f, name: e.target.value, slug: e.target.value.toLowerCase().replace(/\s+/g,"-").replace(/[^a-z0-9-]/g,"") }))}
                  placeholder="Bright Minds Academy" required
                  className="w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">URL slug</label>
                <div className="flex items-center border rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-primary/30">
                  <span className="px-3 text-xs text-muted-foreground bg-secondary border-r h-10 flex items-center">eduboard.in/</span>
                  <input type="text" value={orgForm.slug} onChange={e => setOrgForm(f => ({ ...f, slug: e.target.value }))}
                    placeholder="bright-minds" required pattern="[a-z0-9-]+"
                    className="flex-1 h-10 px-3 bg-background text-sm focus:outline-none" />
                </div>
              </div>
              <button type="submit" disabled={loading}
                className="w-full h-10 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Continue
              </button>
            </form>
          ) : (
            <form onSubmit={handleAccount} className="space-y-4">
              <h1 className="text-lg font-semibold mb-4">Create your account</h1>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Full name</label>
                <input type="text" value={userForm.name} onChange={e => setUserForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Rajesh Kumar" required
                  className="w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Email</label>
                <input type="email" value={userForm.email} onChange={e => setUserForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="you@institute.com" required
                  className="w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Password</label>
                <input type="password" value={userForm.password} onChange={e => setUserForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="Min 8 characters" required minLength={8}
                  className="w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <button type="submit" disabled={loading}
                className="w-full h-10 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Create account
              </button>
            </form>
          )}
          <p className="text-sm text-center text-muted-foreground mt-5">
            Already have an account? <Link href="/login" className="text-primary font-medium hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
