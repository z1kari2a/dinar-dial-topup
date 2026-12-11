import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { ShoppingBag } from "lucide-react";
import { BrandLogo, offerLogo } from "@/components/brand-logos";
import { Mono, StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApiAction, errorText } from "@/lib/admin-client";
import { customerOrder } from "@/lib/customers.functions";
import type { Product } from "@/lib/sofizpay";
import { customerMessage, customerRejection } from "@/lib/customer-messages";

type PurchaseResult = { ok: boolean; message: string | null; transaction?: { id: string; status: string; operation_id?: string | null } };

/** Confirmed digital purchase; the server re-reads the product before charging anything. */
export function DigitalPurchase({ product, onClose, customer = false }: { product: Product; onClose: () => void; customer?: boolean }) {
  const run = useApiAction();
  const customerRun = useServerFn(customerOrder);
  const queryClient = useQueryClient();
  const [playerId, setPlayerId] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PurchaseResult | null>(null);
  const [internalId] = useState(() => crypto.randomUUID());
  const logo = offerLogo(product.name);

  function review(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (playerId.trim().length < 2) return setError("أدخل معرف اللاعب أو الحساب المستفيد.");
    setReviewing(true);
  }

  async function confirm() {
    if (!product.operator || !product.offer) return;
    setBusy(true);
    setError(null);
    try {
      const input = { internalId, playerId: playerId.trim(), name: product.name, operator: product.operator, offer: product.offer, amount: Number(product.price), confirmed: true as const };
      let response: PurchaseResult;
      if (customer) {
        const customerResponse = await customerRun({ data: { action: "game", input } });
        response = {
          ok: customerResponse.ok,
          message: customerResponse.ok ? customerMessage(customerResponse.message) : customerRejection(customerResponse.message),
          ...("order" in customerResponse && customerResponse.order ? { transaction: { id: customerResponse.order.id, status: customerResponse.order.status } } : {}),
        };
      } else {
        response = await run({ action: "game", input });
      }
      setResult(response);
      if (customer) await queryClient.invalidateQueries({ queryKey: ["customer"] });
      if (!response.ok) setError(response.message ?? "تعذر تنفيذ الشراء");
    } catch (cause) {
      setError(customer ? customerRejection(cause) : errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>{result?.transaction ? "نتيجة الطلب" : reviewing ? "تأكيد شراء المنتج" : "شراء منتج رقمي"}</DialogTitle>
          <DialogDescription>{customer ? "سيُعاد التحقق من الباقة والسعر قبل تأكيد الشراء." : "سيُعاد التحقق من المنتج والسعر لدى SofizPay قبل إرسال طلب واحد فقط."}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 rounded-2xl bg-muted p-3">
          {logo && <BrandLogo name={logo} decorative className="size-11 rounded-xl" />}
          <div className="min-w-0 flex-1"><p dir="auto" className="truncate font-semibold">{product.name}</p><p className="text-sm text-muted-foreground">{product.price} دج</p></div>
        </div>
        {result?.transaction ? (
          <div className="space-y-3 rounded-2xl border p-4 text-sm">
            <div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">الحالة</span><StatusBadge status={result.transaction.status} /></div>
            {!customer && <div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">معرف العملية</span><Mono>{result.transaction.operation_id ?? "لم يصل بعد"}</Mono></div>}
            <p className="leading-6 text-muted-foreground">{result.message}</p>
            {customer
              ? <Button className="w-full" onClick={onClose}>العودة إلى المنتج</Button>
              : <Button asChild className="w-full"><Link to="/transactions/$id" params={{ id: result.transaction.id }}>فتح تفاصيل العملية</Link></Button>}
          </div>
        ) : reviewing ? (
          <dl className="space-y-3 rounded-2xl border p-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">معرف المستفيد</dt><dd><Mono>{playerId}</Mono></dd></div>
            {!customer && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">المشغل</dt><dd dir="ltr">{product.operator}</dd></div>}
            {!customer && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">العرض</dt><dd dir="ltr">{product.offer}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-muted-foreground">المبلغ</dt><dd className="font-bold">{product.price} دج</dd></div>
          </dl>
        ) : (
          <form onSubmit={review} noValidate>
            <Label htmlFor="player-id">معرف اللاعب أو الحساب المستفيد</Label>
            <Input id="player-id" dir="ltr" autoComplete="off" className="mt-2" value={playerId} onChange={(event) => setPlayerId(event.target.value)} placeholder="Player ID / Account ID" />
          </form>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!result?.transaction && (
          <DialogFooter>
            <Button type="button" variant="outline" onClick={reviewing ? () => setReviewing(false) : onClose} disabled={busy}>{reviewing ? "تعديل" : "إلغاء"}</Button>
            {reviewing ? <Button onClick={confirm} disabled={busy}>{busy ? "جارٍ الإرسال…" : "تأكيد الشراء"}<ShoppingBag className="size-4" /></Button> : <Button onClick={() => { if (playerId.trim().length >= 2) setReviewing(true); else setError("أدخل معرف اللاعب أو الحساب المستفيد."); }}>مراجعة الطلب</Button>}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
