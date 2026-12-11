import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandSettings, LoginReports } from "@/components/admin-extras";
import { PageHeader } from "@/components/status-badge";
import { errorText, useAdminData, useApiAction } from "@/lib/admin-client";
import { dateText } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "إعدادات API — SofizPay Flexy" },
      { name: "description", content: "حفظ مفتاح SofizPay مشفّراً على الخادم وضبط حدود المبالغ والطلبات." },
      { property: "og:title", content: "إعدادات API — SofizPay Flexy" },
      { property: "og:description", content: "حفظ مفتاح SofizPay مشفّراً على الخادم وضبط حدود المبالغ والطلبات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data } = useAdminData();
  const run = useApiAction();
  const s = data?.authorized ? data.settings : null;
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [rate, setRate] = useState("30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!s) return;
    setMin(s.min_amount === null ? "" : String(s.min_amount));
    setMax(s.max_amount === null ? "" : String(s.max_amount));
    setRate(String(s.requests_per_minute));
  }, [s?.min_amount, s?.max_amount, s?.requests_per_minute]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const minValue = min.trim() === "" ? null : Number(min);
    const maxValue = max.trim() === "" ? null : Number(max);
    const rateValue = Number(rate);
    if ((minValue !== null && !(minValue > 0)) || (maxValue !== null && !(maxValue > 0))) return setError("الحدود يجب أن تكون أرقاماً أكبر من صفر أو تُترك فارغة.");
    if (minValue !== null && maxValue !== null && maxValue < minValue) return setError("الحد الأقصى يجب ألا يقل عن الحد الأدنى.");
    if (!Number.isInteger(rateValue) || rateValue < 1 || rateValue > 300) return setError("حد الطلبات يجب أن يكون عدداً صحيحاً بين 1 و300.");
    if (!s && !key.trim()) return setError("أدخل المفتاح السري أولاً.");
    setBusy(true);
    try {
      const result = await run({ action: "save", ...(key.trim() ? { key: key.trim() } : {}), min: minValue, max: maxValue, rate: rateValue });
      if (!result.ok) return setError(result.message ?? "تعذر الحفظ");
      setKey("");
      setShow(false);
      toast.success(key.trim() ? "حُفظ المفتاح مشفّراً على الخادم" : "حُفظت الإعدادات");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="إعدادات API" description="المفتاح يُشفَّر ويُحفظ على الخادم فقط، ولا يُعاد إلى المتصفح بعد الحفظ." />
      <form onSubmit={save} className="space-y-6 rounded-lg border bg-card p-5">
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="key">المفتاح السري (Secret Key أو Encrypted Secret Key)</Label>
            <span className={`text-xs font-semibold ${s ? "text-success" : "text-muted-foreground"}`}>{s ? "يوجد مفتاح محفوظ" : "لا يوجد مفتاح"}</span>
          </div>
          <div className="mt-2 flex gap-2">
            <Input id="key" dir="ltr" autoComplete="off" spellCheck={false} type={show ? "text" : "password"} value={key} onChange={(e) => setKey(e.target.value)} placeholder={s ? "اتركه فارغاً للإبقاء على المفتاح الحالي" : "ألصق المفتاح هنا"} className="font-mono placeholder:font-sans placeholder:text-right" />
            <Button type="button" variant="outline" size="icon" onClick={() => setShow((v) => !v)} aria-label={show ? "إخفاء المفتاح" : "إظهار المفتاح"}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </Button>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            SofizPay يقبل أيّاً من المفتاحين في الحقل نفسه (encrypted_sk). زر الإظهار يعرض ما تكتبه الآن فقط؛ المفتاح المحفوظ لا يمكن عرضه، ويمكنك استبداله بإدخال مفتاح جديد.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="min">أدنى مبلغ شحن (دج)</Label>
            <Input id="min" inputMode="decimal" dir="ltr" className="mt-2" value={min} onChange={(e) => setMin(e.target.value)} placeholder="بدون حد" />
          </div>
          <div>
            <Label htmlFor="max">أقصى مبلغ شحن (دج)</Label>
            <Input id="max" inputMode="decimal" dir="ltr" className="mt-2" value={max} onChange={(e) => setMax(e.target.value)} placeholder="بدون حد" />
          </div>
          <div>
            <Label htmlFor="rate">حد الطلبات في الدقيقة</Label>
            <Input id="rate" inputMode="numeric" dir="ltr" className="mt-2" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">التوثيق الرسمي لا يذكر حدوداً للمبالغ، لذلك تضبطها أنت. التحقق التلقائي من الحالة يُحسب ضمن حد الطلبات.</p>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ الإعدادات"}</Button>
          <Button asChild type="button" variant="outline"><Link to="/connection">اختبار الاتصال</Link></Button>
          <Button asChild type="button" variant="outline"><Link to="/integration">SofizPay Integration</Link></Button>
          <span className="text-sm text-muted-foreground">آخر اختبار: {dateText(s?.last_test_at)}</span>
        </div>
      </form>
      <BrandSettings />
      <LoginReports />
    </>
  );
}
