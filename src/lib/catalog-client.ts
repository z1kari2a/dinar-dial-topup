import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_BRAND, type Category, type CategoryKind } from "./sofizpay";

/** The site's name and tagline as the admin saved them; the built-in name shows until they load. */
export function useBrand() {
  const query = useQuery({
    queryKey: ["brand"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("brand_settings").select("name, tagline").limit(1).maybeSingle();
      if (error) throw new Error("تعذر تحميل اسم العلامة");
      return data ?? DEFAULT_BRAND;
    },
  });
  return query.data ?? DEFAULT_BRAND;
}

/** Every service category, hidden ones included, in the admin's order. */
export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await supabase.from("service_categories").select("*").order("sort").limit(100);
      if (error) throw new Error("تعذر تحميل الفئات");
      return data.map((c) => ({ ...c, kind: c.kind as CategoryKind, default_percentage: Number(c.default_percentage) }));
    },
  });
}
