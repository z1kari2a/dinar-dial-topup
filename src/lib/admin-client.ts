import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminData, apiAction } from "./sofizpay.functions";
import type { Bill, ServiceCode } from "./integration";
import type { Product, Transaction } from "./sofizpay";

export type ActionResult = {
  ok: boolean;
  message: string | null;
  transaction?: Transaction;
  hasMore?: boolean;
  nextOffset?: number;
  products?: Product[];
  bills?: Bill[];
  services?: ServiceCode[];
  invoices?: unknown[];
  items?: unknown[];
  invoice?: unknown;
  item?: unknown;
  checkedAt?: string;
  httpStatus?: number | null;
};

export function useAdminData() {
  const fn = useServerFn(adminData);
  return useQuery({ queryKey: ["admin"], queryFn: () => fn() });
}

export type ActionInput = NonNullable<Parameters<typeof apiAction>[0]>["data"];

/** Runs one admin action and refreshes every list afterwards. */
export function useApiAction() {
  const fn = useServerFn(apiAction);
  const queryClient = useQueryClient();
  return async (data: ActionInput): Promise<ActionResult> => {
    try {
      return (await fn({ data })) as ActionResult;
    } finally {
      void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "products" });
    }
  };
}

/** SofizPay's live catalogue; fetched on its own so refreshing it never restarts itself. */
export function useProducts() {
  const fn = useServerFn(apiAction);
  return useQuery({
    queryKey: ["products"],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const result = (await fn({ data: { action: "products" } })) as ActionResult;
      if (!result.ok) throw new Error(result.message ?? "تعذر جلب العروض من SofizPay");
      return result.products ?? [];
    },
  });
}

export function errorText(error: unknown) {
  return error instanceof Error && error.message ? error.message : "حدث خطأ غير متوقع";
}
