import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Coins, Gamepad2, RefreshCw, Search, UserRound, Wallet } from "lucide-react";
import { useState } from "react";
import { ProductFamilyLogo } from "@/components/customer-catalog";
import { DigitalPurchase } from "@/components/digital-purchase";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/status-badge";
import { customerMessage, customerRejection } from "@/lib/customer-messages";
import { useCustomerCatalog, useCustomerData } from "@/lib/customer-client";
import { findProductGroup, profitFor, rateFor, type Product } from "@/lib/sofizpay";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/my/$slug")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.slug} — الألعاب والتطبيقات` },
      { name: "description", content: "باقات المنتج الرقمي وأسعارها الحالية ونسبة ربح العميل، مع تأكيد معرف المستفيد قبل الشراء." },
      { property: "og:title", content: `${params.slug} — الألعاب والتطبيقات` },
      { property: "og:description", content: "باقات المنتج الرقمي وأسعارها الحالية ونسبة ربح العميل، مع تأكيد معرف المستفيد قبل الشراء." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CustomerProductPage,
});

const money = new Intl.NumberFormat("fr-DZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function CustomerProductPage() {
  const { slug } = Route.useParams();
  const account = useCustomerData();
  const catalog = useCustomerCatalog();
  const [purchase, setPurchase] = useState<Product | null>(null);
  const [search, setSearch] = useState("");
  const group = catalog.data ? findProductGroup(catalog.data.products, slug) : null;

  if (account.isPending || catalog.isPending) {
    return <div className="space-y-4"><Skeleton className="h-36 w-full rounded-3xl" /><Skeleton className="h-72 w-full rounded-3xl" /></div>;
  }
  if (account.isError || catalog.isError) {
    return <p role="alert" className="frame bg-destructive/10 p-5 text-sm text-destructive">{customerRejection(account.error ?? catalog.error)}</p>;
  }
  if (!catalog.data?.enabled) {
    return <div className="frame p-6 text-center"><p className="text-sm text-muted-foreground">{customerMessage(catalog.data?.message)}</p><Button asChild variant="outline" className="mt-4"><Link to="/my/catalog">العودة إلى المنتجات</Link></Button></div>;
  }
  if (!group) {
    return <div className="frame p-8 text-center"><Gamepad2 className="mx-auto size-8 text-muted-foreground" /><h1 className="mt-3 text-lg font-bold">هذا المنتج غير متوفر الآن</h1><p className="mt-1 text-sm text-muted-foreground">ربما تغيّر اسمه أو لم تعد له باقات متاحة في الكتالوج.</p><Button asChild className="mt-5"><Link to="/my/catalog">عرض المنتجات المتاحة</Link></Button></div>;
  }

  const accountData = account.data;
  if (!accountData) return null;
  const packages = group.items.filter((product) => product.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3"><Link to="/my/catalog"><ArrowRight className="size-4" />كل الألعاب والتطبيقات</Link></Button>
      <PageHeader title={group.name} description={`${group.items.length} ${group.items.length === 1 ? "باقة متاحة" : "باقات متاحة"} بالأسعار الحالية.`}>
        <Button variant="outline" onClick={() => catalog.refetch()} disabled={catalog.isFetching}><RefreshCw className={cn("size-4", catalog.isFetching && "animate-spin")} />تحديث الأسعار</Button>
      </PageHeader>

      <section className="frame mb-4 flex flex-wrap items-center gap-4 p-5 sm:p-6">
        <ProductFamilyLogo name={group.name} eager className="size-20 rounded-3xl" />
        <div className="min-w-0 flex-1">
          <h2 dir="auto" className="text-xl font-bold">{group.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">باقات {group.name} والأسعار والأرباح المستحقة.</p>
        </div>
        <div className="rounded-2xl bg-success/12 px-4 py-3 text-success">
          <p className="flex items-center gap-1.5 text-xs"><Coins className="size-4" />نسبتك العامة</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums">{accountData.customer.rates.games}%</p>
        </div>
      </section>

      <section className="mb-5 border-y py-5">
        <h2 className="font-bold">متطلبات الشراء</h2>
        <dl className="mt-3 grid gap-4 sm:grid-cols-3">
          <div><dt className="flex items-center gap-2 text-sm font-semibold"><UserRound className="size-4 text-primary" />معرف المستفيد</dt><dd className="mt-1 text-sm text-muted-foreground">معرف اللاعب أو الحساب، حرفان أو رقمان على الأقل.</dd></div>
          <div><dt className="flex items-center gap-2 text-sm font-semibold"><Wallet className="size-4 text-primary" />الرصيد المتاح</dt><dd className="mt-1 text-sm text-muted-foreground"><span dir="ltr" className="font-bold text-foreground">{money.format(accountData.customer.balance)}</span> دج · يُخصم سعر الباقة كاملاً.</dd></div>
          <div><dt className="flex items-center gap-2 text-sm font-semibold"><Coins className="size-4 text-success" />أرباح الباقة</dt><dd className="mt-1 text-sm text-muted-foreground">تُسجّل ضمن أرباحك المستحقة عند نجاح الطلب.</dd></div>
        </dl>
        {!accountData.customer.active && <p className="mt-3 text-sm text-destructive">حسابك موقوف؛ تواصل مع المدير لتفعيل الشراء.</p>}
      </section>
      {catalog.data.message && <p className="mb-4 rounded-2xl bg-warning/15 p-3 text-sm text-warning">{customerMessage(catalog.data.message)}</p>}
      <section className="frame p-4 sm:p-6">
        <h2 className="font-bold">اختر الباقة</h2>
        <p className="mt-1 text-xs text-muted-foreground">يُخصم السعر كاملاً من رصيدك، ويُضاف ربحك إلى الأرباح المستحقة عند نجاح العملية.</p>
        <div className="relative mt-4"><Search className="pointer-events-none absolute right-3 top-3 size-4 text-muted-foreground" /><Input aria-label="ابحث عن باقة" placeholder="ابحث عن باقة" className="pr-9" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {packages.map((product) => {
            const amount = Number(product.price);
            const rate = rateFor(amount, "games", accountData.rules, accountData.customer.rates.games);
            const available = Boolean(product.operator && product.offer);
            return (
              <li key={`${product.name}-${product.offer ?? ""}`} className="flex flex-col rounded-2xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 dir="auto" className="font-semibold leading-6">{product.name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">نسبة ربحك <span className="font-bold text-success">{rate}%</span> · <span dir="ltr">{money.format(profitFor(amount, rate))}</span> دج</p>
                  </div>
                  <p className="shrink-0 text-lg font-bold tabular-nums"><span dir="ltr">{money.format(amount)}</span> <span className="text-xs font-normal text-muted-foreground">دج</span></p>
                </div>
                <Button className="mt-4 w-full" disabled={!available} onClick={() => setPurchase(product)}>{available ? "شراء الباقة" : "غير متاحة للشراء"}</Button>
              </li>
            );
          })}
        </ul>
        {packages.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">لا توجد باقة بهذا الاسم.</p>}
      </section>
      {purchase && <DigitalPurchase customer product={purchase} onClose={() => setPurchase(null)} />}
    </>
  );
}
