import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Activity, ArrowLeft, CircleAlert, PlugZap, ScrollText, Settings, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { errorText, useAdminData, useApiAction } from "@/lib/admin-client";
import { enabledInList, integrationServices, type ServiceCode } from "@/lib/integration";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/integration")({
  head: () => ({
    meta: [
      { title: "SofizPay Integration — لوحة التكامل" },
      { name: "description", content: "مراقبة اتصال SofizPay وتفعيل الخدمات وإحصاءات الطلبات والأخطاء." },
      { property: "og:title", content: "SofizPay Integration — لوحة التكامل" },
      { property: "og:description", content: "مراقبة اتصال SofizPay وتفعيل الخدمات وإحصاءات الطلبات والأخطاء." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: IntegrationPage,
});

const links = [
  { to: "/recharge" as const, label: "الهاتف وIdoom", description: "نماذج الشحن المباشر" },
  { to: "/offers" as const, label: "الألعاب والتطبيقات", description: "الكتالوج والشراء" },
  { to: "/bills" as const, label: "دفع الفواتير", description: "جلب ومراجعة وتسديد" },
  { to: "/merchant" as const, label: "إدارة التاجر", description: "العناصر والفواتير" },
  { to: "/transactions" as const, label: "العمليات", description: "التفاصيل والمصالحة" },
  { to: "/logs" as const, label: "سجل الاتصالات", description: "الطلبات والردود المنقحة" },
];

function IntegrationPage() {
  const admin = useAdminData();
  const run = useApiAction();
  const settings = admin.data?.authorized ? admin.data.settings : null;
  const [enabled, setEnabled] = useState<ServiceCode[]>([]);
  const [busy, setBusy] = useState<ServiceCode | null>(null);
  useEffect(() => { if (settings) setEnabled(integrationServices.filter((service) => enabledInList(settings.enabled_services, service.code)).map((service) => service.code)); }, [settings?.enabled_services]); // eslint-disable-line react-hooks/exhaustive-deps

  const logs = useQuery({
    queryKey: ["integration-log-stats"],
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase.from("api_logs").select("success,response_time").gte("created_at", since).limit(1000);
      if (error) throw new Error("تعذر تحميل إحصاءات الاتصال");
      return { total: data.length, failed: data.filter((row) => !row.success).length, average: data.length ? Math.round(data.reduce((sum, row) => sum + (row.response_time ?? 0), 0) / data.length) : 0 };
    },
  });

  async function toggle(code: ServiceCode, checked: boolean) {
    const before = enabled;
    const next = checked ? [...new Set([...enabled, code])] : enabled.filter((value) => value !== code);
    setEnabled(next); setBusy(code);
    try {
      const result = await run({ action: "services", services: next });
      if (!result.ok) throw new Error(result.message ?? "تعذر حفظ التفعيل");
      toast.success("حُفظ تفعيل الخدمة");
    } catch (cause) { setEnabled(before); toast.error(errorText(cause)); } finally { setBusy(null); }
  }

  const connection = !settings ? { label: "لا يوجد مفتاح", tone: "text-muted-foreground" } : settings.last_test_ok === true ? { label: "الاتصال والمصادقة ناجحان", tone: "text-success" } : settings.last_test_ok === false ? { label: "فشل آخر اختبار", tone: "text-destructive" } : { label: "لم يُختبر بعد", tone: "text-warning" };

  return (
    <>
      <PageHeader title="SofizPay Integration" description="مركز فعلي لإدارة الاتصال والخدمات والمراقبة؛ لا يعرض أي مفتاح سري.">
        <Button asChild variant="outline"><Link to="/settings"><Settings className="size-4" />إعدادات API</Link></Button>
        <Button asChild><Link to="/connection"><PlugZap className="size-4" />اختبار الاتصال</Link></Button>
      </PageHeader>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="frame p-4"><p className="text-xs text-muted-foreground">حالة الاتصال</p><p className={cn("mt-1 font-bold", connection.tone)}>{connection.label}</p><p className="mt-1 text-xs text-muted-foreground">{settings?.last_test_message ?? "احفظ المفتاح ثم اختبره"}</p></div>
        <div className="frame p-4"><p className="text-xs text-muted-foreground">طلبات آخر 24 ساعة</p><p className="mt-1 text-2xl font-bold tabular-nums">{logs.data?.total ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">متوسط الرد {logs.data?.average ?? 0} مللي ثانية</p></div>
        <div className="frame p-4"><p className="text-xs text-muted-foreground">أخطاء الاتصال</p><p className={cn("mt-1 text-2xl font-bold tabular-nums", (logs.data?.failed ?? 0) > 0 ? "text-destructive" : "text-success")}>{logs.data?.failed ?? "—"}</p><Link to="/logs" className="mt-1 inline-flex items-center gap-1 text-xs text-primary">افتح السجل<ArrowLeft className="size-3" /></Link></div>
        <div className="frame p-4"><p className="text-xs text-muted-foreground">عمليات غير مؤكدة</p><p className={cn("mt-1 text-2xl font-bold tabular-nums", (admin.data?.authorized && admin.data.unknown > 0) ? "text-warning" : "text-success")}>{admin.data?.authorized ? admin.data.unknown : "—"}</p><Link to="/transactions" className="mt-1 inline-flex items-center gap-1 text-xs text-primary">راجع العمليات<ArrowLeft className="size-3" /></Link></div>
      </section>

      {((admin.data?.authorized && admin.data.unknown > 0) || settings?.last_test_ok === false) && (
        <div role="alert" className="mt-4 flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm"><CircleAlert className="mt-0.5 size-5 shrink-0 text-warning" /><p>توجد حالة تحتاج مراجعة. لا تُعد إرسال أي طلب غير مؤكد؛ استخدم تفاصيل العملية أو المصالحة أولاً.</p></div>
      )}

      <section className="frame mt-4 p-4 sm:p-6">
        <div className="flex items-center gap-3"><span className="inline-flex size-10 items-center justify-center rounded-2xl bg-primary-soft text-primary"><Activity className="size-5" /></span><div><h2 className="font-bold">تفعيل الخدمات</h2><p className="text-xs text-muted-foreground">التعطيل يوقف الطلبات الجديدة للخدمة ولا يحذف سجلها.</p></div></div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {integrationServices.map((service) => (
            <li key={service.code} className="flex items-center gap-3 rounded-2xl border p-3">
              <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="font-semibold">{service.name}</p><span className="rounded-full bg-muted px-2 py-0.5 text-[0.65rem] text-muted-foreground">{service.priority}</span></div><p className="mt-1 text-xs leading-5 text-muted-foreground">{service.description}</p></div>
              <Switch dir="ltr" aria-label={`تفعيل ${service.name}`} checked={enabled.includes(service.code)} disabled={!settings || busy !== null} onCheckedChange={(checked) => toggle(service.code, checked)} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => <Link key={link.to} to={link.to} className="frame group flex items-center gap-3 p-4 hover:border-primary"><span className="inline-flex size-10 items-center justify-center rounded-2xl bg-primary-soft text-primary"><ShoppingBag className="size-4" /></span><span className="min-w-0 flex-1"><span className="block font-semibold">{link.label}</span><span className="text-xs text-muted-foreground">{link.description}</span></span><ArrowLeft className="size-4 text-muted-foreground transition-transform group-hover:-translate-x-1" /></Link>)}
      </section>

      <section className="frame mt-4 flex flex-wrap items-center gap-3 p-4 text-sm">
        <ScrollText className="size-5 text-primary" /><p className="min-w-0 flex-1 text-muted-foreground">التقرير الكامل للـ Endpoints والتعارضات والمعلومات المطلوبة محفوظ في وثائق المشروع. لا توجد بيانات تجريبية بدل API الحقيقي.</p>
      </section>
    </>
  );
}
