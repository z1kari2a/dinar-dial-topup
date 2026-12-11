import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { BadgeCheck, Copy, Download, Fingerprint, KeyRound, Mail, Phone, RefreshCw, Settings, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useCustomerData } from "@/lib/customer-client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/my/profile")({
  head: () => ({ meta: [{ title: "حسابي" }, { name: "description", content: "بيانات حسابك وإعداداته وتغيير كلمة المرور." }] }),
  component: ProfilePage,
});

const money = new Intl.NumberFormat("fr-DZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tabs = [
  { id: "personal", label: "شخصي", icon: UserRound },
  { id: "account", label: "الحساب", icon: ShieldCheck },
  { id: "security", label: "الأمان", icon: Settings },
] as const;
type Tab = (typeof tabs)[number]["id"];

function copy(value: string) {
  void navigator.clipboard.writeText(value).then(() => toast.success("تم النسخ"), () => toast.error("تعذر النسخ"));
}

function InfoCard({ icon: Icon, label, value, copyValue, tone = "bg-primary-soft text-primary" }: { icon: typeof Phone; label: string; value: ReactNode; copyValue?: string; tone?: string }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-4">
      <span className={cn("inline-flex size-11 items-center justify-center rounded-2xl", tone)}><Icon className="size-5" /></span>
      <div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-0.5 truncate font-semibold">{value}</p></div>
      {copyValue ? <Button type="button" variant="ghost" size="icon" aria-label={`نسخ ${label}`} onClick={() => copy(copyValue)}><Copy className="size-4" /></Button> : <span />}
    </div>
  );
}

function Row({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return <div className="flex items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="font-semibold">{title}</p><p className="mt-0.5 text-xs text-muted-foreground">{hint}</p></div><div className="shrink-0">{children}</div></div>;
}

function ProfilePage() {
  const account = useCustomerData();
  const [tab, setTab] = useState<Tab>("personal");
  const [userId, setUserId] = useState("");
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!userId) void supabase.auth.getUser().then(({ data }) => data.user && setUserId(data.user.id));

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!current) return setError("أدخل كلمة المرور الحالية.");
    if (password.length < 8) return setError("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
    if (password !== confirm) return setError("كلمتا المرور غير متطابقتين.");
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password, current_password: current });
    setBusy(false);
    if (updateError) return setError(updateError.code === "current_password_mismatch" || /current password/i.test(updateError.message) ? "كلمة المرور الحالية غير صحيحة." : updateError.code === "same_password" ? "اختر كلمة مرور مختلفة عن الحالية." : "تعذر تغيير كلمة المرور. حاول مرة أخرى.");
    setCurrent(""); setPassword(""); setConfirm("");
    toast.success("تم تغيير كلمة المرور");
  }

  if (account.isPending) return <Skeleton className="h-96 w-full rounded-3xl" />;
  const c = account.data?.customer;
  if (!c) return null;

  function exportData() {
    const blob = new Blob([JSON.stringify({ ...account.data, userId }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "my-account.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div className="space-y-4">
      <section className="frame p-6 text-center">
        <span dir="ltr" className="mx-auto inline-flex size-24 items-center justify-center rounded-full border-4 border-card bg-primary-soft text-3xl font-bold text-primary shadow-sm">{(c.name || c.email).slice(0, 2).toUpperCase()}</span>
        <h1 dir="auto" className="mt-3 text-2xl font-bold">{c.name || "عميل"}</h1>
        <span className={cn("mt-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold", c.active ? "bg-success/12 text-success" : "bg-destructive/10 text-destructive")}><BadgeCheck className="size-3.5" />{c.active ? "حساب مفعّل" : "حساب موقوف"}</span>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-4 text-center">
          <div><p className="text-xs text-muted-foreground">الرصيد</p><p dir="ltr" className="font-bold tabular-nums">{money.format(c.balance)}</p></div>
          <div><p className="text-xs text-muted-foreground">أرباحي</p><p dir="ltr" className="font-bold tabular-nums text-success">{money.format(c.earnings)}</p></div>
          <div><p className="text-xs text-muted-foreground">الدين</p><p dir="ltr" className="font-bold tabular-nums">{money.format(c.debt)}</p></div>
        </div>
      </section>

      <div role="tablist" aria-label="أقسام الحساب" className="frame grid grid-cols-3 gap-1 p-1.5">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("flex flex-col items-center gap-1 rounded-2xl py-2.5 text-xs text-muted-foreground", tab === id && "bg-primary-soft font-semibold text-primary")}><Icon className="size-5" />{label}</button>
        ))}
      </div>

      {tab === "personal" && (
        <section className="frame space-y-3 p-4 sm:p-6">
          <InfoCard icon={Mail} label="البريد الإلكتروني" value={<span dir="ltr">{c.email}</span>} copyValue={c.email} />
          <InfoCard icon={Phone} label="رقم الهاتف" value={<span dir="ltr">{c.phone || "—"}</span>} {...(c.phone ? { copyValue: c.phone } : {})} tone="bg-success/12 text-success" />
          <InfoCard icon={Fingerprint} label="معرف المستخدم" value={<span dir="ltr" className="font-mono text-sm">{userId ? `…${userId.slice(-12)}` : "—"}</span>} {...(userId ? { copyValue: userId } : {})} tone="bg-accent text-accent-foreground" />
          <Button variant="outline" className="w-full" disabled={account.isFetching} onClick={() => account.refetch()}><RefreshCw className={cn("size-4", account.isFetching && "animate-spin")} />تحديث</Button>
        </section>
      )}

      {tab === "account" && (
        <section className="frame divide-y px-4 sm:px-6">
          <Row title="حالة الحساب" hint={c.active ? "حسابك مفعّل ويمكنك الشحن" : "تواصل مع المدير للتفعيل"}><span className={cn("rounded-full px-3 py-1 text-xs font-semibold", c.active ? "bg-success/12 text-success" : "bg-destructive/10 text-destructive")}>{c.active ? "تم التحقق" : "موقوف"}</span></Row>
          <Row title="نسبك" hint={`الهاتف ${c.rates.mobilis}% · الألعاب ${c.rates.games}%`}><Wallet className="size-5 text-muted-foreground" /></Row>
          <Row title="تصدير البيانات" hint="تنزيل نسخة من بيانات حسابك"><Button variant="outline" size="sm" onClick={exportData}><Download className="size-4" />تصدير</Button></Row>
        </section>
      )}

      {tab === "security" && (
        <section className="frame p-4 sm:p-6">
          <h2 className="flex items-center gap-2 font-bold"><KeyRound className="size-5 text-primary" />تغيير كلمة المرور</h2>
          <form onSubmit={changePassword} className="mt-4 space-y-4">
            <div className="space-y-2"><Label htmlFor="current-password">كلمة المرور الحالية</Label><Input id="current-password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="new-password">كلمة المرور الجديدة</Label><Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="confirm-password">تأكيد كلمة المرور</Label><Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={busy} className="w-full">{busy ? "جارٍ الحفظ…" : "حفظ كلمة المرور"}</Button>
          </form>
        </section>
      )}
    </div>
  );
}
