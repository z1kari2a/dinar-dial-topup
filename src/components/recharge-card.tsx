import { Link } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useDeferredValue, useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2, PhoneIncoming, Sparkles, Zap } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { phoneOffers } from "@/lib/sofizpay.functions";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logos";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Mono } from "@/components/status-badge";
import { OrderConfirm, OrderNotice, useOrderFlow } from "@/components/order-flow";
import { offerName, operatorForPhone, operators, profitFor, quickAmounts, rateFor, rechargeSchema } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";

type Operator = keyof typeof operators;
type PlanState = { phone: string; loading: boolean; message: string | null; list: { name: string; amount: number }[]; extras: string[] };
type PlanResult = Omit<PlanState, "phone" | "loading">;

/** Session cache: one request per number, shared by in-flight and finished reads. */
const offerCache = new Map<string, Promise<PlanResult>>();
/** Offer cards carry their network colour on the leading edge. */
const opTone: Record<Operator, string> = { mobilis: "border-op-mobilis/40 border-s-op-mobilis", djezzy: "border-op-djezzy/40 border-s-op-djezzy", ooredoo: "border-op-ooredoo/40 border-s-op-ooredoo" };
const FULL_PHONE = /^0[567]\d{8}$/;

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

  const [attempt, setAttempt] = useState(0);
  const [planQuery, setPlanQuery] = useState("");
  const deferredQuery = useDeferredValue(planQuery);
  // Sort once per result and keep a lowercase search key, so typing only filters.
  const sortedPlans = useMemo(() => (plans?.list ?? []).map((p) => ({ ...p, key: `${p.name} ${p.amount}`.toLowerCase() })).sort((a, b) => a.amount - b.amount), [plans?.list]);
  const shownPlans = useMemo(() => { const q = deferredQuery.trim().toLowerCase(); return q ? sortedPlans.filter((p) => p.key.includes(q)) : sortedPlans; }, [sortedPlans, deferredQuery]);
  const [tab, setTab] = useState<"flexy" | "plans" | "line">("flexy");

  // Prefetch quietly as soon as the number is complete; results for an edited number are ignored.
  useEffect(() => {
    if (!FULL_PHONE.test(phone)) { setPlans(null); return; }
    const asked = phone;
    let live = true;
    let job = offerCache.get(asked);
    if (!job) {
      const read = () => readOffers({ data: { phone: asked } });
      // One quiet automatic retry when the operator does not answer in time.
      job = read()
        .then((r) => (!r.ok && /لم تردّ/.test(r.message ?? "") ? read() : r))
        .then((r): PlanResult => ({ message: r.ok ? (r.offers.length ? null : "لا توجد عروض لهذا الرقم؛ يمكنه تلقي الفليكسي العادي") : r.message, list: r.ok ? r.offers : [], extras: r.ok ? r.extras : [] }))
        .catch((e): PlanResult => ({ message: e instanceof Error ? e.message : "تعذر جلب العروض", list: [], extras: [] }));
      offerCache.set(asked, job);
      // Failed reads are not cached, so the number can be retried later.
      job.then((r) => { if (r.list.length === 0 && r.message && !r.message.startsWith("لا توجد")) offerCache.delete(asked); });
    }
    setPlans({ phone: asked, loading: true, message: null, list: [], extras: [] });
    job.then((r) => { if (live) setPlans({ phone: asked, loading: false, ...r }); });
    return () => { live = false; };
  }, [phone, readOffers, attempt]);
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
    if (next !== phone && isPlan) { setOffer("prepaid"); setAmount(""); }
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
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger type="button" aria-label={`الشبكة: ${operators[operator]} (تغيير)`} className="-ms-2 flex shrink-0 items-center gap-1 rounded-xl p-1 hover:bg-muted">
                <BrandLogo name={operator} decorative eager className="size-9 rounded-xl" />
                <ChevronDown className="size-4 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {(Object.keys(operators) as Operator[]).map((value) => (
                  <DropdownMenuItem key={value} onSelect={() => setOperator(value)} className={cn("gap-2", operator === value && "bg-muted font-semibold")}>
                    <BrandLogo name={value} decorative className="size-7 rounded-lg" />
                    {operators[value]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <input id="phone" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={10} value={phone} onChange={(e) => typePhone(e.target.value)} placeholder="0XXXXXXXXX" aria-invalid={!!errors["phone"]} className="min-w-0 flex-1 bg-transparent font-mono text-lg tracking-wider outline-hidden placeholder:text-muted-foreground/50" />
            <span dir="ltr" className="shrink-0 text-xs tabular-nums text-muted-foreground">{phone.length}/10</span>
          </div>
          {errors["phone"] && <p className="mt-1 text-sm text-destructive">{errors["phone"]}</p>}
        </div>

        <div role="tablist" aria-label="نوع الشحن" className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
          <button type="button" role="tab" aria-selected={tab === "flexy"} onClick={() => { setTab("flexy"); if (isPlan) { setOffer("prepaid"); setAmount(""); } }} className={cn("rounded-xl py-2.5 text-sm font-semibold transition-colors", tab === "flexy" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            فليكسي عادي
          </button>
          <button type="button" role="tab" aria-selected={tab === "plans"} onClick={() => setTab("plans")} className={cn("rounded-xl py-2.5 text-sm font-semibold transition-colors", tab === "plans" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            عروض الرقم
          </button>
          <button type="button" role="tab" aria-selected={tab === "line"} onClick={() => { setTab("line"); if (isPlan) { setOffer("prepaid"); setAmount(""); } }} className={cn("rounded-xl py-2.5 text-sm font-semibold transition-colors", tab === "line" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            عروض الخط
          </button>
        </div>

        {tab === "line" && (
          <div className="rounded-2xl border border-border p-3">
            {!FULL_PHONE.test(phone) ? (
              <p className="text-sm text-muted-foreground">يرجى كتابة رقم الهاتف أولاً لعرض باقاته</p>
            ) : plans?.loading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />جارٍ استخراج عروض الخط...</p>
            ) : !plans || plans.extras.length === 0 ? (
              <>
                <p className="text-sm text-muted-foreground">{plans?.message && plans.list.length === 0 ? plans.message : "لا توجد عروض إضافية على هذا الخط"}</p>
                {plans?.message && !plans.message.startsWith("لا توجد") && plans.list.length === 0 && (
                  <button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-sm font-semibold text-primary hover:underline">إعادة المحاولة</button>
                )}
              </>
            ) : (
              <>
                <p className="mb-2 rounded-xl bg-warning/10 px-3 py-2 text-xs leading-5">عروض يوفّرها المتعامل على هذا الخط ولا تُشحن آلياً. اشحن للزبون رصيداً عادياً، ثم يفعّلها بنفسه من قائمة الشريحة.</p>
                <ul aria-label="عروض الخط" className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto rounded-2xl border border-border bg-muted/40 p-2">
                  {plans.extras.map((name) => (
                    <li key={name} className={cn("flex min-h-11 items-center justify-center rounded-xl border border-dashed border-s-4 bg-card px-2 py-1.5 text-center", opTone[operator])}>
                      <span dir="ltr" className="block w-full truncate text-[12px] font-medium leading-tight">{name}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => setTab("flexy")} className="mt-2 text-sm font-semibold text-primary hover:underline">اشحن رصيداً عادياً لتفعيلها</button>
              </>
            )}
          </div>
        )}

        {tab === "plans" && (
          <div className="rounded-2xl border border-border p-3">
            {!FULL_PHONE.test(phone) ? (
              <p className="text-sm text-muted-foreground">يرجى كتابة رقم الهاتف أولاً لعرض باقاته</p>
            ) : plans?.loading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />جارٍ استخراج عروض الرقم...</p>
            ) : (
              <>
                {plans?.message && <p className="text-sm text-muted-foreground">{plans.message}</p>}
                {plans?.message && !plans.message.startsWith("لا توجد") && plans.list.length === 0 && (
                  <button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-sm font-semibold text-primary hover:underline">إعادة المحاولة</button>
                )}
                {plans && plans.list.length > 0 && (
                  <div role="radiogroup" aria-label="عروض الرقم" className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto rounded-2xl border border-border bg-muted/40 p-2">
                    {plans.list.length > 6 && (
                      <input type="search" value={planQuery} onChange={(e) => setPlanQuery(e.target.value)} placeholder="ابحث عن باقة أو سعر" aria-label="ابحث في عروض الرقم" className="col-span-2 h-10 rounded-xl border border-input bg-card px-3 text-sm outline-hidden focus:border-ring" />
                    )}
                    {shownPlans.length === 0 && <p className="col-span-2 text-sm text-muted-foreground">لا توجد باقة تطابق البحث</p>}
                    {shownPlans.map((p) => (
                      <button key={p.name} type="button" role="radio" aria-checked={offer === p.name} onClick={() => { setOffer(p.name); setAmount(String(p.amount)); }} className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center rounded-xl border border-s-4 px-2 py-1.5 text-center shadow-xs transition-colors", opTone[operator], offer === p.name ? "bg-primary-soft ring-2 ring-primary/40" : "bg-card hover:bg-muted")}>
                        <span dir="ltr" className="block w-full truncate text-[13px] font-semibold leading-tight">{p.name}</span>
                        <span className="text-[11px] tabular-nums text-muted-foreground"><span dir="ltr">{p.amount}</span> دج</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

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

        {tab === "flexy" && shortcuts.length > 0 && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [&>*]:shrink-0">
            {shortcuts.map((value) => (
              <button key={value} type="button" onClick={() => setAmount(String(value))} className={cn("rounded-full border px-4 py-2 text-sm font-semibold tabular-nums transition-colors", Number(amount) === value ? "border-primary bg-primary-soft text-accent-foreground" : "border-border bg-card hover:bg-muted")}>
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

        <div className="sticky bottom-24 z-20 -mx-1 rounded-3xl bg-card/90 p-1 backdrop-blur-md md:static md:bg-transparent md:p-0">
        <Button type="submit" size="lg" disabled={flow.busy || !s} className="h-14 w-full rounded-2xl text-base font-bold shadow-lg md:shadow-none">
          <Zap className="size-5" />
          إرسال التعبئة{Number(amount) > 0 && <span className="font-normal tabular-nums">· <span dir="ltr">{Number(amount)}</span> دج</span>}
        </Button>
        </div>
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
