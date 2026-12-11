import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { Coins, HandCoins, Layers, Pencil, Plus, ScrollText, Search, UserPlus, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CustomerRules } from "@/components/customer-rules";
import { OperatorMark, PageHeader } from "@/components/status-badge";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { errorText } from "@/lib/admin-client";
import { useCategories } from "@/lib/catalog-client";
import { manageCustomers, pendingSignups } from "@/lib/customers.functions";
import { operatorName, PRODUCTS, readRates, type ProductCode } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => ({
    meta: [
      { title: "العملاء — SofizPay Flexy" },
      { name: "description", content: "دعوة العملاء بالبريد وتحديد نسبة ربح كل عميل في كل منتج وإدارة رصيده وأرباحه." },
      { property: "og:title", content: "العملاء — SofizPay Flexy" },
      { property: "og:description", content: "دعوة العملاء بالبريد وتحديد نسبة ربح كل عميل في كل منتج وإدارة رصيده وأرباحه." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CustomersPage,
});

type Customer = Tables<"customers">;
type RateText = Record<ProductCode, string>;
type Open = { kind: "invite"; email?: string } | { kind: "edit" | "topup" | "payout" | "debt"; customer: Customer } | null;
const money = new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 2 });
const emptyRates: RateText = { mobilis: "", djezzy: "", ooredoo: "", idoom: "", games: "", bills: "" };

function toRates(text: RateText) {
  return { mobilis: Number(text.mobilis || 0), djezzy: Number(text.djezzy || 0), ooredoo: Number(text.ooredoo || 0), idoom: Number(text.idoom || 0), games: Number(text.games || 0), bills: Number(text.bills || 0) };
}

