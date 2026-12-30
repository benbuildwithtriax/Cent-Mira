import { createContext, useContext, type ReactNode } from "react";
import { useApi } from "../lib/hooks";
import type { SiteData } from "../lib/types";

const FALLBACK: SiteData = {
  store: {
    name: "Cent Mira",
    support_email: "",
    support_phone: "",
    instagram: "",
    free_shipping_threshold: 0,
    pay_on_delivery_enabled: false,
    pay_on_delivery_states: [],
  },
  announcement: { enabled: false, messages: [] },
  categories: [],
  collections: [],
  states: [],
  payment_provider: "paystack",
  currency: "NGN",
};

const SiteContext = createContext<{ site: SiteData; ready: boolean; reload: () => void }>({
  site: FALLBACK,
  ready: false,
  reload: () => undefined,
});

/** Store name, navigation taxonomy and announcement — loaded once for the whole shell. */
export function SiteProvider({ children }: { children: ReactNode }) {
  const { data, loading, reload } = useApi<SiteData>("/site");
  return (
    <SiteContext.Provider value={{ site: data ?? FALLBACK, ready: !loading, reload }}>{children}</SiteContext.Provider>
  );
}

export function useSite() {
  return useContext(SiteContext);
}
