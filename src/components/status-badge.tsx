import { BrandLogo, type BrandLogoName } from "@/components/brand-logos";
import { cn } from "@/lib/utils";
import { statusLabel } from "@/lib/sofizpay";

const tones: Record<string, string> = {
  Completed: "bg-success/12 text-success",
  Failed: "bg-destructive/12 text-destructive",
  Pending: "bg-warning/15 text-warning",
  Processing: "bg-info/12 text-info",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tones[status] ?? "bg-muted text-muted-foreground",
        className,
      )}
    >
      {statusLabel(status)}
    </span>
  );
}

const localLabels: Record<string, string> = {
  created: "أُنشئت",
  submitting: "قيد الإرسال",
  submitted: "أُرسلت",
  verified: "مؤكدة من الخدمة",
  unconfirmed: "غير مؤكدة",
  rejected: "رفضتها SofizPay",
  imported: "مستوردة من السجل",
  manual_settled: "تمت تسويتها يدوياً بواسطة المدير",
};

export function localStatusLabel(value: string) {
  return localLabels[value] ?? value;
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Mono({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span dir="ltr" className={cn("font-mono text-[0.85em] break-all", className)}>
      {children}
    </span>
  );
}

const operatorTones: Record<string, { tone: string; letter: string }> = {
  mobilis: { tone: "bg-op-mobilis", letter: "M" },
  djezzy: { tone: "bg-op-djezzy", letter: "D" },
  ooredoo: { tone: "bg-op-ooredoo", letter: "O" },
  idoom: { tone: "bg-op-idoom", letter: "I" },
};

const operatorLogos: Record<string, BrandLogoName> = {
  mobilis: "mobilis",
  djezzy: "djezzy",
  ooredoo: "ooredoo",
  idoom: "idoom",
};

/** Official operator mark, with the old coloured fallback for any unknown product. */
export function OperatorMark({ operator, className }: { operator: string; className?: string }) {
  const logo = operatorLogos[operator];
  if (logo) return <BrandLogo name={logo} decorative className={cn("size-11 rounded-full", className)} />;
  const mark = operatorTones[operator];
  return (
    <span aria-hidden className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-primary-foreground", mark?.tone ?? "bg-muted-foreground", className)}>
      {mark?.letter ?? "?"}
    </span>
  );
}
