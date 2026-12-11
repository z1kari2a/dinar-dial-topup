import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Mono, OperatorMark, PageHeader, StatusBadge } from "@/components/status-badge";
import { supabase } from "@/integrations/supabase/client";
import { errorText } from "@/lib/admin-client";
import { dateText, operatorName } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/customers_/$id/logs")({
  head: () => ({ meta: [{ title: "سجلات العميل" }, { name: "robots", content: "noindex" }] }),
  component: CustomerLogs,
});

const json = (v: unknown) => JSON.stringify(v, null, 2);

function CustomerLogs() {
  const { id } = Route.useParams();
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["customers", id, "logs"],
    queryFn: async () => {
      const [c, tx] = await Promise.all([
        supabase.from("customers").select("name,email").eq("id", id).maybeSingle(),
        supabase.from("transactions").select("*").eq("customer_id", id).order("created_at", { ascending: false }),
      ]);
      if (c.error || tx.error) throw new Error("تعذر تحميل السجلات");
      const ids = tx.data.map((t) => t.id);
      const logs = ids.length ? await supabase.from("api_logs").select("*").in("transaction_id", ids).order("created_at", { ascending: true }) : { data: [], error: null };
      if (logs.error) throw new Error("تعذر تحميل السجلات");
      return { customer: c.data, rows: tx.data.map((t) => ({ ...t, logs: logs.data.filter((l) => l.transaction_id === t.id) })) };
    },
  });

  return (
    <>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowRight className="size-4" />العملاء</Link>
      <PageHeader title={`سجلات ${q.data?.customer?.name || q.data?.customer?.email || "العميل"}`} description="كل عملية لهذا العميل مع ردود الخدمة المسجلة كاملة. هذه السجلات محفوظة ولا تُحذف." />
      {q.isPending ? (
        <p className="frame px-4 py-8 text-center text-sm text-muted-foreground">جارٍ التحميل…</p>
      ) : q.isError ? (
        <p role="alert" className="frame px-4 py-8 text-center text-sm text-destructive">{errorText(q.error)}</p>
      ) : q.data.rows.length === 0 ? (
        <p className="frame px-4 py-10 text-center text-sm text-muted-foreground">لا توجد عمليات لهذا العميل بعد.</p>
      ) : (
        <ul className="frame divide-y">
          {q.data.rows.map((t) => (
            <li key={t.id}>
              <button type="button" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-right hover:bg-muted/50">
                <OperatorMark operator={t.operator} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{operatorName(t.operator)} · {t.amount} دج</span>
                  <span className="block truncate text-xs text-muted-foreground"><Mono>{t.phone}</Mono> · {dateText(t.created_at)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2"><StatusBadge status={t.status} /><ChevronDown className={`size-4 transition-transform ${open === t.id ? "rotate-180" : ""}`} /></span>
              </button>
              {open === t.id && (
                <div className="space-y-3 bg-muted/40 px-4 py-3 text-sm">
                  {t.status_message && <p><b>الرسالة:</b> <span dir="auto">{t.status_message}</span></p>}
                  <p className="text-xs text-muted-foreground">العرض: <span dir="auto">{t.offer}</span>{t.operation_id && <> · رقم العملية <Mono>{t.operation_id}</Mono></>}</p>
                  {t.logs.map((l) => (
                    <div key={l.id} className="rounded-xl border bg-card p-3">
                      <p dir="ltr" className="text-left font-mono text-xs"><b>{l.method}</b> {l.endpoint} · {l.response_code ?? "—"} · {l.response_time ?? "—"}ms · {dateText(l.created_at)}</p>
                      {l.error_message && <p className="mt-1 text-xs text-destructive" dir="auto">{l.error_message}</p>}
                      <pre dir="ltr" className="mt-2 max-h-80 overflow-auto rounded-lg bg-muted p-2 text-left text-xs">{json({ request: l.request_summary, response: l.response_summary })}</pre>
                    </div>
                  ))}
                  {t.last_api_response != null && (
                    <div>
                      <p className="text-xs font-semibold">آخر رد مسجل</p>
                      <pre dir="ltr" className="mt-1 max-h-80 overflow-auto rounded-lg bg-muted p-2 text-left text-xs">{json(t.last_api_response)}</pre>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
