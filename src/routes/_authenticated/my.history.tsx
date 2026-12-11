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

export const Route = createFileRoute("/_authenticated/my/history")({
  head: () => ({
    meta: [
      { title: "سجلي" },
      { name: "description", content: "ملخص مبيعاتك ونسبك وطلباتك وحركات حسابك." },
      { property: "og:title", content: "سجلي" },
      { property: "og:description", content: "ملخص مبيعاتك ونسبك وطلباتك وحركات حسابك." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MyHistory,
});

const money = new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 2 });

function MyHistory() {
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
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-bold">سجلي</h1>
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

      <section className="frame p-4">
        <h2 className="font-bold">الملخص</h2>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          {([
            ["مبيعات اليوم", `${money.format(data.stats.todaySales)} دج`],
            ["ربح اليوم", `${money.format(data.stats.todayProfit)} دج`],
            ["عمليات اليوم", String(data.stats.todayCount)],
            ["إجمالي المبيعات", `${money.format(data.stats.totalSales)} دج`],
            ["إجمالي الأرباح", `${money.format(data.stats.totalProfit)} دج`],
            ["عمليات ناجحة", String(data.stats.totalCount)],
          ] as const).map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-muted px-2 py-2.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd dir="ltr" className="mt-0.5 truncate text-sm font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="frame p-4 sm:p-6">
        <h2 className="font-bold">نسبي</h2>
        <p className="mt-1 text-xs text-muted-foreground">يُخصم مبلغ الشحن كاملاً من رصيدك، وتُضاف نسبتك إلى أرباحك عند نجاح الشحن.</p>
        <ul className="mt-3 grid grid-cols-2 gap-2">
          {data.categories.map((category) => {
            const slug = category.slug;
            const sellable = isSellable(slug);
            const flat = isSellable(slug) ? customer.rates[slug] : category.default_percentage;
            const ranges = data.rules.filter((r) => r.product === category.slug);
            return (
              <li key={category.slug} className="rounded-2xl border px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <OperatorMark operator={category.slug} className="size-7 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-muted-foreground">{sellable ? operatorName(category.slug) : category.name}{sellable ? "" : " · قريباً"}</p>
                    <p className="font-bold tabular-nums">{flat}%</p>
                  </div>
                </div>
                {ranges.map((r) => (
                  <p key={`${r.min_amount}-${r.max_amount}`} className="mt-1 text-xs text-muted-foreground">
                    من {r.min_amount} دج {r.max_amount === null ? "فأكثر" : `إلى أقل من ${r.max_amount} دج`}: <span className="font-bold text-foreground">{r.percentage}%</span>
                  </p>
                ))}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="frame">
        <h2 className="px-4 pt-4 pb-2 font-bold sm:px-6">طلباتي</h2>
        {data.orders.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">لا توجد طلبات بعد.</p>
        ) : (
          <ul className="divide-y px-2 pb-2 sm:px-4">
            {data.orders.map((order) => (
              <li key={order.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-2 py-3">
                <OperatorMark operator={order.operator} />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{operatorName(order.operator)}</p>
                  <p className="truncate text-xs text-muted-foreground"><Mono>{order.phone}</Mono> · {dateText(order.created_at)}</p>
                  <p dir="auto" className="mt-1 break-words text-xs">{order.offer}</p>
                  {order.status === "Failed" && <p className="mt-1 break-words text-xs text-destructive">{customerRejection(order.message)}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-bold tabular-nums">{order.amount} <span className="text-xs font-normal text-muted-foreground">دج</span></span>
                  <span className="flex items-center gap-1.5">
                    {!isFinal(order.status) && (
                      <button type="button" onClick={() => refresh(order.id)} disabled={refreshing === order.id} aria-label="تحديث حالة الطلب" className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
                        <RefreshCw className={cn("size-3.5", refreshing === order.id && "animate-spin")} />
                      </button>
                    )}
                    <StatusBadge status={order.status} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="frame">
        <h2 className="px-4 pt-4 pb-2 font-bold sm:px-6">حركات الحساب</h2>
        {data.entries.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">لا توجد حركات بعد.</p>
        ) : (
          <ul className="divide-y px-4 pb-2 sm:px-6">
            {data.entries.map((entry) => (
              <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{entryKinds[entry.kind] ?? entry.kind}{entry.note ? ` · ${entry.note}` : ""}</p>
                  <p className="text-xs text-muted-foreground">{dateText(entry.created_at)}</p>
                </div>
                <span dir="ltr" className={cn("shrink-0 font-bold tabular-nums", entry.amount >= 0 ? "text-success" : "text-foreground")}>{entry.amount > 0 ? "+" : ""}{money.format(entry.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
