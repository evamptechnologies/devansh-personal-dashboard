import { useState } from "react";
import { toast } from "sonner";
import { Bell, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import logoUrl from "@/assets/logo.png";

export function AuthScreen({ isDark }: { isDark: boolean }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (!email.trim() || !password) {
      toast.error("Enter your email and password");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (data.session) {
          toast.success("Account created — you're in!");
        } else {
          toast.success("Account created. Check your email to confirm, then sign in.");
          setMode("signin");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div
        className={`w-full max-w-sm rounded-2xl p-6 shadow-lg ring-1 backdrop-blur ${
          isDark ? "bg-white/5 ring-white/10" : "bg-white/80 ring-white"
        }`}
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ring-1 ${
              isDark ? "bg-white/10 ring-white/20" : "bg-white ring-white"
            }`}
          >
            <img src={logoUrl} alt="Planner-Todo logo" className="h-11 w-11 object-contain" />
          </div>
          <div
            className={`mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium shadow-sm ring-1 ${
              isDark
                ? "bg-white/10 text-fuchsia-200 ring-white/10"
                : "bg-white/60 text-indigo-700 ring-indigo-100"
            }`}
          >
            <Bell className="h-3.5 w-3.5" /> Planner-Todo
          </div>
          <h1 className={`mt-2 text-2xl font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h1>
          <p className={`mt-1 text-sm ${isDark ? "text-indigo-200/80" : "text-slate-600"}`}>
            Your boards sync to every device you sign in on.
          </p>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="auth-email">Email</Label>
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="auth-password">Password</Label>
            <Input
              id="auth-password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <Button
            type="submit"
            disabled={busy}
            className="w-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white hover:from-indigo-600 hover:to-fuchsia-600"
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "signin" ? "Sign in" : "Sign up"}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          className={`mt-4 w-full text-center text-sm font-medium ${
            isDark ? "text-fuchsia-200 hover:text-white" : "text-indigo-600 hover:text-indigo-800"
          }`}
        >
          {mode === "signin"
            ? "New here? Create an account"
            : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}
