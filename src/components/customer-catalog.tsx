import { Link } from "@tanstack/react-router";
import { DigitalPurchase } from "@/components/digital-purchase";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChevronLeft, Gamepad2, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { BrandLogo, offerLogo } from "@/components/brand-logos";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { customerMessage, customerRejection } from "@/lib/customer-messages";
import { useCustomerCatalog } from "@/lib/customer-client";
import { groupProducts, profitFor, rateFor, type Product, type RateRule, type Rates } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";

const money = new Intl.NumberFormat("fr-DZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ProductFamilyLogo({ name, className, eager = false }: { name: string; className?: string; eager?: boolean }) {
  const logo = offerLogo(name);
  return logo
    ? <BrandLogo name={logo} decorative eager={eager} {...(className ? { className } : {})} />
    : <span aria-hidden className={cn("inline-flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary", className)}><Gamepad2 className="size-6" /></span>;
}

export function CustomerGamesSection({ rates, rules, preview = false }: { rates: Rates; rules: RateRule[]; preview?: boolean }) {
  const catalog = useCustomerCatalog();
  const [search, setSearch] = useState("");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [purchase, setPurchase] = useState<Product | null>(null);
  const groups = useMemo(() => groupProducts(catalog.data?.products ?? []), [catalog.data?.products]);
  const term = search.trim().toLowerCase();
  const active = groups.find((group) => group.name === openGroup) ?? null;
  const shown = groups.filter((group) => !term || group.name.toLowerCase().includes(term));

  return (
    <section className="frame p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary"><Gamepad2 className="size-5" /></span>
          <div>
            <h2 className="font-bold">الألعاب والتطبيقات</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">نسبتك العامة {rates.games}%، وتظهر النسبة الخاصة بالمبلغ داخل كل منتج.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="icon" variant="ghost" aria-label="تحديث الألعاب والتطبيقات" disabled={catalog.isFetching} onClick={() => catalog.refetch()}><RefreshCw className={cn("size-4", catalog.isFetching && "animate-spin")} /></Button>
          {preview && <Button asChild size="sm" variant="outline"><Link to="/my/catalog">عرض الكل<ChevronLeft className="size-4" /></Link></Button>}
        </div>
      </div>

      {!preview && (
        <div className="mt-4 flex h-11 items-center gap-3 rounded-2xl border border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input aria-label="ابحث عن لعبة أو تطبيق" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم اللعبة أو التطبيق" className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground/60" />
        </div>
      )}

      {catalog.isPending ? (
        <div className="mt-4 grid grid-cols-3 gap-2.5">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-28 rounded-2xl" />)}</div>
      ) : catalog.isError ? (
        <p role="alert" className="mt-4 rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">{customerRejection(catalog.error)}</p>
      ) : !catalog.data?.enabled ? (
        <p className="mt-4 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">{customerMessage(catalog.data?.message)}</p>
      ) : (
        <>
          {catalog.data.message && <p className="mt-4 rounded-2xl bg-warning/15 p-3 text-xs text-warning">{customerMessage(catalog.data.message)}</p>}
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{groups.length === 0 ? "لا توجد باقات متاحة الآن." : "لا توجد لعبة أو تطبيق بهذا الاسم."}</p>
          ) : (
            <ul className={cn("mt-4 gap-2.5", preview ? "-mx-1 flex snap-x overflow-x-auto px-1 pb-2 [&>li]:w-28 [&>li]:shrink-0 [&>li]:snap-start" : "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5")}>
              {shown.map((group) => {
                const cheapest = group.items[0];
                return (
                  <li key={group.name}>
                    <button type="button" onClick={() => setOpenGroup(group.name)} className="group flex h-full w-full flex-col items-center gap-1.5 rounded-2xl border bg-card p-2.5 text-center shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-md">
                      <ProductFamilyLogo name={group.name} className="size-12 rounded-2xl" />
                      <span dir="auto" className="line-clamp-2 min-h-8 text-xs font-bold leading-4">{group.name}</span>
                      {cheapest && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] text-primary">من <span dir="ltr" className="font-bold tabular-nums">{money.format(Number(cheapest.price))}</span> دج</span>}
                      <span className="text-[10px] text-muted-foreground">{group.items.length} {group.items.length === 1 ? "عرض" : "عروض"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <Dialog open={active !== null} onOpenChange={(open) => !open && setOpenGroup(null)}>
        {active && (
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader className="items-center text-center">
              <ProductFamilyLogo name={active.name} eager className="size-20 rounded-3xl" />
              <DialogTitle dir="auto">{active.name}</DialogTitle>
              <DialogDescription>اختر العرض، ثم أدخل معرف اللاعب أو الحساب وأكّد قبل الشحن.</DialogDescription>
            </DialogHeader>
            <ul className="grid gap-2">
              {active.items.map((product) => {
                const amount = Number(product.price);
                const rate = rateFor(amount, "games", rules, rates.games);
                const available = Boolean(product.operator && product.offer);
                return (
                  <li key={`${product.name}-${product.offer ?? ""}`}>
                    <button type="button" disabled={!available} onClick={() => { setPurchase(product); setOpenGroup(null); }} className="flex w-full items-center justify-between gap-3 rounded-2xl border bg-card p-3 text-start transition-colors hover:border-primary hover:bg-primary-soft/40 disabled:opacity-50">
                      <span className="min-w-0">
                        <span dir="auto" className="block text-sm font-semibold">{product.name}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">ربحك {rate}% · <span dir="ltr">{money.format(profitFor(amount, rate))}</span> دج</span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums"><span dir="ltr">{money.format(amount)}</span> <span className="text-xs font-normal text-muted-foreground">دج</span></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </DialogContent>
        )}
      </Dialog>
      {purchase && <DigitalPurchase customer product={purchase} onClose={() => setPurchase(null)} />}
    </section>
  );
}
