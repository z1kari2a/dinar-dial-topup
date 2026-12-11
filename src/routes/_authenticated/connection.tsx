import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/status-badge";
import { errorText, useAdminData, useApiAction, type ActionResult } from "@/lib/admin-client";
import { dateText } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/connection")({
  head: () => ({
    meta: [
      { title: "اختبار الاتصال — SofizPay Flexy" },
      { name: "description", content: "اختبار مباشر للاتصال بخدمة SofizPay وصلاحية المفتاح المحفوظ." },
      { property: "og:title", content: "اختبار الاتصال — SofizPay Flexy" },
      { property: "og:description", content: "اختبار مباشر للاتصال بخدمة SofizPay وصلاحية المفتاح المحفوظ." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConnectionPage,
});

function ConnectionPage() {
  const { data } = useAdminData();
  const run = useApiAction();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const s = data?.authorized ? data.settings : null;

  async function test() {
    setBusy(true);
    try {
      setResult(await run({ action: "test" }));
    } catch (error) {
      setResult({ ok: false, message: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  const shown = result ?? (s && s.last_test_ok !== null ? { ok: s.last_test_ok, message: s.last_test_message } : null);

  return (
    <>
      <PageHeader title="اختبار الاتصال" description="يرسل طلب قراءة حقيقياً لسجل العمليات للتأكد من الخادم ومن المفتاح. لا يُنفَّذ أي شحن." />
      <div className="rounded-lg border bg-card p-5">
        <Button onClick={test} disabled={busy || !s}>{busy ? "جارٍ الاختبار…" : "اختبر الآن"}</Button>
        {!s && <p className="mt-3 text-sm text-muted-foreground">احفظ المفتاح في إعدادات API أولاً.</p>}
        {shown && (
          <div role="status" className={`mt-5 flex items-start gap-3 rounded-md p-4 ${shown.ok ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
            {shown.ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0" /> : <XCircle className="mt-0.5 size-5 shrink-0" />}
            <div>
              <p className="font-semibold">{shown.ok ? "الاتصال ناجح" : "الاتصال غير مؤكد"}</p>
              <p className="mt-1 text-sm">{shown.message}</p>
              {result?.httpStatus != null && <p className="mt-1 text-xs">رمز HTTP: {result.httpStatus}</p>}
            </div>
          </div>
        )}
        <p className="mt-4 text-sm text-muted-foreground">وقت آخر اختبار: {dateText(result?.checkedAt ?? s?.last_test_at)}</p>
      </div>
    </>
  );
}
