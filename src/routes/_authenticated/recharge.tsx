import { createFileRoute } from "@tanstack/react-router";
import { RechargePanel } from "@/components/recharge-panel";
import { PageHeader } from "@/components/status-badge";

export const Route = createFileRoute("/_authenticated/recharge")({
  head: () => ({
    meta: [
      { title: "شحن الهاتف — SofizPay Flexy" },
      { name: "description", content: "إرسال طلب شحن هاتف حقيقي عبر SofizPay مع تأكيد قبل التنفيذ." },
      { property: "og:title", content: "شحن الهاتف — SofizPay Flexy" },
      { property: "og:description", content: "إرسال طلب شحن هاتف حقيقي عبر SofizPay مع تأكيد قبل التنفيذ." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RechargePage,
});

function RechargePage() {
  return (
    <>
      <PageHeader title="الشحن" description="الطلب حقيقي ويُخصم من محفظتك. لا تُعتبر العملية ناجحة حتى تؤكدها SofizPay." />
      <div className="mx-auto max-w-xl">
        <RechargePanel />
      </div>
    </>
  );
}
