import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, CreditCard, Pencil, Plus, Receipt, Smartphone, Sparkles, Wifi } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo, categoryLogo } from "@/components/brand-logos";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { OperatorMark, PageHeader } from "@/components/status-badge";
import { supabase } from "@/integrations/supabase/client";
import { errorText } from "@/lib/admin-client";
import { useCategories } from "@/lib/catalog-client";
import { manageCustomers } from "@/lib/customers.functions";
import { categoryKinds, categorySchema, isSellable, operatorName, PRODUCTS, readRates, type Category, type CategoryKind, type ProductCode } from "@/lib/sofizpay";

export const Route = createFileRoute("/_authenticated/categories")({
  head: () => ({
    meta: [
      { title: "الفئات والنسب — SofizPay Flexy" },
      { name: "description", content: "ترتيب فئات الخدمات ونسبها الافتراضية، وجدول نسب كل العملاء." },
      { property: "og:title", content: "الفئات والنسب — SofizPay Flexy" },
      { property: "og:description", content: "ترتيب فئات الخدمات ونسبها الافتراضية، وجدول نسب كل العملاء." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CategoriesPage,
});

const kindIcon = { flexy: Smartphone, card: CreditCard, internet: Wifi, bill: Receipt, other: Sparkles } as const;
type Draft = { slug: string; name: string; kind: CategoryKind; sort: string; active: boolean; rate: string; isNew: boolean };

function CategoriesPage() {
  const manage = useServerFn(manageCustomers);
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(category: Category) {
    const result = await manage({ data: { action: "category", category } });
    await queryClient.invalidateQueries({ queryKey: ["categories"] });
    return result;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError(null);
    const parsed = categorySchema.safeParse({ slug: draft.slug.trim(), name: draft.name, kind: draft.kind, sort: Number(draft.sort || 0), active: draft.active, default_percentage: Number(draft.rate || 0) });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "تحقق من البيانات");
    if (draft.isNew && categories.data?.some((c) => c.slug === parsed.data.slug)) return setError("هذا المعرّف مستخدم.");
    setBusy(true);
    try {
      const result = await save(parsed.data);
      if (!result.ok) return setError(result.message);
      toast.success(result.message);
      setDraft(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function swap(index: number, step: -1 | 1) {
    const all = categories.data ?? [];
    const a = all[index];
    const b = all[index + step];
    if (!a || !b) return;
    setBusy(true);
    try {
      await save({ ...a, sort: index + step + 1 });
      await save({ ...b, sort: index + 1 });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="الفئات والنسب" description="رتّب الخدمات كما يراها العميل، وحدّد النسبة التي يبدأ بها كل عميل جديد.">
        <Button onClick={() => { setError(null); setDraft({ slug: "", name: "", kind: "other", sort: String((categories.data?.length ?? 0) + 1), active: true, rate: "", isNew: true }); }}><Plus className="size-4" />فئة جديدة</Button>
      </PageHeader>

      {categories.isPending ? (
        <Skeleton className="h-40 w-full rounded-3xl" />
      ) : categories.isError ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">{errorText(categories.error)}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {categories.data.map((c, index, all) => {
            const Icon = kindIcon[c.kind];
            const logo = categoryLogo(c.slug);
            return (
              <li key={c.slug} className={`frame grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-4 ${c.active ? "" : "opacity-60"}`}>
                {logo ? <BrandLogo name={logo} decorative /> : <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary"><Icon className="size-5" /></span>}
                <div className="min-w-0">
                  <p className="truncate font-bold">{c.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{categoryKinds[c.kind]} · {c.active ? "ظاهرة" : "مخفية"}{isSellable(c.slug) ? "" : " · قريباً للعملاء"}</p>
                  <p className="mt-0.5 text-xs">النسبة الافتراضية <span className="font-bold tabular-nums text-primary">{c.default_percentage}%</span></p>
                </div>
                <div className="flex shrink-0 items-center">
                  <Button size="icon" variant="ghost" aria-label={`رفع ${c.name}`} disabled={busy || index === 0} onClick={() => swap(index, -1)}><ChevronUp className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label={`إنزال ${c.name}`} disabled={busy || index === all.length - 1} onClick={() => swap(index, 1)}><ChevronDown className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label={`تعديل ${c.name}`} onClick={() => { setError(null); setDraft({ slug: c.slug, name: c.name, kind: c.kind, sort: String(c.sort), active: c.active, rate: String(c.default_percentage), isNew: false }); }}><Pencil className="size-4" /></Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <RatesTable />

      <Dialog open={draft !== null} onOpenChange={(next) => { if (!next && !busy) setDraft(null); }}>
        <DialogContent dir="rtl">
          {draft && (
            <form onSubmit={submit} noValidate className="space-y-4">
              <DialogHeader>
                <DialogTitle>{draft.isNew ? "فئة جديدة" : "تعديل الفئة"}</DialogTitle>
                <DialogDescription>{draft.isNew ? "الفئة الجديدة تظهر للعملاء بنسبتها مع عبارة «قريباً» حتى يُربط شراؤها." : isSellable(draft.slug) ? "إخفاء هذه الفئة يوقف شحنها عند العملاء." : "هذه الفئة تظهر للعملاء بعبارة «قريباً»."}</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="cat-name">الاسم</Label>
                  <Input id="cat-name" className="mt-1.5" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="cat-slug">المعرّف</Label>
                  <Input id="cat-slug" dir="ltr" placeholder="cards" className="mt-1.5" disabled={!draft.isNew} value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase() })} />
                </div>
                <div>
                  <Label htmlFor="cat-kind">النوع</Label>
                  <select id="cat-kind" className="mt-1.5 h-10 w-full rounded-xl border bg-background px-3 text-sm" disabled={!draft.isNew && isSellable(draft.slug)} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as CategoryKind })}>
                    {Object.entries(categoryKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div>
                  <Label htmlFor="cat-rate">النسبة الافتراضية %</Label>
                  <Input id="cat-rate" dir="ltr" inputMode="decimal" placeholder="0" className="mt-1.5" value={draft.rate} onChange={(e) => setDraft({ ...draft, rate: e.target.value.replace(/[^\d.]/g, "") })} />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-2xl border px-4 py-3">
                <Label htmlFor="cat-active">ظاهرة للعملاء</Label>
                <Switch id="cat-active" dir="ltr" checked={draft.active} onCheckedChange={(active) => setDraft({ ...draft, active })} />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDraft(null)} disabled={busy}>تراجع</Button>
                <Button type="submit" disabled={busy}>{busy ? "لحظة…" : "حفظ"}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Every customer's flat rate per product in one table; a cell saves when you leave it. */
function RatesTable() {
  const manage = useServerFn(manageCustomers);
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["customers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("*").order("created_at", { ascending: false });
      if (error) throw new Error("تعذر تحميل العملاء");
      return data;
    },
  });

  async function save(id: string, product: ProductCode, text: string, before: number) {
    const percentage = Number(text);
    if (text === "" || !Number.isFinite(percentage) || percentage < 0 || percentage > 100) { toast.error("النسبة يجب أن تكون بين 0 و100"); return; }
    if (percentage === before) return;
    try {
      const result = await manage({ data: { action: "rate", id, product, percentage } });
      if (result.ok) toast.success(result.message); else toast.error(result.message);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
    }
  }

  return (
    <section className="frame mt-6 p-4 sm:p-6">
      <h2 className="font-bold">نسب العملاء</h2>
      <p className="mt-1 text-xs text-muted-foreground">غيّر الرقم ثم اخرج من الخانة ليُحفظ. النسب حسب المبلغ تُضبط من صفحة العملاء.</p>
      {list.isPending ? (
        <Skeleton className="mt-4 h-24 w-full rounded-2xl" />
      ) : list.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">{errorText(list.error)}</p>
      ) : list.data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">لا يوجد عملاء بعد.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th scope="col" className="py-2 text-start font-medium">العميل</th>
                {PRODUCTS.map((code) => <th key={code} scope="col" className="px-1 py-2 text-center font-medium"><span className="flex items-center justify-center gap-1.5"><OperatorMark operator={code} className="size-6 rounded-lg text-[10px]" />{operatorName(code)}</span></th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.data.map((customer) => {
                const rates = readRates(customer.rates);
                return (
                  <tr key={customer.id}>
                    <th scope="row" className="max-w-40 py-2 text-start font-normal">
                      <p className="truncate font-semibold">{customer.name || "بدون اسم"}</p>
                      <p dir="ltr" className="truncate text-end text-xs text-muted-foreground">{customer.email}</p>
                    </th>
                    {PRODUCTS.map((code) => (
                      <td key={`${code}-${rates[code]}`} className="px-1 py-2">
                        <Input aria-label={`نسبة ${customer.name || customer.email} في ${operatorName(code)}`} dir="ltr" inputMode="decimal" className="mx-auto h-9 w-16 px-2 text-center tabular-nums" defaultValue={rates[code]} onBlur={(e) => save(customer.id, code, e.target.value.trim(), rates[code])} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
