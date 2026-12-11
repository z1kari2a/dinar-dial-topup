import type { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import type { Bill, BillFetchInput, BillPayInput, DigitalOrderInput } from "./integration";
import { matchingDigitalProduct, selectBillForPayment } from "./integration";
import { parseProductFamilies, parseProducts, type Product } from "./sofizpay";
import { object, provider, serviceEnabled, settings, submitOrder } from "./sofizpay.server";

type DB = typeof supabaseAdmin;

/** Documented two-step catalogue: list family names, then search each family for priced packages. */
export async function digitalCatalog(db: DB) {
  const root = await provider(db, "/services/get_products/", "POST", {}, null, true);
  if (!root.ok || root.body["status"] !== "success") return { ok: false as const, products: [] as Product[], message: root.message ?? "تعذر جلب قائمة الألعاب والتطبيقات" };
  const families = parseProductFamilies(root.body["products"]).slice(0, 50);
  const pages = await Promise.all(families.map(async (family) => {
    const response = await provider(db, "/services/get_products/", "POST", { search: family }, null, true);
    return response.ok && response.body["status"] === "success"
      ? { products: parseProducts(response.body["products"]), failed: false }
      : { products: [] as Product[], failed: true };
  }));
  const unique = new Map<string, Product>();
  for (const product of pages.flatMap((page) => page.products)) {
    unique.set(`${product.name}\u0000${product.operator ?? ""}\u0000${product.offer ?? ""}\u0000${product.price}`, product);
  }
  const failed = pages.filter((page) => page.failed).length;
  return {
    ok: true as const,
    products: [...unique.values()],
    message: failed ? `تعذر جلب باقات ${failed} من العائلات؛ حدّث الكتالوج لاحقاً` : null,
  };
}

/** Re-reads the live catalogue so a browser cannot alter a product's price or purchase codes. */
export async function purchaseDigital(db: DB, input: DigitalOrderInput, customer?: { id: string; rate: number }) {
  const config = await settings(db);
  if (!serviceEnabled(config, "games")) return { ok: false as const, message: "خدمة الألعاب معطلة من SofizPay Integration" };
  const catalogue = await provider(db, "/services/get_products/", "POST", { search: input.name }, null, true);
  if (!catalogue.ok) return { ok: false as const, message: catalogue.message ?? "تعذر التحقق من المنتج" };
  const match = matchingDigitalProduct(parseProducts(catalogue.body["products"]), input);
  if (!match) return { ok: false as const, message: "تغيّر المنتج أو سعره؛ حدّث العروض قبل الشراء" };
  return submitOrder(db, {
    internalId: input.internalId,
    phone: input.playerId,
    operator: input.operator,
    amount: Number(match.price),
    offer: input.offer,
    serviceType: "game",
    targetField: "playerId",
  }, customer);
}

function fetchBody(input: BillFetchInput) {
  if (input.service === "sonelgaz") return { customer_num: input.reference, ...(input.billNumber ? { bill_number: input.billNumber } : {}), ...(input.ebb ? { ebb: input.ebb } : {}) };
  if (input.service === "idoom") return { nd: input.reference };
  if (input.service === "ade") return { c_paiement: input.reference };
  return { customer_num: input.reference };
}

async function fetchBills(db: DB, input: BillFetchInput) {
  const config = await settings(db);
  if (!serviceEnabled(config, "bills")) return { ok: false as const, message: "خدمة الفواتير معطلة من SofizPay Integration", bills: [] as Bill[] };
  const response = await provider(db, `/api/operations/fetch/${input.service}/`, "POST", fetchBody(input), null, false, { baseUrl: "https://epay.sofizpay.com", auth: "rsa" });
  const rows = response.body["bills"];
  if (!response.ok || !Array.isArray(rows)) return { ok: false as const, message: response.message ?? "لم تُرجع الخدمة فواتير صالحة", bills: [] as Bill[] };
  const bills = rows.flatMap((raw): Bill[] => {
    const row = object(raw);
    const billNumber = row["bill_number"] ?? row["value"];
    const amount = Number(row["amount"]);
    if (typeof billNumber !== "string" || !billNumber || !Number.isFinite(amount) || amount <= 0) return [];
    return [{
      billNumber,
      amount,
      ebb: typeof row["ebb"] === "string" ? row["ebb"] : "",
      customerNumber: typeof row["customer_num"] === "string" ? row["customer_num"] : input.reference,
      label: typeof row["label"] === "string" ? row["label"] : `${billNumber} — ${amount} دج`,
    }];
  });
  return { ok: true as const, message: null, bills };
}

export async function getBills(db: DB, input: BillFetchInput) {
  return fetchBills(db, input);
}

/** Fetch → verify the live amount → save bill metadata → reserve and pay once. */
export async function payBill(db: DB, input: BillPayInput) {
  const fetched = await fetchBills(db, input);
  if (!fetched.ok) return { ok: false as const, message: fetched.message };
  const bill = selectBillForPayment(fetched.bills, input.billNumber, input.amount);
  if (!bill) return { ok: false as const, message: "تغيّرت الفاتورة أو مبلغها؛ أعد جلبها واختر فاتورة واحدة قبل الدفع" };

  const metadata = await provider(db, "/api/operations/facture-data/", "POST", {
    facture_number: bill.billNumber,
    bill_number: bill.billNumber,
    ebb: bill.ebb,
    customer_number: bill.customerNumber,
  }, null, false, { baseUrl: "https://epay.sofizpay.com", auth: "rsa" });
  if (!metadata.ok) return { ok: false as const, message: metadata.message ?? "تعذر حفظ بيانات الفاتورة؛ لم يُرسل الدفع" };

  const common = { bill: bill.billNumber };
  const fields = input.service === "sonelgaz"
    ? { ...common, ebb: bill.ebb, customerId: bill.customerNumber, customernumber: bill.customerNumber }
    : input.service === "idoom"
      ? { ...common, montant: bill.amount, phone: input.reference, bill_number: bill.billNumber, memo: `00:${input.reference}` }
      : input.service === "ade"
        ? { ...common, c_paiement: input.reference, customerId: input.reference }
        : { ...common, phone: input.reference, memo: `00:${input.reference}` };
  const operator = input.service === "idoom" ? "AT" : input.service;
  const offer = input.service === "idoom" ? "AT" : input.service === "seaal" ? "SEAAL" : input.service;
  return submitOrder(db, {
    internalId: input.internalId,
    phone: input.reference,
    operator,
    amount: bill.amount,
    offer,
    serviceType: "bill",
    extraFields: fields,
  });
}

function resultRows(body: Record<string, unknown>, key: string): Json[] {
  const value = body[key] ?? body["data"];
  return Array.isArray(value) ? value as Json[] : [];
}

export async function listMerchant(db: DB) {
  const config = await settings(db);
  if (!serviceEnabled(config, "merchant")) return { ok: false as const, message: "إدارة التاجر معطلة من SofizPay Integration", invoices: [], items: [] };
  const [invoices, items] = await Promise.all([
    provider(db, "/merchant/invoices/", "GET"),
    provider(db, "/merchant/items/", "GET"),
  ]);
  if (!invoices.ok || !items.ok) return { ok: false as const, message: invoices.message ?? items.message ?? "تعذر جلب بيانات التاجر", invoices: [], items: [] };
  return { ok: true as const, message: null, invoices: resultRows(invoices.body, "invoices"), items: resultRows(items.body, "items") };
}

export async function createMerchantInvoice(db: DB, input: { amount: number; items: { description: string; quantity: number; unitPrice: number }[] }) {
  const config = await settings(db);
  if (!serviceEnabled(config, "merchant")) return { ok: false as const, message: "إدارة التاجر معطلة من SofizPay Integration" };
  const total = input.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  if (input.items.length > 0 && Math.abs(total - input.amount) >= 0.001) return { ok: false as const, message: "إجمالي الفاتورة يجب أن يساوي مجموع عناصرها" };
  const response = await provider(db, "/merchant/invoices/create/", "POST", {
    amount: input.amount,
    items: input.items.map((item) => ({ description: item.description, quantity: item.quantity, unit_price: item.unitPrice })),
  });
  return response.ok ? { ok: true as const, message: "أُنشئت الفاتورة", invoice: response.body["invoice"] as Json } : { ok: false as const, message: response.message ?? "تعذر إنشاء الفاتورة" };
}

export async function updateMerchantInvoice(db: DB, input: { invoiceId: string; amount: number; status: "PENDING" | "PAID" | "CANCELLED" }) {
  const config = await settings(db);
  if (!serviceEnabled(config, "merchant")) return { ok: false as const, message: "إدارة التاجر معطلة من SofizPay Integration" };
  const response = await provider(db, "/merchant/invoices/update/", "POST", { invoice_id: input.invoiceId, amount: input.amount, status: input.status });
  return response.ok ? { ok: true as const, message: "حُدّثت الفاتورة", invoice: response.body["invoice"] as Json } : { ok: false as const, message: response.message ?? "تعذر تحديث الفاتورة" };
}

export async function createMerchantItems(db: DB, input: { invoiceId?: string | undefined; items: { name: string; description: string; unitPrice: number; category: string; sku: string }[] }) {
  const config = await settings(db);
  if (!serviceEnabled(config, "merchant")) return { ok: false as const, message: "إدارة التاجر معطلة من SofizPay Integration" };
  const response = await provider(db, "/merchant/items/", "POST", {
    ...(input.invoiceId ? { invoice_id: input.invoiceId } : {}),
    items: input.items.map((item) => ({ name: item.name, description: item.description, unit_price: item.unitPrice, category: item.category, sku: item.sku })),
  });
  return response.ok ? { ok: true as const, message: "أُنشئت العناصر", items: resultRows(response.body, "items") } : { ok: false as const, message: response.message ?? "تعذر إنشاء العناصر" };
}

export async function updateMerchantItem(db: DB, input: { itemId: string; name: string; description: string; unitPrice: number; category: string; active: boolean }) {
  const config = await settings(db);
  if (!serviceEnabled(config, "merchant")) return { ok: false as const, message: "إدارة التاجر معطلة من SofizPay Integration" };
  const response = await provider(db, "/merchant/items/", "PATCH", {
    item_id: input.itemId,
    name: input.name,
    description: input.description,
    unit_price: input.unitPrice,
    category: input.category,
    active: input.active,
  });
  return response.ok ? { ok: true as const, message: "حُدّث العنصر", item: response.body["item"] as Json } : { ok: false as const, message: response.message ?? "تعذر تحديث العنصر" };
}
