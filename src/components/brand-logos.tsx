import algerieTelecom from "@/assets/logos/algerie-telecom.svg.asset.json";
import appStore from "@/assets/logos/app-store.svg.asset.json";
import canva from "@/assets/logos/canva.jpg.asset.json";
import djezzy from "@/assets/logos/djezzy.svg.asset.json";
import googlePlay from "@/assets/logos/google-play.svg.asset.json";
import idoom4g from "@/assets/logos/idoom-4g.png.asset.json";
import idoom from "@/assets/logos/idoom.png.asset.json";
import mobilis from "@/assets/logos/mobilis.svg.asset.json";
import netflix from "@/assets/logos/netflix.svg.asset.json";
import ooredoo from "@/assets/logos/ooredoo.svg.asset.json";
import openai from "@/assets/logos/openai.svg.asset.json";
import playstation from "@/assets/logos/playstation.svg.asset.json";
import spotify from "@/assets/logos/spotify.svg.asset.json";
import xbox from "@/assets/logos/xbox.svg.asset.json";
import youtube from "@/assets/logos/youtube.svg.asset.json";
import { cn } from "@/lib/utils";

export const brandLogos = {
  mobilis: { label: "Mobilis", src: mobilis.url },
  djezzy: { label: "Djezzy", src: djezzy.url },
  ooredoo: { label: "Ooredoo", src: ooredoo.url },
  "algerie-telecom": { label: "اتصالات الجزائر", src: algerieTelecom.url },
  idoom: { label: "Idoom ADSL", src: idoom.url },
  "idoom-4g": { label: "Idoom 4G", src: idoom4g.url },
  netflix: { label: "Netflix", src: netflix.url },
  spotify: { label: "Spotify", src: spotify.url },
  youtube: { label: "YouTube", src: youtube.url },
  openai: { label: "OpenAI", src: openai.url },
  canva: { label: "Canva", src: canva.url },
  "google-play": { label: "Google Play", src: googlePlay.url },
  "app-store": { label: "App Store", src: appStore.url },
  xbox: { label: "Xbox", src: xbox.url },
  playstation: { label: "PlayStation", src: playstation.url },
} as const;

export type BrandLogoName = keyof typeof brandLogos;

/** A brand image on a neutral tile, preserving its original colours in both themes. */
export function BrandLogo({ name, className, imageClassName, decorative = false, eager = false }: {
  name: BrandLogoName;
  className?: string;
  imageClassName?: string;
  decorative?: boolean;
  eager?: boolean;
}) {
  const logo = brandLogos[name];
  return (
    <span dir="ltr" className={cn("inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-logo-tile p-1", className)}>
      <img
        src={logo.src}
        alt={decorative ? "" : logo.label}
        aria-hidden={decorative || undefined}
        loading={eager ? "eager" : "lazy"}
        className={cn("size-full object-contain", imageClassName)}
      />
    </span>
  );
}

export function categoryLogo(slug: string): BrandLogoName | null {
  if (slug === "mobilis" || slug === "djezzy" || slug === "ooredoo" || slug === "idoom") return slug;
  return null;
}

/** Matches a catalogue title to a supplied brand without guessing at unnamed products. */
export function offerLogo(title: string): BrandLogoName | null {
  const name = title.toLowerCase();
  if (name.includes("netflix")) return "netflix";
  if (name.includes("spotify")) return "spotify";
  if (name.includes("youtube")) return "youtube";
  if (name.includes("chatgpt") || name.includes("openai")) return "openai";
  if (name.includes("canva")) return "canva";
  if (name.includes("google play") || name.includes("googleplay")) return "google-play";
  if (name.includes("app store") || name.includes("appstore") || name.includes("itunes")) return "app-store";
  if (name.includes("xbox")) return "xbox";
  if (name.includes("playstation") || name.includes("psn")) return "playstation";
  return null;
}

export function TelecomLogoStrip({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center justify-center gap-3", className)} aria-label="خدمات الاتصالات المتاحة">
      {(["mobilis", "djezzy", "ooredoo", "idoom"] as const).map((name) => (
        <BrandLogo key={name} name={name} className="size-12 rounded-xl" />
      ))}
    </div>
  );
}

