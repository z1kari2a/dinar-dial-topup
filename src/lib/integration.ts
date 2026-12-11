import { z } from "zod";
import type { Product } from "./sofizpay";

export const serviceCodes = ["phone", "internet", "games", "bills", "merchant"] as const;
export type ServiceCode = (typeof serviceCodes)[number];

export const integrationServices: { code: ServiceCode; name: string; description: string; priority: "P1" | "P2" | "P3" }[] = [
  { code: "phone", name: "شحن الهاتف", description: "Mobilis وDjezzy وOoredoo مع التحقق من العملية.", priority: "P1" },
  { code: "internet", name: "إنترنت Idoom", description: "Idoom 4G وADSL بالمبالغ الموثقة.", priority: "P1" },
  { code: "games", name: "الألعاب والتطبيقات", description: "الكتالوج الحي وشراء الباقات بمعرف الحساب.", priority: "P2" },
  { code: "bills", name: "دفع الفواتير", description: "سونلغاز واتصالات الجزائر وADE وSEAAL.", priority: "P2" },
  { code: "merchant", name: "فواتير وعناصر التاجر", description: "إنشاء وتحديث الفواتير وإدارة العناصر.", priority: "P3" },
];

export const digitalOrderSchema = z.object({
  internalId: z.uuid(),
  playerId: z.string().trim().min(2, "أدخل معرف اللاعب أو الحساب").max(100),
  name: z.string().trim().min(1).max(160),
  operator: z.string().trim().min(1).max(60),
  offer: z.string().trim().min(1).max(100),
  amount: z.number().positive().finite(),
  confirmed: z.literal(true),
});
export type DigitalOrderInput = z.infer<typeof digitalOrderSchema>;
/** Only the exact live catalogue line may be bought; stale prices and altered codes fail closed. */
export function matchingDigitalProduct(products: Product[], input: Pick<DigitalOrderInput, "name" | "operator" | "offer" | "amount">) {
  return products.find((product) => product.name === input.name && product.operator === input.operator && product.offer === input.offer && Math.abs(Number(product.price) - input.amount) < 0.001);
}

export const billServices = ["sonelgaz", "idoom", "ade", "seaal"] as const;
export type BillService = (typeof billServices)[number];
export const billServiceNames: Record<BillService, string> = {
  sonelgaz: "سونلغاز",
  idoom: "اتصالات الجزائر",
  ade: "الجزائرية للمياه ADE",
  seaal: "سيال SEAAL",
};
export const billFetchSchema = z.object({
  service: z.enum(billServices),
  reference: z.string().trim().min(5, "أدخل مرجع الفاتورة").max(40),
  billNumber: z.string().trim().max(40).optional(),
  ebb: z.string().trim().max(40).optional(),
});
export type BillFetchInput = z.infer<typeof billFetchSchema>;
export const billPaySchema = billFetchSchema.extend({
  internalId: z.uuid(),
  amount: z.number().positive().finite(),
  confirmed: z.literal(true),
});
export type BillPayInput = z.infer<typeof billPaySchema>;
export type Bill = { billNumber: string; amount: number; ebb: string; customerNumber: string; label: string };
/** A payment uses one selected live bill and its current amount, never a browser-edited substitute. */
export function selectBillForPayment(bills: Bill[], billNumber: string | undefined, amount: number) {
  const bill = bills.find((row) => row.billNumber === billNumber) ?? (bills.length === 1 ? bills[0] : undefined);
  return bill && Math.abs(bill.amount - amount) < 0.001 ? bill : undefined;
}

export const merchantItemInput = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500),
  unitPrice: z.number().positive().finite(),
  category: z.string().trim().max(80),
  sku: z.string().trim().min(1).max(80),
});
export const createItemsSchema = z.object({
  items: z.array(merchantItemInput).min(1, "أضف عنصراً واحداً على الأقل").max(20),
  invoiceId: z.string().trim().max(100).optional(),
});
export const updateItemSchema = z.object({
  itemId: z.string().trim().min(1).max(100),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500),
  unitPrice: z.number().positive().finite(),
  category: z.string().trim().max(80),
  active: z.boolean(),
});
export const invoiceItemSchema = z.object({
  description: z.string().trim().min(2).max(300),
  quantity: z.number().int().positive().max(10000),
  unitPrice: z.number().positive().finite(),
});
export const createInvoiceSchema = z.object({
  amount: z.number().positive().finite(),
  items: z.array(invoiceItemSchema).max(50).default([]),
});
export const updateInvoiceSchema = z.object({
  invoiceId: z.string().trim().min(1).max(100),
  amount: z.number().positive().finite(),
  status: z.enum(["PENDING", "PAID", "CANCELLED"]),
});

export function enabledInList(value: unknown, service: ServiceCode) {
  return Array.isArray(value) && value.includes(service);
}
