import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import type { Cart } from "../lib/types";
import { useAuth } from "./auth";
import { useToast } from "./toast";

const EMPTY: Cart = {
  items: [],
  item_count: 0,
  subtotal: 0,
  discount_total: 0,
  shipping_total: null,
  total: 0,
  coupon: null,
  coupon_error: null,
  has_issues: false,
  free_shipping_threshold: 0,
  free_shipping_remaining: 0,
  currency: "NGN",
};

interface CartApi {
  cart: Cart;
  loading: boolean;
  /** True while a change is being saved (used to dim totals). */
  busy: boolean;
  drawerOpen: boolean;
  /** Changes whenever something is added, so the bag icon can animate. */
  bump: number;
  openDrawer: () => void;
  closeDrawer: () => void;
  refresh: () => Promise<void>;
  add: (variantId: number, quantity?: number, options?: { silent?: boolean }) => Promise<boolean>;
  setQuantity: (itemId: number, quantity: number) => Promise<void>;
  remove: (itemId: number) => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: () => Promise<void>;
  setCart: (cart: Cart) => void;
}

const CartContext = createContext<CartApi | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const { error: toastError } = useToast();
  const [cart, setCart] = useState<Cart>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const pending = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const result = await api.get<Cart>("/cart");
      setCart(result.data);
    } catch {
      setCart(EMPTY);
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload when the session changes: signing in merges the guest bag into the account's bag.
  useEffect(() => {
    if (ready) void refresh();
  }, [ready, user?.id, refresh]);

  const mutate = useCallback(
    async (run: () => Promise<{ data: Cart }>, rethrow = false): Promise<boolean> => {
      pending.current += 1;
      setBusy(true);
      try {
        const result = await run();
        setCart(result.data);
        return true;
      } catch (err) {
        if (rethrow) throw err;
        toastError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
        if (err instanceof ApiError && err.status === 409) void refresh();
        return false;
      } finally {
        pending.current -= 1;
        if (pending.current === 0) setBusy(false);
      }
    },
    [refresh, toastError],
  );

  const add = useCallback(
    async (variantId: number, quantity = 1, options?: { silent?: boolean }) => {
      const done = await mutate(() => api.post<Cart>("/cart/items", { variant_id: variantId, quantity }));
      if (done) {
        setBump((value) => value + 1);
        if (!options?.silent) setDrawerOpen(true);
      }
      return done;
    },
    [mutate],
  );

  const setQuantity = useCallback(
    async (itemId: number, quantity: number) => {
      await mutate(() => api.patch<Cart>(`/cart/items/${itemId}`, { quantity }));
    },
    [mutate],
  );

  const remove = useCallback(
    async (itemId: number) => {
      await mutate(() => api.delete<Cart>(`/cart/items/${itemId}`));
    },
    [mutate],
  );

  const applyCoupon = useCallback(
    async (code: string) => {
      await mutate(() => api.post<Cart>("/cart/coupon", { code }), true);
    },
    [mutate],
  );

  const removeCoupon = useCallback(async () => {
    await mutate(() => api.delete<Cart>("/cart/coupon"));
  }, [mutate]);

  const value = useMemo<CartApi>(
    () => ({
      cart,
      loading,
      busy,
      drawerOpen,
      bump,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      refresh,
      add,
      setQuantity,
      remove,
      applyCoupon,
      removeCoupon,
      setCart,
    }),
    [cart, loading, busy, drawerOpen, bump, refresh, add, setQuantity, remove, applyCoupon, removeCoupon],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartApi {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside CartProvider");
  return value;
}
