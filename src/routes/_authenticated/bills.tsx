import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Building2, Droplets, Flame, Receipt, Search, Wifi } from "lucide-react";
import { BrandLogo } from "@/components/brand-logos";
import { Mono, PageHeader, StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorText, useApiAction, type ActionResult } from "@/lib/admin-client";
import { billServiceNames, type Bill, type BillService } from "@/lib/integration";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/bills")({
  head: () => ({
    meta: [
      { title: "دفع الفواتير — SofizPay Flexy" },
      { name: "description", content: "جلب فاتورة حية والتحقق من مبلغها قبل تسديدها عبر SofizPay." },
      { property: "og:title", content: "دفع الفواتير — SofizPay Flexy" },
      { property: "og:description", content: "جلب فاتورة حية والتحقق من مبلغها قبل تسديدها عبر SofizPay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BillsPage,
});

const icons = { sonelgaz: Flame, idoom: Wifi, ade: Droplets, seaal: Building2 } as const;
const referenceLabels = { sonelgaz: "رقم زبون سونلغاز (11 خانة)", idoom: "رقم الهاتف الثابت أو كود Idoom", ade: "كود الدفع الإلكتروني ADE", seaal: "رقم زبون SEAAL" } as const;

function BillsPage() {
  const run = useApiAction();
  const [service, setService] = useState<BillService>("sonelgaz");
  const [reference, setReference] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [ebb, setEbb] = useState("");
  const [bills, setBills] = useState<Bill[]>([]);
  const [selected, setSelected] = useState<Bill | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [internalId, setInternalId] = useState(() => crypto.randomUUID());

  async function fetchBill(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setSelected(null);
    setBills([]);
    if (reference.trim().length < 5) return setError("أدخل مرجع الفاتورة أولاً.");
    setInternalId(crypto.randomUUID());
    setBusy(true);
    try {
      const response = await run({ action: "billFetch", input: { service, reference: reference.trim(), ...(billNumber.trim() ? { billNumber: billNumber.trim() } : {}), ...(ebb.trim() ? { ebb: ebb.trim() } : {}) } });
      if (!response.ok) return setError(response.message ?? "تعذر جلب الفاتورة");
      const rows = response.bills ?? [];
      setBills(rows);
      if (rows.length === 1) setSelected(rows[0] ?? null);
      if (rows.length === 0) setError("لا توجد فاتورة غير مسددة بهذا المرجع.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const response = await run({ action: "billPay", input: { internalId, service, reference: reference.trim(), billNumber: selected.billNumber, ...(selected.ebb ? { ebb: selected.ebb } : {}), amount: selected.amount, confirmed: true } });
      setResult(response);
      setReviewing(false);
      if (!response.ok) setError(response.message ?? "تعذر دفع الفاتورة");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="دفع الفواتير" description="جلب حي أولاً، ثم مراجعة المبلغ، ثم طلب تسديد واحد. جلب الفاتورة لا يخصم أي مبلغ." />
      <section className="frame p-4 sm:p-6">
        <div role="radiogroup" aria-label="نوع الفاتورة" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(billServiceNames) as BillService[]).map((value) => {
            const Icon = icons[value];
            return (
              <button key={value} type="button" role="radio" aria-checked={service === value} onClick={() => { setService(value); setBills([]); setSelected(null); setResult(null); }} className={cn("flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-sm font-semibold", service === value ? "border-primary bg-primary-soft text-accent-foreground" : "bg-card text-muted-foreground hover:bg-muted")}>
                {value === "idoom" ? <BrandLogo name="algerie-telecom" decorative className="size-10 rounded-xl" /> : <Icon className="size-6 text-primary" />}
                {billServiceNames[value]}
              </button>
            );
          })}
        </div>

        <form onSubmit={fetchBill} noValidate className="mt-5 space-y-4">
          <div>
            <Label htmlFor="bill-reference">{referenceLabels[service]}</Label>
            <Input id="bill-reference" dir="ltr" autoComplete="off" className="mt-2" value={reference} onChange={(event) => setReference(event.target.value.replace(/[^\d]/g, ""))} />
          </div>
          {service === "sonelgaz" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label htmlFor="bill-number">رقم الفاتورة (اختياري)</Label><Input id="bill-number" dir="ltr" className="mt-2" value={billNumber} onChange={(event) => setBillNumber(event.target.value.replace(/[^\d]/g, ""))} /></div>
              <div><Label htmlFor="bill-ebb">مفتاح EBB (اختياري)</Label><Input id="bill-ebb" dir="ltr" className="mt-2" value={ebb} onChange={(event) => setEbb(event.target.value)} /></div>
            </div>
          )}
          <Button type="submit" variant="outline" disabled={busy}><Search className="size-4" />{busy && !reviewing ? "جارٍ الجلب…" : "جلب الفاتورة الحية"}</Button>
        </form>

        {error && <p role="alert" className="mt-4 rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        {bills.length > 0 && !result?.transaction && (
          <div className="mt-5 border-t pt-5">
            <h2 className="font-bold">الفواتير المسترجعة</h2>
            <div role="radiogroup" aria-label="اختر الفاتورة" className="mt-3 space-y-2">
              {bills.map((bill) => (
                <button key={bill.billNumber} type="button" role="radio" aria-checked={selected?.billNumber === bill.billNumber} onClick={() => setSelected(bill)} className={cn("grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border p-3 text-start", selected?.billNumber === bill.billNumber ? "border-primary bg-primary-soft" : "bg-card hover:bg-muted")}>
                  <Receipt className="size-5 text-primary" />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold"><Mono>{bill.billNumber}</Mono></span><span className="text-xs text-muted-foreground">{bill.customerNumber}</span></span>
                  <span className="font-bold tabular-nums">{bill.amount} <span className="text-xs font-normal">دج</span></span>
                </button>
              ))}
            </div>
            <Button className="mt-4 w-full" disabled={!selected || busy} onClick={() => setReviewing(true)}>مراجعة دفع {selected?.amount ?? ""} دج</Button>
          </div>
        )}

        {result?.transaction && (
          <div className="mt-5 rounded-2xl border p-4">
            <div className="flex items-center justify-between gap-3"><h2 className="font-bold">تم تسجيل طلب التسديد</h2><StatusBadge status={result.transaction.status} /></div>
            <p className="mt-2 text-sm text-muted-foreground">{result.message}</p>
            <Button asChild className="mt-4 w-full"><Link to="/transactions/$id" params={{ id: result.transaction.id }}>فتح تفاصيل العملية</Link></Button>
          </div>
        )}
      </section>

      <Dialog open={reviewing && !!selected} onOpenChange={(open) => { if (!open && !busy) setReviewing(false); }}>
        <DialogContent dir="rtl">
          <DialogHeader><DialogTitle>تأكيد تسديد الفاتورة</DialogTitle><DialogDescription>سيُعاد جلب الفاتورة والتحقق من مبلغها على الخادم قبل إرسال طلب واحد فقط.</DialogDescription></DialogHeader>
          {selected && <dl className="space-y-3 rounded-2xl border p-4 text-sm"><div className="flex justify-between"><dt className="text-muted-foreground">الخدمة</dt><dd>{billServiceNames[service]}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">الفاتورة</dt><dd><Mono>{selected.billNumber}</Mono></dd></div><div className="flex justify-between"><dt className="text-muted-foreground">المبلغ</dt><dd className="font-bold">{selected.amount} دج</dd></div></dl>}
          <DialogFooter><Button variant="outline" onClick={() => setReviewing(false)} disabled={busy}>تراجع</Button><Button onClick={pay} disabled={busy}>{busy ? "جارٍ التنفيذ…" : "تأكيد التسديد"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
