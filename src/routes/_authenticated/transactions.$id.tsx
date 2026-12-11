import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, RefreshCw, CheckCircle2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { canManuallySettle } from "@/lib/manual-settlement";
import { localStatusLabel, Mono, OperatorMark, PageHeader, StatusBadge } from "@/components/status-badge";
import { supabase } from "@/integrations/supabase/client";
import { errorText, useApiAction } from "@/lib/admin-client";
import { dateText, MAX_CHECKS, needsPolling, offerName, operatorName, POLL_INTERVAL } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/transactions/$id")({
  head: () => ({
    meta: [
      { title: "تفاصيل العملية — SofizPay Flexy" },
      { name: "description", content: "تفاصيل عملية شحن واحدة مع التحقق المباشر من حالتها لدى SofizPay." },
      { property: "og:title", content: "تفاصيل العملية — SofizPay Flexy" },
      { property: "og:description", content: "تفاصيل عملية شحن واحدة مع التحقق المباشر من حالتها لدى SofizPay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TransactionPage,
});

function TransactionPage() {
  const { id } = Route.useParams();
  const run = useApiAction();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoChecks, setAutoChecks] = useState(0);
  const [outcome, setOutcome] = useState<'Completed' | 'Failed' | null>(null);
  const [note, setNote] = useState('');
  const [settling, setSettling] = useState(false);
  const [settlementError, setSettlementError] = useState<string | null>(null);
  const busy = useRef(false);

  const tx = useQuery({
    queryKey: ["transaction", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("transactions").select("*").eq("id", id).maybeSingle();
      if (error) throw new Error("تعذر تحميل العملية");
      return data;
    },
  });
  const row = tx.data;
  const audit = useQuery({
    queryKey: ['manual-settlement', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('api_logs').select('created_at, request_summary').eq('transaction_id', id).eq('endpoint', 'internal/manual-settlement').order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error('تعذر تحميل سجل التسوية');
      return data;
    },
  });

  async function manualSettle() {
    if (!outcome || !note.trim() || busy.current) return;
    busy.current = true;
    setSettling(true);
    setSettlementError(null);
    try {
      const result = await run({ action: 'manualSettle', id, outcome, note: note.trim() });
      if (!result.ok) { setSettlementError(result.message ?? 'تعذر حفظ التسوية'); return; }
      await Promise.all([tx.refetch(), audit.refetch()]);
      setOutcome(null);
      setNote('');
    } catch (e) { setSettlementError(errorText(e)); }
    finally { busy.current = false; setSettling(false); }
  }

  async function check(auto = false) {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    setError(null);
    try {
      const result = await run({ action: "verify", id });
      if (!result.ok) setError(result.message ?? "تعذر التحقق");
    } catch (e) {
      setError(errorText(e));
    } finally {
      if (auto) setAutoChecks((n) => n + 1);
      busy.current = false;
      setChecking(false);
    }
  }

  const polling = !!row?.operation_id && needsPolling(row.status) && autoChecks < MAX_CHECKS;
  useEffect(() => {
    if (!polling) return;
    const timer = setTimeout(() => void check(true), POLL_INTERVAL);
    return () => clearTimeout(timer);
  }, [polling, autoChecks, row?.last_verified_at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (tx.isPending) return <p className="py-10 text-center text-sm text-muted-foreground">جارٍ التحميل…</p>;
  if (tx.isError || !row) {
    return (
      <div className="py-10 text-center">
        <p className="text-sm text-muted-foreground">{tx.isError ? errorText(tx.error) : "العملية غير موجودة."}</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/transactions">العودة إلى العمليات</Link></Button>
      </div>
    );
  }

  const banner =
    row.local_status === 'manual_settled' ? { tone: 'bg-info/12 text-foreground', text: row.status === 'Completed' ? 'أكد المدير نجاح العملية يدوياً؛ أُبقي الخصم وسُجّل الربح المستحق. هذه ليست استجابة تأكيد من API.' : 'سوّى المدير العملية بالفشل يدوياً؛ أُعيد المبلغ المدفوع للعميل. هذه ليست استجابة رفض من API.' }
    : row.status === "Completed" ? { tone: "bg-success/10 text-success", text: "أكدت SofizPay نجاح العملية." }
    : row.status === "Failed" ? { tone: "bg-destructive/10 text-destructive", text: `فشلت العملية لدى SofizPay${row.status_message ? `: ${row.status_message}` : "."}` }
    : needsPolling(row.status) ? { tone: "bg-warning/15 text-foreground", text: polling ? `العملية قيد المعالجة؛ يُعاد التحقق تلقائياً كل ${POLL_INTERVAL / 1000} ثوانٍ (${autoChecks} من ${MAX_CHECKS}).` : `توقف التحقق التلقائي بعد ${MAX_CHECKS} محاولة. اضغط «تحقق من الحالة» للمتابعة.` }
    : { tone: "bg-muted text-foreground", text: row.operation_id ? "الحالة غير مؤكدة. لم تُعتبر العملية فاشلة ولم يُرسل شحن جديد؛ أعد التحقق." : "لم يصل معرّف العملية من SofizPay، فالنتيجة غير مؤكدة. لا تُعد الشحن؛ استعمل «تحديث من SofizPay» في صفحة العمليات لمطابقة السجل." };

  const fields: [string, React.ReactNode][] = [
    ["المعرّف الداخلي", <Mono>{row.id}</Mono>],
    ["معرّف عملية SofizPay", row.operation_id ? <Mono>{row.operation_id}</Mono> : "—"],
    ["معرّف المعاملة", row.transaction_id ? <Mono>{row.transaction_id}</Mono> : "—"],
    ["رقم الهاتف", <Mono>{row.phone}</Mono>],
    ["المشغل", <span className="flex items-center gap-2"><OperatorMark operator={row.operator} className="size-8 rounded-xl" />{operatorName(row.operator)}</span>],
    ["المبلغ", `${Number(row.amount)} دج`],
    ["نوع العرض", offerName(row.offer)],
    ["حالة العملية", <StatusBadge status={row.status} />],
    ["الحالة المحلية", localStatusLabel(row.local_status)],
    ["رسالة API", row.status_message || "—"],
    ["تاريخ الإنشاء", dateText(row.created_at)],
    ["آخر تحديث", dateText(row.updated_at)],
    ["آخر تحقق", dateText(row.last_verified_at)],
    ["عدد مرات التحقق", row.verification_count],
  ];

  return (
    <>
      <Link to="/transactions" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowRight className="size-4" />العمليات
      </Link>
      <PageHeader title="تفاصيل العملية">
        {canManuallySettle(row) && <>
          <Button variant="outline" disabled={checking || settling} onClick={() => { setOutcome('Completed'); setSettlementError(null); }}><CheckCircle2 className="size-4" />تسوية بنجاح</Button>
          <Button variant="destructive" disabled={checking || settling} onClick={() => { setOutcome('Failed'); setSettlementError(null); }}><Undo2 className="size-4" />تسوية بفشل وإرجاع الرصيد</Button>
        </>}
        <Button onClick={() => check()} disabled={checking || !row.operation_id}>
          <RefreshCw className={`size-4 ${checking ? "animate-spin" : ""}`} />{checking ? "جارٍ التحقق…" : "تحقق من الحالة"}
        </Button>
      </PageHeader>

      <div role="status" className={`rounded-md p-4 text-sm font-medium ${banner.tone}`}>{banner.text}</div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {row.local_status === 'manual_settled' && <section className="mt-4 border-s-4 border-info bg-muted p-4 text-sm">
        <h2 className="font-semibold">سجل التسوية اليدوية</h2>
        {audit.isError ? <p role="alert">{errorText(audit.error)}</p> : audit.data ? <><p className="mt-2">{dateText(audit.data.created_at)}</p><pre className="mt-2 whitespace-pre-wrap break-words font-sans">{JSON.stringify(audit.data.request_summary, null, 2)}</pre></> : <p>جارٍ تحميل سجل التسوية…</p>}
      </section>}

      <AlertDialog open={outcome !== null} onOpenChange={(open) => { if (!open && !settling) setOutcome(null); }}>
        <AlertDialogContent dir="rtl" className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>{outcome === 'Completed' ? 'تأكيد النجاح يدوياً' : 'تأكيد الفشل وإرجاع الرصيد'}</AlertDialogTitle>
            <AlertDialogDescription>
              {outcome === 'Completed' ? `سيبقى خصم ${Number(row.amount)} دج ويُسجّل الربح المستحق للعميل.` : `سيُعاد ${Number(row.amount)} دج للعميل إذا خُصم منه المبلغ.`}
              {' '}راجع سجل المزود والرقم والمبلغ والوقت قبل التأكيد؛ عدم ظهور العملية وحده لا يثبت فشلها. لا يمكن تغيير القرار بعد حفظه.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label htmlFor="settlement-note" className="text-sm font-medium">ملاحظة المدير (إلزامية)</label>
          <Textarea id="settlement-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} disabled={settling} />
          {settlementError && <p role="alert" className="text-sm text-destructive">{settlementError}</p>}
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={settling}>إلغاء</AlertDialogCancel>
            <Button variant={outcome === 'Failed' ? 'destructive' : 'default'} disabled={settling || !note.trim()} onClick={() => void manualSettle()}>{settling ? 'جارٍ حفظ التسوية…' : 'تأكيد التسوية'}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <dl className="mt-4 divide-y rounded-lg border bg-card">
        {fields.map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-4 rounded-lg border bg-card">
        <h2 className="border-b px-4 py-3 font-semibold">آخر استجابة من API</h2>
        <pre dir="ltr" className="max-h-96 overflow-auto p-4 text-left font-mono text-xs leading-5">{row.last_api_response ? JSON.stringify(row.last_api_response, null, 2) : "—"}</pre>
      </section>
    </>
  );
}
