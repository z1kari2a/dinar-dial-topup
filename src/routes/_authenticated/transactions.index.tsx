import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { localStatusLabel, Mono, OperatorMark, PageHeader, StatusBadge } from "@/components/status-badge";
import { supabase } from "@/integrations/supabase/client";
import { errorText, useApiAction } from "@/lib/admin-client";
import { dateText, operatorNames, statusLabel, toCsv, type Transaction } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/transactions/")({
  head: () => ({
    meta: [
      { title: "العمليات — SofizPay Flexy" },
      { name: "description", content: "سجل عمليات الشحن مع البحث والفلترة والتصدير والمزامنة من SofizPay." },
      { property: "og:title", content: "العمليات — SofizPay Flexy" },
      { property: "og:description", content: "سجل عمليات الشحن مع البحث والفلترة والتصدير والمزامنة من SofizPay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TransactionsPage,
});

const PAGE = 20;
const statuses = ["Completed", "Failed", "Pending", "Processing", "Unknown"];
type Filters = { search: string; operator: string; status: string; from: string; to: string };
const empty: Filters = { search: "", operator: "all", status: "all", from: "", to: "" };

function query(filters: Filters) {
  let q = supabase.from("transactions").select("*", { count: "exact" }).order("created_at", { ascending: false });
  const term = filters.search.replace(/[^\p{L}\p{N}\-_:]/gu, "");
  if (term) q = q.or(`phone.ilike.%${term}%,operation_id.ilike.%${term}%,transaction_id.ilike.%${term}%,idempotency_key.ilike.%${term}%`);
  if (filters.operator !== "all") q = q.eq("operator", filters.operator);
  if (filters.status !== "all") q = q.eq("status", filters.status);
  if (filters.from) q = q.gte("created_at", new Date(`${filters.from}T00:00:00`).toISOString());
  if (filters.to) q = q.lte("created_at", new Date(`${filters.to}T23:59:59.999`).toISOString());
  return q;
}

function TransactionsPage() {
  const run = useApiAction();
  const [filters, setFilters] = useState<Filters>(empty);
  const [page, setPage] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const set = (patch: Partial<Filters>) => { setFilters((f) => ({ ...f, ...patch })); setPage(0); };

  const list = useQuery({
    queryKey: ["transactions", filters, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error, count } = await query(filters).range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw new Error("تعذر تحميل العمليات");
      return { rows: data, count: count ?? 0 };
    },
  });
  const rows = list.data?.rows ?? [];
  const pages = Math.max(1, Math.ceil((list.data?.count ?? 0) / PAGE));

  async function sync() {
    setSyncing(true);
    try {
      let offset = 0;
      for (let i = 0; i < 10; i++) {
        const result = await run({ action: "sync", offset });
        if (!result.ok) { toast.error(result.message ?? "تعذرت المزامنة"); return; }
        if (!result.hasMore) { toast.success(result.message ?? "تمت المزامنة"); return; }
        offset = result.nextOffset ?? offset + 50;
      }
      toast.message("تمت مزامنة أول 500 عملية؛ أعد الضغط للمتابعة.");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSyncing(false);
    }
  }

  async function sweep() {
    setSyncing(true);
    try { const r = await run({ action: "sweep" }); toast.success(r.message ?? "تم الفحص"); }
    catch (error) { toast.error(errorText(error)); }
    finally { setSyncing(false); }
  }

  async function exportCsv() {
    const { data, error } = await query(filters).limit(5000);
    if (error) { toast.error("تعذر التصدير"); return; }
    if (!data.length) { toast.message("لا توجد عمليات للتصدير"); return; }
    const url = URL.createObjectURL(new Blob(["\uFEFF" + toCsv(data)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `sofizpay-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader title="العمليات" description="«حالة SofizPay» هي الحالة الفعلية من الخدمة، و«الحالة المحلية» ما سجّله موقعك.">
        <Button variant="outline" onClick={exportCsv}><Download className="size-4" />تصدير CSV</Button>
        <Button variant="outline" onClick={sweep} disabled={syncing}><RefreshCw className="size-4" />فحص المعلّقة الآن</Button>
        <Button onClick={sync} disabled={syncing}><RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />{syncing ? "جارٍ التحديث…" : "تحديث من SofizPay"}</Button>
      </PageHeader>

      <div className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-1">
          <Label htmlFor="search">بحث</Label>
          <Input id="search" dir="ltr" className="mt-1.5 placeholder:text-right" placeholder="رقم الهاتف أو معرّف العملية" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="f-operator">المشغل</Label>
          <Select dir="rtl" value={filters.operator} onValueChange={(v) => set({ operator: v })}>
            <SelectTrigger id="f-operator" className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">الكل</SelectItem>
              {Object.entries(operatorNames).map(([v, l]) => <SelectItem key={v} value={v}><span className="flex items-center gap-2"><OperatorMark operator={v} className="size-5" />{l}</span></SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="f-status">حالة SofizPay</Label>
          <Select dir="rtl" value={filters.status} onValueChange={(v) => set({ status: v })}>
            <SelectTrigger id="f-status" className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">الكل</SelectItem>
              {statuses.map((v) => <SelectItem key={v} value={v}>{statusLabel(v)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="from">من تاريخ</Label>
          <Input id="from" type="date" className="mt-1.5" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="to">إلى تاريخ</Label>
          <Input id="to" type="date" className="mt-1.5" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
      </div>

      <div className="mt-4 rounded-lg border bg-card">
        {list.isError ? (
          <p role="alert" className="px-4 py-8 text-center text-sm text-destructive">{errorText(list.error)}</p>
        ) : list.isPending ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">جارٍ التحميل…</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">لا توجد عمليات مطابقة.</p>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="border-b text-right text-xs text-muted-foreground">
                  <tr>
                    {["التاريخ", "الهاتف", "المشغل", "المبلغ", "حالة SofizPay", "الحالة المحلية"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((tx) => (
                    <tr key={tx.id} className="hover:bg-muted/50">
                      <td className="px-4 py-3"><Link to="/transactions/$id" params={{ id: tx.id }} className="text-primary hover:underline">{dateText(tx.created_at)}</Link></td>
                      <td className="px-4 py-3"><Mono>{tx.phone}</Mono></td>
                      <td className="px-4 py-3"><span className="flex items-center gap-2"><OperatorMark operator={tx.operator} className="size-7 rounded-lg" />{operatorName(tx)}</span></td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{Number(tx.amount)} دج</td>
                      <td className="px-4 py-3"><StatusBadge status={tx.status} /></td>
                      <td className="px-4 py-3 text-muted-foreground">{localStatusLabel(tx.local_status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y md:hidden">
              {rows.map((tx) => (
                <li key={tx.id}>
                  <Link to="/transactions/$id" params={{ id: tx.id }} className="block px-4 py-3 active:bg-muted">
                    <div className="flex items-center justify-between gap-3">
                      <p className="flex min-w-0 items-center gap-2 font-medium"><OperatorMark operator={tx.operator} className="size-7 rounded-lg" /><span className="truncate"><Mono>{tx.phone}</Mono> · {operatorName(tx)}</span></p>
                      <StatusBadge status={tx.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span>{dateText(tx.created_at)} · {localStatusLabel(tx.local_status)}</span>
                      <span className="text-sm font-semibold text-foreground tabular-nums">{Number(tx.amount)} دج</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
          <span className="text-muted-foreground">{list.data?.count ?? 0} عملية · صفحة {page + 1} من {pages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>السابق</Button>
            <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>التالي</Button>
          </div>
        </div>
      </div>
    </>
  );
}

function operatorName(tx: Transaction) {
  return operatorNames[tx.operator] ?? tx.operator;
}
