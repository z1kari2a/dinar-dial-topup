import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { errorText } from "@/lib/admin-client";
import { useBrand } from "@/lib/catalog-client";
import { manageCustomers } from "@/lib/customers.functions";
import { brandSchema, dateText } from "@/lib/sofizpay";

/** The site's name and tagline, shown in the header and on the sign-in screen. */
export function BrandSettings() {
  const brand = useBrand();
  const manage = useServerFn(manageCustomers);
  const queryClient = useQueryClient();
  const [name, setName] = useState(brand.name);
  const [tagline, setTagline] = useState(brand.tagline);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setName(brand.name); setTagline(brand.tagline); }, [brand.name, brand.tagline]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = brandSchema.safeParse({ name, tagline });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "تحقق من البيانات");
    setBusy(true);
    try {
      const result = await manage({ data: { action: "brand", brand: parsed.data } });
      await queryClient.invalidateQueries({ queryKey: ["brand"] });
      if (result.ok) toast.success(result.message); else setError(result.message);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="frame mt-6 max-w-2xl space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="font-bold">علامتك التجارية</h2>
        <p className="mt-1 text-xs text-muted-foreground">الاسم والوصف يظهران أعلى الموقع وفي شاشة الدخول.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="brand-name">اسم العلامة</Label>
          <Input id="brand-name" maxLength={60} className="mt-2" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="brand-tagline">الوصف</Label>
          <Input id="brand-tagline" maxLength={100} className="mt-2" value={tagline} onChange={(e) => setTagline(e.target.value)} />
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ العلامة"}</Button>
    </form>
  );
}

/** Notes people sent from the sign-in screen when they could not get in. */
export function LoginReports() {
  const reports = useQuery({
    queryKey: ["login-reports"],
    queryFn: async () => {
      const { data, error } = await supabase.from("login_reports").select("*").order("created_at", { ascending: false }).limit(30);
      if (error) throw new Error("تعذر تحميل البلاغات");
      return data;
    },
  });
  return (
    <section className="frame mt-6 max-w-2xl p-5 sm:p-6">
      <h2 className="font-bold">بلاغات الدخول</h2>
      <p className="mt-1 text-xs text-muted-foreground">رسائل الخطأ التي أرسلها المستخدمون من شاشة الدخول.</p>
      {reports.isError && <p role="alert" className="mt-3 text-sm text-destructive">{errorText(reports.error)}</p>}
      {reports.data?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">لا توجد بلاغات.</p>}
      <ul className="mt-2 divide-y">
        {reports.data?.map((r) => (
          <li key={r.id} className="py-3">
            <p className="text-sm break-words whitespace-pre-wrap">{r.message}</p>
            <p className="mt-1 text-xs text-muted-foreground"><span dir="ltr">{r.email || "بدون بريد"}</span> · {dateText(r.created_at)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
