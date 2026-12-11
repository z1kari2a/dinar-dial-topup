import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { MIN_PASSWORD } from "@/lib/sofizpay";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "كلمة سر جديدة — SofizPay Flexy" },
      { name: "description", content: "تعيين كلمة سر جديدة لحساب لوحة SofizPay Flexy." },
      { property: "og:title", content: "كلمة سر جديدة — SofizPay Flexy" },
      { property: "og:description", content: "تعيين كلمة سر جديدة لحساب لوحة SofizPay Flexy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The recovery link signs the visitor in; wait briefly for that session to appear.
    const timer = setTimeout(() => {
      void supabase.auth.getSession().then(({ data }) => setReady(!!data.session));
    }, 600);
    return () => clearTimeout(timer);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`كلمة السر يجب ألا تقل عن ${MIN_PASSWORD} أحرف.`);
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError("تعذر حفظ كلمة السر. اطلب رابطاً جديداً وحاول مجدداً.");
    void navigate({ to: "/dashboard" });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-bold text-foreground">كلمة سر جديدة</h1>
        {ready === null ? (
          <p className="mt-4 text-sm text-muted-foreground">جارٍ التحقق من الرابط…</p>
        ) : !ready ? (
          <>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">الرابط غير صالح أو انتهت مدته. اطلب رابطاً جديداً من صفحة الدخول.</p>
            <Button asChild variant="outline" className="mt-4 w-full"><Link to="/auth">صفحة الدخول</Link></Button>
          </>
        ) : (
          <form onSubmit={submit} noValidate className="mt-4 space-y-4">
            <div>
              <Label htmlFor="new-password">كلمة السر الجديدة</Label>
              <Input id="new-password" type="password" dir="ltr" autoComplete="new-password" className="mt-1.5" value={password} onChange={(e) => setPassword(e.target.value)} />
              <p className="mt-1 text-xs text-muted-foreground">{MIN_PASSWORD} أحرف على الأقل.</p>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ كلمة السر"}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
