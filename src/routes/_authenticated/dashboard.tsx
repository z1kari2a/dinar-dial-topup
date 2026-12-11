import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PlugZap, RefreshCw, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RechargePanel } from "@/components/recharge-panel";
import { Mono, OperatorMark, StatusBadge } from "@/components/status-badge";
import { supabase } from "@/integrations/supabase/client";
import { useAdminData } from "@/lib/admin-client";
import { adminWallet } from "@/lib/sofizpay.functions";
import { dateText, operatorName } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "الرئيسية — SofizPay Flexy" },
      { name: "description", content: "ملخص حقيقي لعمليات الشحن وحالة الاتصال بخدمة SofizPay." },
      { property: "og:title", content: "الرئيسية — SofizPay Flexy" },
      { property: "og:description", content: "ملخص حقيقي لعمليات الشحن وحالة الاتصال بخدمة SofizPay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data } = useAdminData();
  const getWallet = useServerFn(adminWallet);
  const wallet = useQuery({
    queryKey: ["admin-wallet"],
    queryFn: () => getWallet(),
    enabled: data?.authorized === true,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const lastContact = useQuery({
    queryKey: ["last-contact"],
    queryFn: async () => {
      const { data, error } = await supabase.from("api_logs").select("created_at,success").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error("تعذر قراءة آخر اتصال");
      return data;
    },
  });
  if (!data?.authorized) return null;
  const s = data.settings;
  const connection = !s
    ? { text: "لم يُحفظ مفتاح بعد", tone: "bg-muted text-muted-foreground" }
    : s.last_test_ok === true
      ? { text: "متصل", tone: "bg-success/12 text-success" }
      : s.last_test_ok === false
        ? { text: "فشل آخر اختبار", tone: "bg-destructive/12 text-destructive" }
        : { text: "لم يُختبر بعد", tone: "bg-warning/15 text-warning" };
  const stats = [
    { label: "إجمالي العمليات", value: data.total, tone: "text-foreground" },
    { label: "ناجحة", value: data.completed, tone: "text-success" },
    { label: "فاشلة", value: data.failed, tone: "text-destructive" },
    { label: "قيد المعالجة", value: data.pending, tone: "text-warning" },
    { label: "غير مؤكدة", value: data.unknown, tone: "text-muted-foreground" },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start">
      <h1 className="sr-only">الرئيسية</h1>
      <div className="min-w-0 space-y-4">
        <section className="frame overflow-hidden">
          <div className="h-1.5 bg-primary" />
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-4">
            <span className="inline-flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary"><Wallet className="size-5" /></span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">رصيد المحفظة</p>
              <p className="text-xl font-bold tabular-nums" aria-live="polite">
                {wallet.data?.ok && wallet.data.amount !== null
                  ? <><span dir="ltr">{new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 7 }).format(wallet.data.amount)}</span> <span className="text-xs font-normal text-muted-foreground">{wallet.data.currency}</span></>
                  : <span className="text-sm text-muted-foreground">{wallet.isFetching ? "جارٍ جلب الرصيد…" : "تعذر جلب الرصيد"}</span>}
              </p>
            </div>
            <Link to="/connection" className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${connection.tone}`}>
              <PlugZap className="size-3.5" />
              {connection.text}
            </Link>
          </div>
          <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
            <p>{wallet.data?.ok ? `آخر تحديث للرصيد: ${dateText(wallet.data.checkedAt)}` : wallet.data?.message ?? (wallet.isFetching ? "جارٍ الاتصال بالمحفظة" : "تعذر تحديث الرصيد؛ حاول مجدداً")}</p>
            <Button variant="ghost" size="icon" aria-label="تحديث رصيد المحفظة" title="تحديث رصيد المحفظة" disabled={wallet.isFetching} onClick={() => void wallet.refetch()}><RefreshCw className={`size-4 ${wallet.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} /></Button>
          </div>
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">آخر اتصال: {lastContact.data ? `${dateText(lastContact.data.created_at)} (${lastContact.data.success ? "نجح" : "فشل"})` : "—"}</p>
        </section>

        <RechargePanel />
      </div>

      <div className="min-w-0 space-y-4">
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5 lg:grid-cols-3">
          {stats.map((item) => (
            <div key={item.label} className="frame px-4 py-3 first:col-span-2 sm:first:col-span-1 lg:first:col-span-1">
              <p className="truncate text-xs text-muted-foreground">{item.label}</p>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${item.tone}`}>{item.value}</p>
            </div>
          ))}
        </section>

        <section className="frame">
          <div className="flex items-center justify-between px-4 pt-4 pb-2 sm:px-6">
            <h2 className="font-bold">آخر الطلبات</h2>
            <Link to="/transactions" className="text-sm font-medium text-primary hover:underline">عرض الكل</Link>
          </div>
          {data.latest.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">لا توجد عمليات بعد.</p>
          ) : (
            <ul className="divide-y px-2 pb-2 sm:px-4">
              {data.latest.map((tx) => (
                <li key={tx.id}>
                  <Link to="/transactions/$id" params={{ id: tx.id }} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-2 py-3 hover:bg-muted/60">
                    <OperatorMark operator={tx.operator} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{operatorName(tx.operator)}</p>
                      <p className="truncate text-xs text-muted-foreground"><Mono>{tx.phone}</Mono> · {dateText(tx.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-bold tabular-nums">{Number(tx.amount)} <span className="text-xs font-normal text-muted-foreground">دج</span></span>
                      <StatusBadge status={tx.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
