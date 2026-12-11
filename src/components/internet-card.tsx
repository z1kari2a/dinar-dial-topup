import { Link } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { Router, Zap } from "lucide-react";
import { BrandLogo } from "@/components/brand-logos";
import { Button } from "@/components/ui/button";
import { OrderConfirm, OrderNotice, useOrderFlow } from "@/components/order-flow";
import { Mono } from "@/components/status-badge";
import { IDOOM_AMOUNTS, idoomOffer, idoomServices, internetSchema, profitFor, rateFor, type IdoomService } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";

/** Idoom internet top-up: service, line number, one of the fixed amounts, then one confirmed request. */
export function InternetCard() {
  const flow = useOrderFlow();
  const mode = flow.mode;
  const s = mode.ready ? { min_amount: mode.min, max_amount: mode.max } : null;
  const [service, setService] = useState<IdoomService>("4g");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const digits = idoomServices[service].digits;
  const rate = mode.rates ? rateFor(amount ?? 0, "idoom", mode.rules ?? [], mode.rates.idoom) : null;
  const profit = rate !== null && amount !== null ? profitFor(amount, rate) : null;
  const allowed = (value: number) => !s || ((s.min_amount === null || value >= s.min_amount) && (s.max_amount === null || value <= s.max_amount));
  const blocked = IDOOM_AMOUNTS.some((value) => !allowed(value));

  function values() {
    return { internalId: flow.internalId, service, phone: phone.trim(), amount: amount ?? 0, confirmed: true as const };
  }

  function review(event: FormEvent) {
    event.preventDefault();
    flow.setNotice(null);
    const next: Record<string, string> = {};
    const parsed = internetSchema.safeParse(values());
    if (!parsed.success) for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
    if (!next["amount"] && amount !== null && !allowed(amount)) next["amount"] = "هذا المبلغ خارج الحدود التي ضبطتها في الإعدادات";
    setErrors(next);
    if (Object.keys(next).length === 0) flow.open();
  }

  return (
    <section className="frame p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <BrandLogo name="algerie-telecom" decorative eager className="rounded-2xl" />
        <div className="min-w-0">
          <h2 className="text-lg font-bold">إنترنت Idoom</h2>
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
        <div role="radiogroup" aria-label="نوع الخدمة" className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
          {(Object.keys(idoomServices) as IdoomService[]).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={service === value} onClick={() => { setService(value); setPhone((current) => current.slice(0, idoomServices[value].digits)); }} className={cn("flex items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-semibold transition-colors", service === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              <BrandLogo name={value === "4g" ? "idoom-4g" : "idoom"} decorative className="size-8 rounded-lg" />
              {idoomServices[value].label}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="line" className="sr-only">رقم الخط</label>
          <div className={cn("flex h-14 items-center gap-3 rounded-2xl border border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25", errors["phone"] && "border-destructive")}>
            <Router className="size-5 shrink-0 text-muted-foreground" />
            <input id="line" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={digits} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} placeholder={"0" + "X".repeat(digits - 1)} aria-invalid={!!errors["phone"]} className="min-w-0 flex-1 bg-transparent font-mono text-lg tracking-wider outline-hidden placeholder:text-muted-foreground/50" />
            <span dir="ltr" className="shrink-0 text-xs tabular-nums text-muted-foreground">{phone.length}/{digits}</span>
          </div>
          {errors["phone"] ? (
            <p className="mt-1 text-sm text-destructive">{errors["phone"]}</p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">{service === "4g" ? "رقم شريحة 4G من 10 أرقام" : "رقم الخط الثابت من 9 أرقام"}</p>
          )}
        </div>

        <div>
          <div role="radiogroup" aria-label="المبلغ بالدينار" className="grid grid-cols-3 gap-2">
            {IDOOM_AMOUNTS.map((value) => (
              <button key={value} type="button" role="radio" aria-checked={amount === value} disabled={!allowed(value)} onClick={() => setAmount(value)} className={cn("rounded-2xl border py-3 text-sm font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-45", amount === value ? "border-primary bg-primary-soft text-accent-foreground" : "border-border bg-card hover:bg-muted")}>
                {value} <span className="text-xs font-normal text-muted-foreground">دج</span>
              </button>
            ))}
          </div>
          {errors["amount"] ? (
            <p className="mt-1 text-sm text-destructive">{errors["amount"]}</p>
          ) : blocked && s ? (
            <p className="mt-2 text-xs text-muted-foreground">
              المبالغ الباهتة خارج الحدود ({s.min_amount ?? "—"} إلى {s.max_amount ?? "—"} دج).{!mode.rates && <> <Link to="/settings" className="font-semibold text-primary underline">غيّر الحدود</Link></>}
            </p>
          ) : null}
          {profit !== null && <p className="mt-2 text-xs font-semibold text-success">ربحك {profit} دج ({rate}%)</p>}
        </div>

        <Button type="submit" size="lg" disabled={flow.busy || !s} className="h-14 w-full rounded-2xl text-base font-bold">
          <Zap className="size-5" />
          إرسال التعبئة
        </Button>
      </form>

      <OrderConfirm
        flow={flow}
        onConfirm={() => flow.submit({ action: "internet", input: values() })}
        rows={[
          ["الخدمة", idoomServices[service].label],
          ["رقم الخط", <Mono>{phone}</Mono>],
          ["المبلغ", <span className="font-semibold">{amount ?? 0} دج</span>],
          ["العرض", <Mono>{idoomOffer(service, amount ?? 0)}</Mono>],
          ...(profit !== null ? [["ربحك", <span className="font-semibold text-success">{profit} دج</span>] as [string, ReactNode]] : []),
        ]}
      />
    </section>
  );
}
