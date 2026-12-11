import { createFileRoute } from "@tanstack/react-router";
import { CustomerGamesSection } from "@/components/customer-catalog";
import { PageHeader } from "@/components/status-badge";
import { useCustomerData } from "@/lib/customer-client";

export const Route = createFileRoute("/_authenticated/my/catalog")({
  head: () => ({
    meta: [
      { title: "الألعاب والتطبيقات — حسابي" },
      { name: "description", content: "كتالوج الألعاب والتطبيقات المتاحة للعميل، مع صفحة مستقلة ونسبة ربح كل باقة." },
      { property: "og:title", content: "الألعاب والتطبيقات — حسابي" },
      { property: "og:description", content: "كتالوج الألعاب والتطبيقات المتاحة للعميل، مع صفحة مستقلة ونسبة ربح كل باقة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CustomerCatalogPage,
});

function CustomerCatalogPage() {
  const account = useCustomerData();
  if (!account.data) return null;
  return (
    <>
      <PageHeader title="الألعاب والتطبيقات" description="اختر لعبة أو تطبيقاً لفتح صفحته وعرض جميع باقاته وأسعارها الحالية." />
      <CustomerGamesSection rates={account.data.customer.rates} rules={account.data.rules} />
    </>
  );
}
