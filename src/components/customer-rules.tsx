import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { errorText } from "@/lib/admin-client";
import { useCategories } from "@/lib/catalog-client";
import { manageCustomers } from "@/lib/customers.functions";

/** Rates that depend on the amount: one customer, one product, one amount range each. */
export function CustomerRules({ customer, onClose }: { customer: { id: string; name: string; email: string }; onClose: () => void }) {
  const manage = useServerFn(manageCustomers);
  const queryClient = useQueryClient();
  const categories = useCategories();
  const [product, setProduct] = useState("mobilis");
  const [min, setMin] = useState("0");
  const [max, setMax] = useState("");
  const [percentage, setPercentage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = useQuery({
    queryKey: ["customers", "rules", customer.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("commission_rules").select("*").eq("customer_id", customer.id).order("product").order("min_amount").limit(200);
      if (error) throw new Error("تعذر تحميل النسب");
      return data;
    },
  });
  const nameOf = (slug: string) => categories.data?.find((c) => c.slug === slug)?.name ?? slug;

  async function run(data: NonNullable<Parameters<typeof manage>[0]>["data"]) {
    setBusy(true);
    setError(null);
    try {
      const result = await manage({ data });
      if (!result.ok) setError(result.message);
      await queryClient.invalidateQueries({ queryKey: ["customers", "rules", customer.id] });
      return result.ok;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const from = Number(min || 0);
    const to = max ? Number(max) : null;
    const rate = Number(percentage);
    if (percentage === "" || !Number.isFinite(rate) || rate < 0 || rate > 100) return setError("النسبة يجب أن تكون بين 0 و100.");
    if (!Number.isFinite(from) || (to !== null && !(to > from))) return setError("الحد الأعلى يجب أن يكون أكبر من الأدنى.");
    if (await run({ action: "rule", rule: { customerId: customer.id, product, min: from, max: to, percentage: rate } })) setPercentage("");
  }

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>نسب حسب المبلغ</DialogTitle>
          <DialogDescription>{customer.name || customer.email} — النسبة هنا تتقدّم على نسبته العامة عندما يقع مبلغ الشحن داخل المجال.</DialogDescription>
        </DialogHeader>
        <form onSubmit={add} noValidate className="space-y-3">
          <div>
            <Label htmlFor="rule-product">المنتج</Label>
            <select id="rule-product" className="mt-1.5 h-10 w-full rounded-xl border bg-background px-3 text-sm" value={product} onChange={(e) => setProduct(e.target.value)}>
              {categories.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}{c.active ? "" : " (مخفية)"}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label htmlFor="rule-min">من (دج)</Label>
              <Input id="rule-min" dir="ltr" inputMode="decimal" className="mt-1.5" value={min} onChange={(e) => setMin(e.target.value.replace(/[^\d.]/g, ""))} />
            </div>
            <div>
              <Label htmlFor="rule-max">أقل من (دج)</Label>
              <Input id="rule-max" dir="ltr" inputMode="decimal" placeholder="بلا حد" className="mt-1.5" value={max} onChange={(e) => setMax(e.target.value.replace(/[^\d.]/g, ""))} />
            </div>
            <div>
              <Label htmlFor="rule-rate">النسبة %</Label>
              <Input id="rule-rate" dir="ltr" inputMode="decimal" className="mt-1.5" value={percentage} onChange={(e) => setPercentage(e.target.value.replace(/[^\d.]/g, ""))} />
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy}><Plus className="size-4" />إضافة النسبة</Button>
        </form>
        {rules.isError && <p role="alert" className="text-sm text-destructive">{errorText(rules.error)}</p>}
        {rules.data?.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">لا توجد نسب حسب المبلغ لهذا العميل.</p>}
        <ul className="divide-y">
          {rules.data?.map((r) => (
            <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{nameOf(r.product)}</p>
                <p className="text-xs text-muted-foreground">من {Number(r.min_amount)} دج — {r.max_amount === null ? "بلا حد" : `أقل من ${Number(r.max_amount)} دج`}</p>
              </div>
              <span className="font-bold tabular-nums text-primary">{Number(r.percentage)}%</span>
              <Button type="button" size="icon" variant="ghost" aria-label="حذف النسبة" disabled={busy} onClick={() => run({ action: "deleteRule", id: r.id })}><Trash2 className="size-4 text-destructive" /></Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
