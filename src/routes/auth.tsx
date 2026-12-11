import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { MailCheck, ShieldCheck } from "lucide-react";
import { TelecomLogoStrip } from "@/components/brand-logos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { useBrand } from "@/lib/catalog-client";
import { reportLoginProblem } from "@/lib/customers.functions";
import { MIN_PASSWORD, reportSchema } from "@/lib/sofizpay";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "تسجيل الدخول — SofizPay Flexy" },
      { name: "description", content: "دخول خاص بمدير لوحة SofizPay Flexy." },
      { property: "og:title", content: "تسجيل الدخول — SofizPay Flexy" },
      { property: "og:description", content: "دخول خاص بمدير لوحة SofizPay Flexy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";
const copy: Record<Mode, { title: string; submit: string }> = {
  signup: { title: "إنشاء حساب", submit: "إنشاء الحساب" },
  signin: { title: "تسجيل الدخول", submit: "دخول" },
  forgot: { title: "استرجاع كلمة السر", submit: "أرسل رابط الاسترجاع" },
};

function AuthPage() {
  const navigate = useNavigate();
  const brand = useBrand();
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/dashboard" });
    });
  }, [navigate]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setSent(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) return setError("أدخل بريداً إلكترونياً صحيحاً.");
    if (mode !== "forgot" && password.length < MIN_PASSWORD) return setError(`كلمة السر يجب ألا تقل عن ${MIN_PASSWORD} أحرف.`);
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: `${window.location.origin}/auth` } });
        if (error) return setError(error.message.includes("registered") ? "هذا البريد مسجّل من قبل. سجّل الدخول." : "تعذر إنشاء الحساب. حاول مجدداً.");
        if (data.session) return void navigate({ to: "/dashboard" });
        setSent("أرسلنا رابط تأكيد إلى بريدك. افتحه لتفعيل الحساب ثم سجّل الدخول.");
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) return setError(error.message.includes("confirmed") ? "أكّد بريدك أولاً من الرابط المرسل إليك." : "البريد أو كلمة السر غير صحيحة.");
        void navigate({ to: "/dashboard" });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) return setError("تعذر إرسال الرابط. حاول بعد قليل.");
        setSent("إن كان البريد مسجّلاً فسيصلك رابط لتعيين كلمة سر جديدة.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    setError(null);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/auth` });
    if (result.error) {
      setError("تعذر الدخول بحساب Google. حاول مجدداً.");
      setBusy(false);
      return;
    }
    if (!result.redirected) void navigate({ to: "/dashboard" });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-8">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <p className="font-bold text-foreground">{brand.name}</p>
            <p className="text-xs text-muted-foreground">{brand.tagline}</p>
          </div>
        </div>

        {mode !== "forgot" && (
          <div role="tablist" className="mt-6 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-medium">
            {(["signup", "signin"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => switchMode(m)} className={`rounded-md py-2 transition-colors ${mode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>
                {copy[m].title}
              </button>
            ))}
          </div>
        )}

        <h1 className="mt-5 text-xl font-bold text-foreground">{copy[mode].title}</h1>

        {sent ? (
          <div role="status" className="mt-4 flex items-start gap-3 rounded-md bg-success/10 p-4 text-sm text-foreground">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-success" />
            <p className="leading-6">{sent}</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-4 space-y-4">
            <div>
              <Label htmlFor="email">البريد الإلكتروني</Label>
              <Input id="email" type="email" dir="ltr" autoComplete="email" className="mt-1.5" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {mode !== "forgot" && (
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">كلمة السر</Label>
                  {mode === "signin" && (
                    <button type="button" onClick={() => switchMode("forgot")} className="text-xs text-primary hover:underline">نسيت كلمة السر؟</button>
                  )}
                </div>
                <Input id="password" type="password" dir="ltr" autoComplete={mode === "signup" ? "new-password" : "current-password"} className="mt-1.5" value={password} onChange={(e) => setPassword(e.target.value)} />
                {mode === "signup" && <p className="mt-1 text-xs text-muted-foreground">{MIN_PASSWORD} أحرف على الأقل.</p>}
              </div>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "لحظة…" : copy[mode].submit}</Button>
          </form>
        )}

        {mode === "forgot" || sent ? (
          <button onClick={() => switchMode("signin")} className="mt-4 w-full text-center text-sm text-primary hover:underline">العودة إلى تسجيل الدخول</button>
        ) : (
          <>
            <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />أو<span className="h-px flex-1 bg-border" />
            </div>
            <Button variant="outline" className="w-full" onClick={google} disabled={busy}>المتابعة بحساب Google</Button>
          </>
        )}
        <LoginReport email={email} />
        <div className="mt-5 border-t pt-4">
          <TelecomLogoStrip />
          <p className="mt-2 text-center text-[0.7rem] text-muted-foreground">شحن الهاتف وإنترنت Idoom من مكان واحد</p>
        </div>
      </div>
    </main>
  );
}

/** Lets someone who cannot get in send the error he saw to the admin. */
function LoginReport({ email }: { email: string }) {
  const send = useServerFn(reportLoginProblem);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = reportSchema.safeParse({ email: email.trim(), message });
    if (!parsed.success) return setNote({ ok: false, text: "اكتب رسالة الخطأ التي ظهرت لك." });
    setBusy(true);
    try {
      const result = await send({ data: parsed.data });
      setNote({ ok: result.ok, text: result.message });
      if (result.ok) setMessage("");
    } catch {
      setNote({ ok: false, text: "تعذر الإرسال؛ حاول لاحقاً." });
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-5 w-full text-center text-xs text-muted-foreground hover:underline">مشكلة في الدخول؟ أرسل لنا رسالة الخطأ</button>;
  return (
    <form onSubmit={submit} noValidate className="mt-5 space-y-3 border-t pt-4">
      <Label htmlFor="report-message">رسالة الخطأ التي ظهرت لك</Label>
      <textarea id="report-message" rows={3} maxLength={600} className="w-full rounded-xl border bg-background px-3 py-2 text-sm" value={message} onChange={(e) => setMessage(e.target.value)} />
      {note && <p role={note.ok ? "status" : "alert"} className={`text-sm ${note.ok ? "text-success" : "text-destructive"}`}>{note.text}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>{busy ? "جارٍ الإرسال…" : "إرسال البلاغ"}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
      </div>
    </form>
  );
}
