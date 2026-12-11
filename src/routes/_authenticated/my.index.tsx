import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Coins, RefreshCw, Wallet } from "lucide-react";
import { toast } from "sonner";
import { CustomerGamesSection } from "@/components/customer-catalog";
import { CustomerOrderMode, type OrderMode } from "@/components/order-flow";
import { RechargePanel } from "@/components/recharge-panel";
import { Mono, OperatorMark, StatusBadge } from "@/components/status-badge";
import { useCustomerData } from "@/lib/customer-client";
import { customerOrder } from "@/lib/customers.functions";
import { dateText, entryKinds, isFinal, isSellable, operatorName } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";
import { customerMessage, customerRejection } from "@/lib/customer-messages";

export const Route = createFileRoute("/_authenticated/my/")({
  head: () => ({
    meta: [
      { title: "حسابي — SofizPay Flexy" },
      { name: "description", content: "رصيدك وأرباحك ونسبك، مع شحن مباشر للهاتف والإنترنت." },
      { property: "og:title", content: "حسابي — SofizPay Flexy" },
      { property: "og:description", content: "رصيدك وأرباحك ونسبك، مع شحن مباشر للهاتف والإنترنت." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MyAccount,
});

const money = new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 2 });

function MyAccount() {
  const account = useCustomerData();
  const send = useServerFn(customerOrder);
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const data = account.data;

  const mode = useMemo<OrderMode | null>(() => {
    if (!data) return null;
    return {
      ready: data.configured && data.customer.active,
      min: data.min,
      max: data.max,
      rates: data.customer.rates,
      rules: data.rules,
      run: async (order) => {
        const result = await send({ data: order });
        return { ok: result.ok, message: result.message, ...("order" in result && result.order ? { orderId: result.order.id } : {}) };
      },
      done: (result) => {
        if (result.ok) toast.success(customerMessage(result.message));
        else toast.error(customerRejection(result.message));
        void queryClient.invalidateQueries({ queryKey: ["customer"] });
      },
    };
  }, [data, send, queryClient]);

  async function refresh(id: string) {
    setRefreshing(id);
    try {
      const result = await send({ data: { action: "refresh", id } });
      if (result.ok) toast(customerMessage(result.message));
      else toast.error(customerRejection(result.message));
    } catch (cause) {
      toast.error(customerRejection(cause));
    } finally {
      setRefreshing(null);
      void queryClient.invalidateQueries({ queryKey: ["customer"] });
    }
  }

  if (!data || !mode) return null;
  const { customer } = data;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="sr-only">الشحن</h1>
      <section className="frame overflow-hidden">
        <div className="h-1.5 bg-primary" />
        <div className="grid grid-cols-2 divide-x divide-x-reverse">
          <div className="flex items-center gap-3 p-4">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><Wallet className="size-5" /></span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">رصيدي</p>
              <p className="truncate text-xl font-bold tabular-nums"><span dir="ltr">{money.format(customer.balance)}</span> <span className="text-xs font-normal text-muted-foreground">دج</span></p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-success/12 text-success"><Coins className="size-5" /></span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">أرباحي المستحقة</p>
              <p className="truncate text-xl font-bold tabular-nums text-success"><span dir="ltr">{money.format(customer.earnings)}</span> <span className="text-xs font-normal text-muted-foreground">دج</span></p>
            </div>
          </div>
        </div>
        {customer.debt > 0 && <p className="border-t px-4 py-2.5 text-sm">ديوني: <span dir="ltr" className="font-bold tabular-nums text-destructive">{money.format(customer.debt)}</span> دج</p>}
        {!customer.active && <p className="border-t bg-destructive/10 px-4 py-2.5 text-sm text-destructive">حسابك موقوف؛ تواصل مع المدير.</p>}
      </section>

      <CustomerOrderMode.Provider value={mode}>
        <RechargePanel />
      </CustomerOrderMode.Provider>
    </div>
  );
}
