import { Link } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2, PackageSearch, PhoneIncoming, Smartphone, Sparkles, Zap } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { phoneOffers } from "@/lib/sofizpay.functions";
import { Button } from "@/components/ui/button";
import { Mono, OperatorMark } from "@/components/status-badge";
import { OrderConfirm, OrderNotice, useOrderFlow } from "@/components/order-flow";
import { offerName, operatorForPhone, operators, profitFor, quickAmounts, rateFor, rechargeSchema } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";

type Operator = keyof typeof operators;
type PlanState = { phone: string; loading: boolean; message: string | null; list: { name: string; amount: number }[] };

/** The direct recharge frame: number, operator, amount, then one confirmed request. */
export function RechargeCard() {
  const flow = useOrderFlow();
  const mode = flow.mode;
  const s = mode.ready ? { min_amount: mode.min, max_amount: mode.max } : null;
  const [phone, setPhone] = useState("");
  const [operator, setOperator] = useState<Operator>("mobilis");
  const [amount, setAmount] = useState("");
  const [offer, setOffer] = useState("prepaid");
  const [plans, setPlans] = useState<PlanState | null>(null);
  const readOffers = useServerFn(phoneOffers);

  async function loadOffers() {
    if (!/^0[567]\d{8}$/.test(phone)) { setErrors({ phone: "أدخل الرقم كاملاً أولاً" }); return; }
    const asked = phone;
    setPlans({ phone: asked, loading: true, message: null, list: [] });
    try {
      const r = await readOffers({ data: { phone: asked } });
      setPlans({ phone: asked, loading: false, message: r.ok ? (r.offers.length ? null : "لا توجد عروض لهذا الرقم؛ يمكنه تلقي الفليكسي العادي") : r.message, list: r.offers });
    } catch (e) {
      setPlans({ phone: asked, loading: false, message: e instanceof Error ? e.message : "تعذر جلب العروض", list: [] });
    }
  }
  const isPlan = offer !== "prepaid";
  const [errors, setErrors] = useState<Record<string, string>>({});
  const rate = mode.rates ? rateFor(Number(amount) || 0, operator, mode.rules ?? [], mode.rates[operator]) : null;
  const profit = rate !== null && Number(amount) > 0 ? profitFor(Number(amount), rate) : null;
  const shortcuts = quickAmounts(s?.min_amount ?? null, s?.max_amount ?? null);

  function values() {
    return { internalId: flow.internalId, phone: phone.trim(), operator, amount: Number(amount), offer, confirmed: true as const };
  }

  function typePhone(raw: string) {
    const next = raw.replace(/\D/g, "");
    setPhone(next);
    if (next !== phone) { setOffer("prepaid"); setPlans(null); }
    const usual = operatorForPhone(next);
    if (usual && operatorForPhone(phone) !== usual) setOperator(usual);
  }

  function review(event: FormEvent) {
    event.preventDefault();
    flow.setNotice(null);
    const next: Record<string, string> = {};
    const parsed = rechargeSchema.safeParse(values());
    if (!parsed.success) for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
    const value = Number(amount);
    if (!next["amount"] && s) {
      if (s.min_amount !== null && value < s.min_amount) next["amount"] = `أدنى مبلغ ضبطته هو ${s.min_amount} دج`;
      if (s.max_amount !== null && value > s.max_amount) next["amount"] = `أقصى مبلغ ضبطته هو ${s.max_amount} دج`;
    }
    setErrors(next);
    if (Object.keys(next).length === 0) flow.open();
  }

  return (
    <section className="frame p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary"><PhoneIncoming className="size-5" /></span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold">فليكسي</h2>
          <p className="text-xs text-muted-foreground">{mode.rates ? "شحن مباشر يُخصم من رصيدك" : "شحن مباشر وحقيقي يُخصم من محفظتك"}</p>
        </div>
      </div>

      {!s && (
        <div className="mb-4 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
          {mode.rates ? "الشحن غير متاح الآن؛ تواصل مع المدير." : <>لم يُحفظ مفتاح بعد. <Link to="/settings" className="font-semibold text-primary underline">افتح إعدادات API</Link></>}
        </div>
      )}
      <OrderNotice notice={flow.notice} />

      <form onSubmit={review} noValidate className="space-y-4">
        <div>
          <label htmlFor="phone" className="sr-only">رقم الهاتف</label>
          <div className={cn("flex h-14 items-center gap-3 rounded-2xl border border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25", errors["phone"] && "border-destructive")}>
            <Smartphone className="size-5 shrink-0 text-muted-foreground" />
            <input id="phone" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={10} value={phone} onChange={(e) => typePhone(e.target.value)} placeholder="0XXXXXXXXX" aria-invalid={!!errors["phone"]} className="min-w-0 flex-1 bg-transparent font-mono text-lg tracking-wider outline-hidden placeholder:text-muted-foreground/50" />
            <span dir="ltr" className="shrink-0 text-xs tabular-nums text-muted-foreground">{phone.length}/10</span>
          </div>
          {errors["phone"] && <p className="mt-1 text-sm text-destructive">{errors["phone"]}</p>}
        </div>

        <div role="radiogroup" aria-label="شركة الاتصال" className="grid grid-cols-3 gap-2">
          {(Object.keys(operators) as Operator[]).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={operator === value} onClick={() => setOperator(value)} className={cn("flex items-center justify-center gap-2 rounded-2xl border px-2 py-2 text-sm font-medium transition-colors", operator === value ? "border-primary bg-primary-soft text-accent-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted")}>
              <OperatorMark operator={value} className="size-8 rounded-xl text-xs" />
              {operators[value]}
            </button>
          ))}
        </div>

        <div role="radiogroup" aria-label="نوع العرض" className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
          <button type="button" role="radio" aria-checked={!isPlan} onClick={() => setOffer("prepaid")} className={cn("rounded-xl py-2.5 text-sm font-semibold transition-colors", !isPlan ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            فليكسي عادي
          </button>
          {mode.rates
            ? <Link to="/my/catalog" className="rounded-xl py-2.5 text-center text-sm font-semibold text-muted-foreground hover:text-foreground">العروض</Link>
            : <Link to="/offers" className="rounded-xl py-2.5 text-center text-sm font-semibold text-muted-foreground hover:text-foreground">العروض</Link>}
        </div>

        <div className="rounded-2xl border border-border p-3">
          <Button type="button" variant="outline" onClick={loadOffers} disabled={plans?.loading} className="h-11 w-full rounded-xl">
            {plans?.loading ? <Loader2 className="size-4 animate-spin" /> : <PackageSearch className="size-4" />}
            {plans?.loading ? "جارٍ قراءة عروض الرقم… قد يستغرق دقيقة" : "جلب عروض هذا الرقم"}
          </Button>
          {plans?.message && <p className="mt-2 text-sm text-muted-foreground">{plans.message}</p>}
          {plans && plans.list.length > 0 && (
            <div role="radiogroup" aria-label="عروض الرقم" className="mt-3 grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
              {plans.list.map((p) => (
                <button key={p.name} type="button" role="radio" aria-checked={offer === p.name} onClick={() => { setOffer(p.name); setAmount(String(p.amount)); }} className={cn("min-w-0 rounded-xl border p-2.5 text-start transition-colors", offer === p.name ? "border-primary bg-primary-soft" : "border-border bg-card hover:bg-muted")}>
                  <span dir="ltr" className="block truncate text-sm font-semibold">{p.name}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{p.amount} دج</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="amount" className="sr-only">المبلغ بالدينار</label>
          <div className={cn("flex h-16 items-center gap-3 rounded-2xl border border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25", errors["amount"] && "border-destructive")}>
            <span className="shrink-0 text-sm text-muted-foreground">دج</span>
            <input id="amount" dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} readOnly={isPlan} placeholder="0" aria-invalid={!!errors["amount"]} className="min-w-0 flex-1 bg-transparent text-2xl font-bold tabular-nums outline-hidden placeholder:text-muted-foreground/40" />
          </div>
          {errors["amount"] ? (
            <p className="mt-1 text-sm text-destructive">{errors["amount"]}</p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              {s && (s.min_amount !== null || s.max_amount !== null)
                ? `الحدود: ${s.min_amount ?? "—"} إلى ${s.max_amount ?? "—"} دج`
                : mode.rates ? "" : "لم تضبط حدوداً للمبلغ؛ يمكنك ضبطها من الإعدادات."}
              {profit !== null && <span className="font-semibold text-success"> · ربحك {profit} دج ({rate}%)</span>}
            </p>
          )}
        </div>

        {!isPlan && shortcuts.length > 0 && (
          <div className="grid grid-cols-4 gap-2">
            {shortcuts.map((value) => (
              <button key={value} type="button" onClick={() => setAmount(String(value))} className={cn("rounded-2xl border py-2.5 text-sm font-semibold tabular-nums transition-colors", Number(amount) === value ? "border-primary bg-primary-soft text-accent-foreground" : "border-border bg-card hover:bg-muted")}>
                {value}
              </button>
            ))}
          </div>
        )}

        {!mode.rates && (
          <Link to="/offers" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
            <Sparkles className="size-4" />
            عروض الألعاب والتطبيقات المتوفرة لدى SofizPay
          </Link>
        )}

        <Button type="submit" size="lg" disabled={flow.busy || !s} className="h-14 w-full rounded-2xl text-base font-bold">
          <Zap className="size-5" />
          إرسال التعبئة
        </Button>
      </form>

      <OrderConfirm
        flow={flow}
        onConfirm={() => flow.submit({ action: "recharge", input: values() })}
        rows={[
          ["الهاتف", <Mono>{phone}</Mono>],
          ["المشغل", operators[operator]],
          ["المبلغ", <span className="font-semibold">{Number(amount)} دج</span>],
          ["العرض", isPlan ? <span dir="ltr">{offer}</span> : offerName(offer)],
          ...(profit !== null ? [["ربحك", <span className="font-semibold text-success">{profit} دج</span>] as [string, ReactNode]] : []),
        ]}
      />
    </section>
  );
}
