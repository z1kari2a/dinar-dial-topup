import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { PackagePlus, Pencil, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Mono, PageHeader } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiAction } from "@/lib/sofizpay.functions";
import { errorText, useApiAction, type ActionResult } from "@/lib/admin-client";

export const Route = createFileRoute("/_authenticated/merchant")({
  head: () => ({
    meta: [
      { title: "إدارة التاجر — SofizPay Flexy" },
      { name: "description", content: "إدارة عناصر وفواتير التاجر مباشرة من حساب SofizPay." },
      { property: "og:title", content: "إدارة التاجر — SofizPay Flexy" },
      { property: "og:description", content: "إدارة عناصر وفواتير التاجر مباشرة من حساب SofizPay." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MerchantPage,
});

type Invoice = { id: string; amount: number; status: string; createdAt: string };
type Item = { id: string; name: string; description: string; unitPrice: number; category: string; sku: string; active: boolean };
function record(value: unknown) { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function invoice(value: unknown): Invoice | null {
  const row = record(value); if (typeof row["id"] !== "string") return null;
  return { id: row["id"], amount: Number(row["amount"] ?? 0), status: String(row["status"] ?? "PENDING"), createdAt: String(row["created_at"] ?? "") };
}
function item(value: unknown): Item | null {
  const row = record(value); if (typeof row["id"] !== "string" || typeof row["name"] !== "string") return null;
  return { id: row["id"], name: row["name"], description: String(row["description"] ?? ""), unitPrice: Number(row["unit_price"] ?? 0), category: String(row["category"] ?? ""), sku: String(row["sku"] ?? ""), active: row["active"] !== false };
}

function MerchantPage() {
  const fn = useServerFn(apiAction);
  const run = useApiAction();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(""); const [sku, setSku] = useState(""); const [price, setPrice] = useState(""); const [category, setCategory] = useState(""); const [description, setDescription] = useState("");
  const [invoiceDescription, setInvoiceDescription] = useState(""); const [quantity, setQuantity] = useState("1"); const [invoicePrice, setInvoicePrice] = useState("");
  const [editItem, setEditItem] = useState<Item | null>(null);
  const [editInvoice, setEditInvoice] = useState<Invoice | null>(null);
  const [editStatus, setEditStatus] = useState<"PENDING" | "PAID" | "CANCELLED">("PENDING");
  const [editAmount, setEditAmount] = useState("");

  const merchant = useQuery({
    queryKey: ["merchant"],
    queryFn: async () => {
      const result = await fn({ data: { action: "merchantList" } }) as ActionResult;
      if (!result.ok) throw new Error(result.message ?? "تعذر جلب بيانات التاجر");
      return result;
    },
  });
  const invoices = (merchant.data?.invoices ?? []).map(invoice).filter((row): row is Invoice => row !== null);
  const items = (merchant.data?.items ?? []).map(item).filter((row): row is Item => row !== null);

  async function perform(action: Parameters<typeof run>[0], reset?: () => void) {
    setBusy(true);
    try {
      const result = await run(action);
      if (!result.ok) { toast.error(result.message ?? "تعذر تنفيذ الطلب"); return; }
      toast.success(result.message ?? "تم الحفظ");
      reset?.();
    } catch (cause) { toast.error(errorText(cause)); } finally { setBusy(false); }
  }

  function addItem(event: FormEvent) {
    event.preventDefault();
    void perform({ action: "itemsCreate", input: { items: [{ name: name.trim(), description: description.trim(), unitPrice: Number(price), category: category.trim(), sku: sku.trim() }] } }, () => { setName(""); setSku(""); setPrice(""); setCategory(""); setDescription(""); });
  }
  function addInvoice(event: FormEvent) {
    event.preventDefault();
    const unitPrice = Number(invoicePrice); const count = Number(quantity);
    void perform({ action: "invoiceCreate", input: { amount: unitPrice * count, items: [{ description: invoiceDescription.trim(), quantity: count, unitPrice }] } }, () => { setInvoiceDescription(""); setQuantity("1"); setInvoicePrice(""); });
  }

  return (
    <>
      <PageHeader title="إدارة التاجر" description="العناصر والفواتير تُقرأ وتُحفظ مباشرة في حساب SofizPay، وليست بيانات محلية تجريبية.">
        <Button variant="outline" onClick={() => merchant.refetch()} disabled={merchant.isFetching}><RefreshCw className="size-4" />تحديث</Button>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="frame p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-bold"><PackagePlus className="size-5 text-primary" />عنصر جديد</h2>
          <form onSubmit={addItem} className="mt-4 space-y-3">
            <div><Label htmlFor="merchant-name">اسم العنصر</Label><Input id="merchant-name" required minLength={2} className="mt-1.5" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3"><div><Label htmlFor="merchant-sku">SKU</Label><Input id="merchant-sku" dir="ltr" required className="mt-1.5" value={sku} onChange={(e) => setSku(e.target.value)} /></div><div><Label htmlFor="merchant-price">السعر (دج)</Label><Input id="merchant-price" dir="ltr" inputMode="decimal" required className="mt-1.5" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} /></div></div>
            <div><Label htmlFor="merchant-category">التصنيف</Label><Input id="merchant-category" className="mt-1.5" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
            <div><Label htmlFor="merchant-description">الوصف</Label><Input id="merchant-description" className="mt-1.5" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <Button type="submit" disabled={busy || !name.trim() || !sku.trim() || !(Number(price) > 0)}><Plus className="size-4" />إنشاء العنصر</Button>
          </form>
        </section>

        <section className="frame p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-bold"><Plus className="size-5 text-primary" />فاتورة جديدة</h2>
          <form onSubmit={addInvoice} className="mt-4 space-y-3">
            <div><Label htmlFor="invoice-description">وصف العنصر</Label><Input id="invoice-description" required minLength={2} className="mt-1.5" value={invoiceDescription} onChange={(e) => setInvoiceDescription(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3"><div><Label htmlFor="invoice-quantity">الكمية</Label><Input id="invoice-quantity" dir="ltr" inputMode="numeric" required className="mt-1.5" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^\d]/g, ""))} /></div><div><Label htmlFor="invoice-price">سعر الوحدة (دج)</Label><Input id="invoice-price" dir="ltr" inputMode="decimal" required className="mt-1.5" value={invoicePrice} onChange={(e) => setInvoicePrice(e.target.value.replace(/[^\d.]/g, ""))} /></div></div>
            <p className="rounded-2xl bg-muted p-3 text-sm">الإجمالي: <b className="tabular-nums">{Number(invoicePrice || 0) * Number(quantity || 0)} دج</b></p>
            <Button type="submit" disabled={busy || !invoiceDescription.trim() || !(Number(invoicePrice) > 0) || !(Number(quantity) > 0)}><Plus className="size-4" />إنشاء الفاتورة</Button>
          </form>
        </section>
      </div>

      <section className="frame mt-4 p-4 sm:p-6">
        <h2 className="font-bold">فواتير التاجر</h2>
        {merchant.isPending ? <Skeleton className="mt-4 h-28 w-full" /> : merchant.isError ? <p role="alert" className="mt-4 text-sm text-destructive">{errorText(merchant.error)}</p> : invoices.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">لا توجد فواتير في حساب التاجر.</p> : (
          <ul className="mt-3 divide-y">{invoices.map((row) => <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-3 text-sm"><div className="min-w-0"><Mono>{row.id}</Mono><p className="mt-1 text-xs text-muted-foreground">{row.createdAt ? new Date(row.createdAt).toLocaleDateString("ar-DZ") : "—"}</p></div><div className="text-end"><p className="font-bold tabular-nums">{row.amount} دج</p><p className="text-xs text-muted-foreground">{row.status}</p></div><Button size="icon" variant="ghost" aria-label={`تعديل الفاتورة ${row.id}`} onClick={() => { setEditInvoice(row); setEditAmount(String(row.amount)); setEditStatus((["PENDING", "PAID", "CANCELLED"] as const).includes(row.status as "PENDING" | "PAID" | "CANCELLED") ? row.status as "PENDING" | "PAID" | "CANCELLED" : "PENDING"); }}><Pencil className="size-4" /></Button></li>)}</ul>
        )}
      </section>

      <section className="frame mt-4 p-4 sm:p-6">
        <h2 className="font-bold">عناصر التاجر</h2>
        {merchant.isPending ? <Skeleton className="mt-4 h-28 w-full" /> : items.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">لا توجد عناصر في حساب التاجر.</p> : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">{items.map((row) => <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border p-3"><div className="min-w-0"><p className="truncate font-semibold">{row.name}</p><p dir="ltr" className="truncate text-end text-xs text-muted-foreground">{row.sku} · {row.category}</p><p className="mt-1 text-sm font-bold tabular-nums">{row.unitPrice} دج <span className="text-xs font-normal text-muted-foreground">· {row.active ? "متاح" : "مخفي"}</span></p></div><Button size="icon" variant="ghost" aria-label={`تعديل ${row.name}`} onClick={() => setEditItem(row)}><Pencil className="size-4" /></Button></li>)}</ul>
        )}
      </section>

      <Dialog open={!!editItem} onOpenChange={(open) => { if (!open && !busy) setEditItem(null); }}>
        <DialogContent dir="rtl"><DialogHeader><DialogTitle>تعديل العنصر</DialogTitle></DialogHeader>{editItem && <div className="space-y-3"><div><Label htmlFor="edit-item-name">الاسم</Label><Input id="edit-item-name" className="mt-1.5" value={editItem.name} onChange={(e) => setEditItem({ ...editItem, name: e.target.value })} /></div><div><Label htmlFor="edit-item-price">السعر</Label><Input id="edit-item-price" dir="ltr" className="mt-1.5" value={editItem.unitPrice} onChange={(e) => setEditItem({ ...editItem, unitPrice: Number(e.target.value.replace(/[^\d.]/g, "")) })} /></div><div><Label htmlFor="edit-item-category">التصنيف</Label><Input id="edit-item-category" className="mt-1.5" value={editItem.category} onChange={(e) => setEditItem({ ...editItem, category: e.target.value })} /></div><div><Label htmlFor="edit-item-description">الوصف</Label><Input id="edit-item-description" className="mt-1.5" value={editItem.description} onChange={(e) => setEditItem({ ...editItem, description: e.target.value })} /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editItem.active} onChange={(e) => setEditItem({ ...editItem, active: e.target.checked })} />العنصر متاح</label><DialogFooter><Button variant="outline" onClick={() => setEditItem(null)}>إلغاء</Button><Button disabled={busy} onClick={() => void perform({ action: "itemUpdate", input: { itemId: editItem.id, name: editItem.name.trim(), description: editItem.description.trim(), unitPrice: editItem.unitPrice, category: editItem.category.trim(), active: editItem.active } }, () => setEditItem(null))}>حفظ</Button></DialogFooter></div>}</DialogContent>
      </Dialog>

      <Dialog open={!!editInvoice} onOpenChange={(open) => { if (!open && !busy) setEditInvoice(null); }}>
        <DialogContent dir="rtl"><DialogHeader><DialogTitle>تعديل الفاتورة</DialogTitle></DialogHeader>{editInvoice && <div className="space-y-3"><div><Label htmlFor="edit-invoice-amount">الإجمالي</Label><Input id="edit-invoice-amount" dir="ltr" className="mt-1.5" value={editAmount} onChange={(e) => setEditAmount(e.target.value.replace(/[^\d.]/g, ""))} /></div><div><Label htmlFor="edit-invoice-status">الحالة</Label><select id="edit-invoice-status" className="mt-1.5 h-10 w-full rounded-xl border bg-background px-3 text-sm" value={editStatus} onChange={(e) => setEditStatus(e.target.value as typeof editStatus)}><option value="PENDING">PENDING</option><option value="PAID">PAID</option><option value="CANCELLED">CANCELLED</option></select></div><DialogFooter><Button variant="outline" onClick={() => setEditInvoice(null)}>إلغاء</Button><Button disabled={busy || !(Number(editAmount) > 0)} onClick={() => void perform({ action: "invoiceUpdate", input: { invoiceId: editInvoice.id, amount: Number(editAmount), status: editStatus } }, () => setEditInvoice(null))}>حفظ</Button></DialogFooter></div>}</DialogContent>
      </Dialog>
    </>
  );
}