function RateFields({ value, onChange }: { value: RateText; onChange: (next: RateText) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">نسبة ربحه في كل منتج (%)</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {PRODUCTS.map((code) => (
          <div key={code}>
            <Label htmlFor={`rate-${code}`} className="flex items-center gap-2 text-xs text-muted-foreground">
              <OperatorMark operator={code} className="size-5 text-[0.6rem]" />
              {operatorName(code)}
            </Label>
            <Input id={`rate-${code}`} dir="ltr" inputMode="decimal" placeholder="0" className="mt-1.5" value={value[code]} onChange={(e) => onChange({ ...value, [code]: e.target.value.replace(/[^\d.]/g, "") })} />
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function CustomersPage() {
  const manage = useServerFn(manageCustomers);
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["customers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("*").order("created_at", { ascending: false });
      if (error) throw new Error("تعذر تحميل العملاء");
      return data;
    },
  });
  const loadSignups = useServerFn(pendingSignups);
  const signups = useQuery({ queryKey: ["customers", "signups"], queryFn: () => loadSignups() });
  const categories = useCategories();
  const [search, setSearch] = useState("");
  const [rulesFor, setRulesFor] = useState<Customer | null>(null);
  const [phone, setPhone] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [rates, setRates] = useState<RateText>(emptyRates);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [active, setActive] = useState(true);

  function show(next: Open) {
    setError(null);
    setAmount("");
    setNote("");
    if (next?.kind === "invite") {
      // A new customer starts from each category's default rate.
      const preset = (code: ProductCode) => { const rate = categories.data?.find((c) => c.slug === code)?.default_percentage ?? 0; return rate ? String(rate) : ""; };
      setEmail(next.email ?? ""); setName(""); setPhone("");
      setRates({ mobilis: preset("mobilis"), djezzy: preset("djezzy"), ooredoo: preset("ooredoo"), idoom: preset("idoom"), games: preset("games"), bills: preset("bills") });
    }
    if (next?.kind === "edit") {
      const current = readRates(next.customer.rates);
      setName(next.customer.name);
      setPhone(next.customer.phone);
      setActive(next.customer.active);
      setRates({ mobilis: String(current.mobilis), djezzy: String(current.djezzy), ooredoo: String(current.ooredoo), idoom: String(current.idoom), games: String(current.games), bills: String(current.bills) });
    }
    setOpen(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!open) return;
    setError(null);
    const values = toRates(rates);
    if ((open.kind === "invite" || open.kind === "edit") && Object.values(values).some((n) => !Number.isFinite(n) || n < 0 || n > 100)) return setError("كل نسبة يجب أن تكون بين 0 و100.");
    if (open.kind === "invite" && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError("أدخل بريداً إلكترونياً صحيحاً.");
    const value = Number(amount || 0);
    if (((open.kind === "topup" || open.kind === "debt") && (!Number.isFinite(value) || value === 0)) || (open.kind === "payout" && !(value > 0))) return setError("أدخل مبلغاً صحيحاً.");
    setBusy(true);
    try {
      const result = await manage({
        data: open.kind === "invite"
          ? { action: "invite", input: { email: email.trim(), name: name.trim(), phone: phone.trim(), rates: values, balance: Math.max(0, value) } }
          : open.kind === "edit"
            ? { action: "update", id: open.customer.id, name: name.trim(), phone: phone.trim(), rates: values, active }
            : { action: open.kind, id: open.customer.id, amount: value, note: note.trim() },
      });
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      if (!result.ok && open.kind !== "invite") return setError(result.message);
      if (result.ok) toast.success(result.message); else toast.warning(result.message);
      setOpen(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const term = search.trim().toLowerCase();
  const shown = (list.data ?? []).filter((c) => !term || [c.name, c.email, c.phone].some((v) => v.toLowerCase().includes(term)));
  const titles = { invite: "دعوة عميل جديد", edit: "تعديل العميل", topup: "تعديل الرصيد", payout: "دفع الأرباح", debt: "ديون العميل" } as const;

  return (
    <>
      <PageHeader title="العملاء" description="أضف العميل ببريده وحدّد نسبه؛ تصله دعوة لتفعيل حسابه.">
        <Button onClick={() => show({ kind: "invite" })}><UserPlus className="size-4" />دعوة عميل</Button>
      </PageHeader>

      {(signups.data?.length ?? 0) > 0 && (
        <section className="frame mb-4 p-4 sm:p-5" aria-label="مسجلون غير مفعّلين">
          <h2 className="font-semibold">مسجلون غير مفعّلين</h2>
          <p className="mt-1 text-sm text-muted-foreground">أنشؤوا حساباً بأنفسهم ولا يمكنهم الشحن حتى تفعّلهم وتحدد نسبهم.</p>
          <ul className="mt-3 divide-y">
            {signups.data!.map((u) => (
              <li key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 sm:flex sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium" dir="ltr">{u.email}</p>
                  <p className="text-xs text-muted-foreground">
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">غير مفعّل</span>
                    {!u.confirmed && <span className="ms-2">البريد غير مؤكد</span>}
                  </p>
                </div>
                <Button size="sm" className="shrink-0" onClick={() => show({ kind: "invite", email: u.email })}><UserPlus className="size-4" />تفعيل ودعوة</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(list.data?.length ?? 0) > 0 && (
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute inset-y-0 right-4 my-auto size-4 text-muted-foreground" />
          <Input aria-label="بحث العملاء" placeholder="ابحث بالاسم أو البريد أو الهاتف" className="pr-10" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}

      {list.isPending ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-40 w-full rounded-3xl" />)}</div>
      ) : list.isError ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">{errorText(list.error)}</p>
      ) : shown.length === 0 && list.data.length > 0 ? (
        <p className="frame px-6 py-10 text-center text-sm text-muted-foreground">لا يوجد عميل بهذا الاسم أو البريد أو الهاتف.</p>
      ) : list.data.length === 0 ? (
        <div className="frame px-6 py-12 text-center">
          <p className="font-semibold">لا يوجد عملاء بعد</p>
          <p className="mt-1 text-sm text-muted-foreground">ادعُ أول عميل ببريده وحدّد نسبة ربحه في كل منتج.</p>
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {shown.map((customer) => {
            const current = readRates(customer.rates);
            return (
              <li key={customer.id} className="frame p-4 sm:p-5">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{customer.name || "بدون اسم"}</p>
                    <p dir="ltr" className="truncate text-end text-xs text-muted-foreground">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${!customer.active ? "bg-destructive/12 text-destructive" : customer.user_id ? "bg-success/12 text-success" : "bg-warning/15 text-warning"}`}>
                    {!customer.active ? "موقوف" : customer.user_id ? "مفعّل" : "لم يسجّل بعد"}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-muted px-3 py-2">
                    <p className="text-xs text-muted-foreground">الرصيد</p>
                    <p className="font-bold tabular-nums"><span dir="ltr">{money.format(Number(customer.balance))}</span> دج</p>
                  </div>
                  <div className="rounded-2xl bg-muted px-3 py-2">
                    <p className="text-xs text-muted-foreground">أرباح مستحقة</p>
                    <p className="font-bold tabular-nums text-success"><span dir="ltr">{money.format(Number(customer.earnings))}</span> دج</p>
                  </div>
                  <div className="rounded-2xl bg-muted px-3 py-2">
                    <p className="text-xs text-muted-foreground">الديون</p>
                    <p className={`font-bold tabular-nums ${Number(customer.debt) > 0 ? "text-destructive" : ""}`}><span dir="ltr">{money.format(Number(customer.debt))}</span> دج</p>
                  </div>
                </div>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {PRODUCTS.map((code) => (
                    <li key={code} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs">
                      <OperatorMark operator={code} className="size-4 text-[0.55rem]" />
                      {operatorName(code)} <span className="font-bold tabular-nums">{current[code]}%</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => show({ kind: "topup", customer })}><Wallet className="size-4" />الرصيد</Button>
                  <Button size="sm" variant="outline" onClick={() => show({ kind: "payout", customer })} disabled={Number(customer.earnings) <= 0}><Coins className="size-4" />دفع الأرباح</Button>
                  <Button size="sm" variant="outline" onClick={() => show({ kind: "edit", customer })}><Pencil className="size-4" />النسب والحالة</Button>
                  <Button size="sm" variant="outline" onClick={() => setRulesFor(customer)}><Layers className="size-4" />نسب حسب المبلغ</Button>
                  <Button size="sm" variant="outline" onClick={() => show({ kind: "debt", customer })}><HandCoins className="size-4" />الديون</Button>
                  <Button size="sm" variant="outline" asChild><Link to="/customers/$id/logs" params={{ id: customer.id }}><ScrollText className="size-4" />السجلات</Link></Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={open !== null} onOpenChange={(next) => { if (!next && !busy) setOpen(null); }}>
        <DialogContent dir="rtl">
          {open && (
            <form onSubmit={submit} noValidate className="space-y-4">
              <DialogHeader>
                <DialogTitle>{titles[open.kind]}</DialogTitle>
                <DialogDescription>
                  {open.kind === "invite" ? "تصله رسالة على بريده ليضع كلمة سره ويبدأ الشحن بالنسب التي تحددها هنا."
                    : open.kind === "edit" ? open.customer.email
                    : open.kind === "topup" ? `رصيده الآن ${money.format(Number(open.customer.balance))} دج. أدخل مبلغاً موجباً للإضافة أو سالباً للخصم.`
                    : open.kind === "debt" ? `دينه الآن ${money.format(Number(open.customer.debt))} دج. المبلغ الموجب يُضاف إلى رصيده ليشحن به ويبقى مسجلاً كدين حتى يسدده؛ المبلغ السالب يسجل تسديداً.`
                    : `أرباحه المستحقة ${money.format(Number(open.customer.earnings))} دج. سجّل ما دفعته له.`}
                </DialogDescription>
              </DialogHeader>

              {open.kind === "invite" && (
                <div>
                  <Label htmlFor="customer-email">البريد الإلكتروني</Label>
                  <Input id="customer-email" type="email" dir="ltr" autoComplete="off" className="mt-1.5" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              )}
              {(open.kind === "invite" || open.kind === "edit") && (
                <>
                  <div>
                    <Label htmlFor="customer-name">الاسم</Label>
                    <Input id="customer-name" className="mt-1.5" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="customer-phone">الهاتف (اختياري)</Label>
                    <Input id="customer-phone" dir="ltr" inputMode="tel" className="mt-1.5" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, ""))} />
                  </div>
                  <RateFields value={rates} onChange={setRates} />
                </>
              )}
              {open.kind === "edit" && (
                <div className="flex items-center justify-between rounded-2xl border px-4 py-3">
                  <Label htmlFor="customer-active">الحساب مفعّل ويستطيع الشحن</Label>
                  <Switch id="customer-active" dir="ltr" checked={active} onCheckedChange={setActive} />
                </div>
              )}
              {open.kind !== "edit" && (
                <div>
                  <Label htmlFor="customer-amount">{open.kind === "invite" ? "رصيد أولي (اختياري)" : "المبلغ بالدينار"}</Label>
                  <Input id="customer-amount" dir="ltr" inputMode="decimal" placeholder="0" className="mt-1.5" value={amount} onChange={(e) => setAmount(e.target.value.replace(open.kind === "topup" || open.kind === "debt" ? /[^\d.-]/g : /[^\d.]/g, ""))} />
                </div>
              )}
              {(open.kind === "topup" || open.kind === "payout" || open.kind === "debt") && (
                <div>
                  <Label htmlFor="customer-note">ملاحظة (اختياري)</Label>
                  <Input id="customer-note" className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              )}

              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(null)} disabled={busy}>تراجع</Button>
                <Button type="submit" disabled={busy}>
                  {open.kind === "invite" && <Plus className="size-4" />}
                  {busy ? "لحظة…" : open.kind === "invite" ? "إضافة وإرسال الدعوة" : "حفظ"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      {rulesFor && <CustomerRules customer={rulesFor} onClose={() => setRulesFor(null)} />}
    </>
  );
}
