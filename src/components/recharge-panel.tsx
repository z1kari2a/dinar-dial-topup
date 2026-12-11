import { useState } from "react";
import { PhoneIncoming, Wifi } from "lucide-react";
import { InternetCard } from "@/components/internet-card";
import { RechargeCard } from "@/components/recharge-card";
import { cn } from "@/lib/utils";

const kinds = [
  { value: "phone", label: "فليكسي", icon: PhoneIncoming },
  { value: "internet", label: "إنترنت Idoom", icon: Wifi },
] as const;

/** Switches between the two things that can be topped up; each keeps its own form. */
export function RechargePanel() {
  const [kind, setKind] = useState<(typeof kinds)[number]["value"]>("phone");
  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="نوع الشحن" className="frame grid grid-cols-2 gap-1 p-1.5">
        {kinds.map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" role="tab" aria-selected={kind === value} onClick={() => setKind(value)} className={cn("flex items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-semibold transition-colors", kind === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
            <Icon className="size-4.5" />
            {label}
          </button>
        ))}
      </div>
      {kind === "phone" ? <RechargeCard /> : <InternetCard />}
    </div>
  );
}
