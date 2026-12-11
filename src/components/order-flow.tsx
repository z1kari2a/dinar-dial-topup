import { useNavigate } from "@tanstack/react-router";
import { createContext, Fragment, useContext, useRef, useState, type ReactNode } from "react";
import type { z } from "zod";
import { AlertTriangle } from "lucide-react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Mono } from "@/components/status-badge";
import { errorText, useAdminData, useApiAction, type ActionInput } from "@/lib/admin-client";
import type { internetSchema, RateRule, Rates, rechargeSchema } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";
import { customerRejection } from "@/lib/customer-messages";

type Notice = { uncertain: boolean; text: string } | null;
export type Order = { action: "recharge"; input: z.input<typeof rechargeSchema> } | { action: "internet"; input: z.input<typeof internetSchema> };
export type OrderResult = { ok: boolean; message: string | null; orderId?: string };
/** Who is ordering: the admin straight from the wallet, or a customer from his balance at his rates. */
export type OrderMode = {
  ready: boolean;
  min: number | null;
  max: number | null;
  rates: Rates | null;
  /** Amount-range rates that override the flat rate; customers only. */
  rules?: RateRule[];
  run: (order: Order) => Promise<OrderResult>;
  done: (result: OrderResult) => void;
};
export const CustomerOrderMode = createContext<OrderMode | null>(null);

export function useOrderMode(): OrderMode {
  const customer = useContext(CustomerOrderMode);
  const admin = useAdminData();
  const run = useApiAction();
  const navigate = useNavigate();
  if (customer) return customer;
  const s = admin.data?.authorized ? admin.data.settings : null;
  return {
    ready: !!s,
    min: s?.min_amount ?? null,
    max: s?.max_amount ?? null,
    rates: null,
    run: async (order) => {
      const result = await run(order as ActionInput);
      return { ok: result.ok, message: result.message, ...(result.transaction ? { orderId: result.transaction.id } : {}) };
    },
    done: (result) => { if (result.orderId) void navigate({ to: "/transactions/$id", params: { id: result.orderId } }); },
  };
}

/** One paid order at a time: a fixed id per attempt, a confirmation step, and a single send that is never repeated. */
export function useOrderFlow() {
  const mode = useOrderMode();
  const customer = useContext(CustomerOrderMode);
  const [internalId, setInternalId] = useState(() => crypto.randomUUID());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const sending = useRef(false);

  async function submit(order: Order) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const result = await mode.run(order);
      setConfirming(false);
      if (result.orderId) {
        setInternalId(crypto.randomUUID());
        mode.done(result);
        return;
      }
      setNotice({ uncertain: false, text: customer ? customerRejection(result.message) : result.message ?? "لم يُرسل الطلب" });
    } catch (error) {
      setConfirming(false);
      setNotice({ uncertain: true, text: customer ? customerRejection(error) : errorText(error) });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return { mode, internalId, confirming, busy, notice, setNotice, open: () => setConfirming(true), close: () => setConfirming(false), submit };
}

type Flow = ReturnType<typeof useOrderFlow>;

export function OrderNotice({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <div role="alert" className={cn("mb-4 flex items-start gap-3 rounded-2xl p-4 text-sm", notice.uncertain ? "bg-warning/15 text-foreground" : "bg-destructive/10 text-destructive")}>
      <AlertTriangle className="mt-0.5 size-5 shrink-0" />
      <div>
        <p className="font-semibold">{notice.uncertain ? "نتيجة الطلب غير مؤكدة" : "لم يُرسل طلب الشحن"}</p>
        <p className="mt-1">{notice.text}</p>
        {notice.uncertain && (
          <p className="mt-2">
            لا تُنشئ طلباً جديداً قبل مراجعة قائمة العمليات. إعادة إرسال هذا النموذج تستعمل المعرّف نفسه ولا تكرر الشحن.
          </p>
        )}
      </div>
    </div>
  );
}

export function OrderConfirm({ flow, rows, onConfirm }: { flow: Flow; rows: [string, ReactNode][]; onConfirm: () => void }) {
  return (
    <AlertDialog open={flow.confirming} onOpenChange={(open) => { if (!flow.busy && !open) flow.close(); }}>
      <AlertDialogContent dir="rtl">
        <AlertDialogHeader>
          <AlertDialogTitle>تأكيد الشحن</AlertDialogTitle>
          <AlertDialogDescription>سيُرسل طلب شحن حقيقي واحد بهذه البيانات.</AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {rows.map(([label, value]) => (
            <Fragment key={label}><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></Fragment>
          ))}
          <dt className="text-muted-foreground">المعرّف الداخلي</dt><dd><Mono>{flow.internalId}</Mono></dd>
        </dl>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={flow.busy}>تراجع</AlertDialogCancel>
          <Button onClick={onConfirm} disabled={flow.busy}>{flow.busy ? "جارٍ الإرسال والتحقق…" : "تأكيد وإرسال الشحن"}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
