import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SofizPay Flexy — لوحة شحن الهاتف" },
      { name: "description", content: "لوحة إدارية خاصة لإرسال شحن الهاتف عبر SofizPay والتحقق من حالة كل عملية." },
      { property: "og:title", content: "SofizPay Flexy — لوحة شحن الهاتف" },
      { property: "og:description", content: "لوحة إدارية خاصة لإرسال شحن الهاتف عبر SofizPay والتحقق من حالة كل عملية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
