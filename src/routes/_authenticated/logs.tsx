import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Mono, PageHeader } from "@/components/status-badge";
import { supabase } from "@/integrations/supabase/client";
import { errorText } from "@/lib/admin-client";
import { dateText } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/logs")({
  head: () => ({
    meta: [
      { title: "سجل الاتصالات — SofizPay Flexy" },
      { name: "description", content: "كل طلب أُرسل إلى SofizPay مع مدته ونتيجته، بعد حذف البيانات الحساسة." },
      { property: "og:title", content: "سجل الاتصالات — SofizPay Flexy" },
      { property: "og:description", content: "كل طلب أُرسل إلى SofizPay مع مدته ونتيجته، بعد حذف البيانات الحساسة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogsPage,
});

const PAGE = 25;

function LogsPage() {
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const logs = useQuery({
    queryKey: ["logs", page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error, count } = await supabase.from("api_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw new Error("تعذر تحميل السجل");
      return { rows: data, count: count ?? 0 };
    },
  });
  const rows = logs.data?.rows ?? [];
  const pages = Math.max(1, Math.ceil((logs.data?.count ?? 0) / PAGE));

  return (
    <>
      <PageHeader title="سجل الاتصالات" description="المفتاح السري لا يُخزَّن ولا يُعرض هنا؛ يُستبدل بكلمة [REDACTED]." />
      <div className="rounded-lg border bg-card">
        {logs.isError ? (
          <p role="alert" className="px-4 py-8 text-center text-sm text-destructive">{errorText(logs.error)}</p>
        ) : logs.isPending ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">جارٍ التحميل…</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">لم يُرسل أي طلب إلى SofizPay بعد.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((log) => (
              <li key={log.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-right hover:bg-muted/50" aria-expanded={open === log.id} onClick={() => setOpen(open === log.id ? null : log.id)}>
                  <span className={`size-2.5 shrink-0 rounded-full ${log.success ? "bg-success" : "bg-destructive"}`} aria-label={log.success ? "نجح" : "فشل"} />
                  <span className="min-w-0 flex-1">
                    <span dir="ltr" className="block truncate text-left font-mono text-sm">
                      <b>{log.method}</b> {log.endpoint}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {dateText(log.created_at)} · HTTP {log.response_code ?? "—"} · {log.response_time ?? "—"} مللي ثانية
                    </span>
                  </span>
                  <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open === log.id ? "rotate-180" : ""}`} />
                </button>
                {open === log.id && (
                  <div className="space-y-3 bg-muted/40 px-4 py-3 text-sm">
                    <p><span className="text-muted-foreground">النتيجة: </span>{log.success ? "نجح الطلب" : "فشل الطلب"}</p>
                    {log.error_message && <p className="text-destructive"><span className="text-muted-foreground">رسالة الخطأ: </span>{log.error_message}</p>}
                    <p><span className="text-muted-foreground">معرّف الطلب: </span><Mono>{log.request_id}</Mono></p>
                    <div>
                      <p className="mb-1 text-muted-foreground">ملخص الطلب</p>
                      <pre dir="ltr" className="max-h-48 overflow-auto rounded-md border bg-card p-3 text-left font-mono text-xs">{JSON.stringify(log.request_summary, null, 2)}</pre>
                    </div>
                    <div>
                      <p className="mb-1 text-muted-foreground">الرد بعد التنقيح</p>
                      <pre dir="ltr" className="max-h-72 overflow-auto rounded-md border bg-card p-3 text-left font-mono text-xs">{JSON.stringify(log.response_summary, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
          <span className="text-muted-foreground">{logs.data?.count ?? 0} طلب · صفحة {page + 1} من {pages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>السابق</Button>
            <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>التالي</Button>
          </div>
        </div>
      </div>
    </>
  );
}
