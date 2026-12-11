import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { RefreshCw, Search, Sparkles } from "lucide-react";
import { BrandGallery } from "@/components/brand-gallery";
import { BrandLogo, offerLogo } from "@/components/brand-logos";
import { DigitalPurchase } from "@/components/digital-purchase";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/status-badge";
import { errorText, useProducts } from "@/lib/admin-client";
import { groupProducts, type Product } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/offers")({
  head: () => ({
    meta: [
      { title: "العروض — SofizPay Flexy" },
      { name: "description", content: "قائمة العروض والمنتجات الرقمية المتوفرة حالياً لدى SofizPay مع أسعارها." },
      { property: "og:title", content: "العروض — SofizPay Flexy" },
      { property: "og:description", content: "قائمة العروض والمنتجات الرقمية المتوفرة حالياً لدى SofizPay مع أسعارها." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OffersPage,
});

const price = new Intl.NumberFormat("fr-DZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function OffersPage() {
  const products = useProducts();
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState<string | null>(null);
  const [purchase, setPurchase] = useState<Product | null>(null);
  const groups = useMemo(() => groupProducts(products.data ?? []), [products.data]);
  const term = search.trim().toLowerCase();
  const shown = groups
    .filter((group) => family === null || group.name === family)
    .map((group) => ({ ...group, items: term ? group.items.filter((item) => item.name.toLowerCase().includes(term)) : group.items }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <PageHeader title="العروض" description="تُجلب مباشرةً من SofizPay بأسعارها الحالية.">
        <Button variant="outline" onClick={() => products.refetch()} disabled={products.isFetching}>
          <RefreshCw className={cn("size-4", products.isFetching && "animate-spin")} />
          {products.isFetching ? "جارٍ الجلب…" : "جلب العروض"}
        </Button>
      </PageHeader>

      <section className="frame p-4 sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><Sparkles className="size-5" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold">عروض الألعاب والتطبيقات</h2>
            <p className="text-xs text-muted-foreground">
              {products.data ? `${products.data.length} عرضاً متوفراً الآن` : "قائمة SofizPay الرسمية"} · الشراء متاح للمنتجات التي تحمل رموزها الموثقة
            </p>
          </div>
        </div>

        <label htmlFor="offer-search" className="sr-only">ابحث في العروض</label>
        <div className="flex h-12 items-center gap-3 rounded-2xl border border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25">
          <Search className="size-4.5 shrink-0 text-muted-foreground" />
          <input id="offer-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث باسم العرض، مثل PUBG" className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground/60" />
        </div>

        {groups.length > 0 && (
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {[{ name: null as string | null, label: "الكل", count: products.data?.length ?? 0 }, ...groups.map((g) => ({ name: g.name as string | null, label: g.name, count: g.items.length }))].map((chip) => (
              <button key={chip.label} type="button" aria-pressed={family === chip.name} onClick={() => setFamily(chip.name)} className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors", family === chip.name ? "border-primary bg-primary-soft font-semibold text-accent-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted")}>
                <span dir="auto">{chip.label}</span> <span className="tabular-nums opacity-70">{chip.count}</span>
              </button>
            ))}
          </div>
        )}

        <div className="mt-4">
          {products.isPending ? (
            <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-2xl" />)}</div>
          ) : products.isError ? (
            <div role="alert" className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
              <p className="font-semibold">تعذر جلب العروض</p>
              <p className="mt-1">{errorText(products.error)}</p>
            </div>
          ) : shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{products.data.length === 0 ? "لا توجد عروض متوفرة لدى SofizPay الآن." : "لا يوجد عرض بهذا الاسم."}</p>
          ) : (
            <div className="space-y-5">
              {shown.map((group) => (
                <div key={group.name}>
                  <h3 dir="auto" className="mb-2 text-sm font-semibold text-muted-foreground">{group.name}</h3>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {group.items.map((item) => {
                      const logo = offerLogo(item.name);
                      return (
                        <li key={item.name} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card px-3 py-2.5">
                          {logo ? <BrandLogo name={logo} decorative className="size-10 rounded-xl" /> : <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary"><Sparkles className="size-4" /></span>}
                          <span dir="auto" className="min-w-0 truncate text-sm font-medium">{item.name}</span>
                          <span className="flex shrink-0 flex-col items-end gap-2">
                            <span className="text-sm font-bold tabular-nums"><span dir="ltr">{price.format(Number(item.price))}</span> <span className="text-xs font-normal text-muted-foreground">دج</span></span>
                            {item.operator && item.offer && <Button size="sm" variant="outline" onClick={() => setPurchase(item)}>شراء</Button>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <BrandGallery />
      {purchase && <DigitalPurchase product={purchase} onClose={() => setPurchase(null)} />}
    </>
  );
}
