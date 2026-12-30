import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useAuth } from "./auth";
import { useToast } from "./toast";

interface WishlistApi {
  ids: Set<number>;
  has: (productId: number) => boolean;
  /** Saves or removes a product. Guests are sent to sign in and brought back afterwards. */
  toggle: (productId: number) => Promise<void>;
}

const WishlistContext = createContext<WishlistApi | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [ids, setIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!user) {
      setIds(new Set());
      return;
    }
    let active = true;
    api
      .get<number[]>("/account/wishlist/ids")
      .then((result) => active && setIds(new Set(result.data)))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user?.id]);

  const toggle = useCallback(
    async (productId: number) => {
      if (!user) {
        navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, {
          state: { notice: "Sign in to save pieces to your wishlist." },
        });
        return;
      }
      const saved = ids.has(productId);
      // Optimistic: flip immediately, roll back if the server disagrees.
      setIds((current) => {
        const next = new Set(current);
        if (saved) next.delete(productId);
        else next.add(productId);
        return next;
      });
      try {
        if (saved) await api.delete(`/account/wishlist/${productId}`);
        else await api.put(`/account/wishlist/${productId}`);
        success(saved ? "Removed from your wishlist." : "Saved to your wishlist.");
      } catch (err) {
        setIds((current) => {
          const next = new Set(current);
          if (saved) next.add(productId);
          else next.delete(productId);
          return next;
        });
        error(err instanceof ApiError ? err.message : "Could not update your wishlist.");
      }
    },
    [user, ids, navigate, location.pathname, location.search, success, error],
  );

  const value = useMemo(() => ({ ids, has: (id: number) => ids.has(id), toggle }), [ids, toggle]);
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist(): WishlistApi {
  const value = useContext(WishlistContext);
  if (!value) throw new Error("useWishlist must be used inside WishlistProvider");
  return value;
}
