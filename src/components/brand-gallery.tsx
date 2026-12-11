import { BrandLogo, type BrandLogoName } from "@/components/brand-logos";
import { cn } from "@/lib/utils";

type GalleryItem = { name: BrandLogoName; label: string; note: string };
type GalleryGroup = { title: string; description: string; items: GalleryItem[] };

const groups: GalleryGroup[] = [
  {
    title: "الاتصالات الجزائرية",
    description: "العلامات المرتبطة بخدمات شحن الهاتف والإنترنت في الموقع.",
    items: [
      { name: "mobilis", label: "Mobilis", note: "شحن متاح" },
      { name: "djezzy", label: "Djezzy", note: "شحن متاح" },
      { name: "ooredoo", label: "Ooredoo", note: "شحن متاح" },
      { name: "algerie-telecom", label: "اتصالات الجزائر", note: "خدمات Idoom" },
      { name: "idoom", label: "Idoom ADSL", note: "شحن متاح" },
      { name: "idoom-4g", label: "Idoom 4G", note: "شحن متاح" },
    ],
  },
  {
    title: "الخدمات الرقمية والألعاب",
    description: "دليل بصري للعلامات؛ الشراء يعتمد على ظهور المنتج ورموزه في الكتالوج الحي.",
    items: [
      { name: "netflix", label: "Netflix", note: "حسب الكتالوج" },
      { name: "spotify", label: "Spotify", note: "حسب الكتالوج" },
      { name: "youtube", label: "YouTube", note: "حسب الكتالوج" },
      { name: "openai", label: "OpenAI", note: "حسب الكتالوج" },
      { name: "canva", label: "Canva", note: "حسب الكتالوج" },
      { name: "google-play", label: "Google Play", note: "حسب الكتالوج" },
      { name: "app-store", label: "App Store", note: "حسب الكتالوج" },
      { name: "xbox", label: "Xbox", note: "حسب الكتالوج" },
      { name: "playstation", label: "PlayStation", note: "حسب الكتالوج" },
    ],
  },
];

/** Uses the complete supplied library while making availability unambiguous. */
export function BrandGallery() {
  return (
    <section className="frame mt-4 p-4 sm:p-6" aria-labelledby="brand-gallery-title">
      <h2 id="brand-gallery-title" className="text-lg font-bold">دليل العلامات</h2>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">مكتبة الشعارات المستخدمة في الواجهة، مع توضيح ما هو متاح فعلاً وما هو للعرض فقط.</p>
      <div className="mt-5 space-y-6">
        {groups.map((group) => (
          <section key={group.title} aria-labelledby={`brands-${group.title}`}>
            <h3 id={`brands-${group.title}`} className="font-semibold">{group.title}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{group.description}</p>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {group.items.map((item) => (
                <li key={item.name} className="rounded-2xl border bg-card p-2.5 text-center">
                  <BrandLogo name={item.name} decorative className="h-14 w-full rounded-xl border-0" />
                  <p dir="auto" className="mt-2 truncate text-xs font-semibold">{item.label}</p>
                  <p className={cn("mt-1 text-[0.65rem]", item.note === "شحن متاح" ? "text-success" : "text-muted-foreground")}>{item.note}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
