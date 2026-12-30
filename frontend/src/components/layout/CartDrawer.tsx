import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useCart } from "../../context/cart";
import { money } from "../../lib/format";
import type { Cart, CartLine } from "../../lib/types";
import { Icon } from "../Icon";
import { Img } from "../Img";
import { ButtonLink, Drawer, Empty, Stepper } from "../ui";

/** "₦12,000 away from free delivery" with a bar that fills as the bag grows. */
export function FreeShippingMeter({ cart }: { cart: Cart }) {
  const threshold = cart.free_shipping_threshold;
  if (!threshold || !cart.items.length) return null;
  const remaining = cart.free_shipping_remaining;
  const progress = Math.min(100, Math.round(((threshold - remaining) / threshold) * 100));
  return (
    <div className="ship-meter">
      <p className="ship-meter__text">
        {remaining > 0 ? (
          <>
            You are <strong>{money(remaining)}</strong> away from free delivery.
          </>
        ) : (
          <>
            <Icon name="check" size="sm" /> You have unlocked <strong>free delivery</strong>.
          </>
        )}
      </p>
      <div className="ship-meter__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Progress towards free delivery">
        <span style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

export function CartLineRow({ line, compact }: { line: CartLine; compact?: boolean }) {
  const { setQuantity, remove, busy } = useCart();
  return (
    <li className={`cart-line ${compact ? "cart-line--compact" : ""}`}>
      <Link to={`/products/${line.slug}`} className="cart-line__media" tabIndex={-1} aria-hidden="true">
        <Img image={line.image} alt="" ratio="4 / 5" sizes="120px" />
      </Link>
      <div className="cart-line__info">
        <div className="spread" style={{ alignItems: "flex-start" }}>
          <div>
            <Link to={`/products/${line.slug}`} className="cart-line__name">
              {line.name}
            </Link>
            <p className="cart-line__variant">
              <span className="swatch-dot" style={{ background: line.color_hex }} aria-hidden="true" />
              {line.color} · Size {line.size}
            </p>
          </div>
          <p className="cart-line__price">{money(line.line_total)}</p>
        </div>
        {line.issue && (
          <p className="cart-line__issue" role="alert">
            {line.issue}
          </p>
        )}
        <div className="spread">
          <Stepper
            small
            value={line.quantity}
            max={Math.max(1, Math.min(20, line.available))}
            disabled={busy}
            label={`Quantity for ${line.name}`}
            onChange={(value) => void setQuantity(line.id, value)}
          />
          <button type="button" className="cart-line__remove" onClick={() => void remove(line.id)} disabled={busy}>
            <Icon name="trash" size="sm" />
            <span>Remove</span>
            <span className="sr-only"> {line.name}</span>
          </button>
        </div>
      </div>
    </li>
  );
}

export function CartDrawer() {
  const { cart, drawerOpen, closeDrawer, busy } = useCart();
  const location = useLocation();

  useEffect(() => {
    closeDrawer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <Drawer
      open={drawerOpen}
      onClose={closeDrawer}
      title={
        <>
          Your bag <span className="drawer__count">({cart.item_count})</span>
        </>
      }
      footer={
        cart.items.length > 0 && (
          <div className={busy ? "is-busy" : ""}>
            <dl className="dl" style={{ marginBottom: "1rem" }}>
              <dt>Subtotal</dt>
              <dd>{money(cart.subtotal)}</dd>
              {cart.discount_total > 0 && (
                <>
                  <dt>Discount {cart.coupon && `(${cart.coupon.code})`}</dt>
                  <dd>−{money(cart.discount_total)}</dd>
                </>
              )}
              <dt>Delivery</dt>
              <dd>{cart.free_shipping_remaining === 0 && cart.free_shipping_threshold ? "Free" : "Calculated at checkout"}</dd>
            </dl>
            <ButtonLink to="/checkout" block variant="clay" className={cart.has_issues ? "is-disabled" : ""}>
              Checkout · {money(cart.subtotal - cart.discount_total)}
            </ButtonLink>
            <Link to="/bag" className="link drawer__secondary">
              View full bag
            </Link>
          </div>
        )
      }
    >
      {cart.items.length === 0 ? (
        <Empty title="Your bag is empty" action={<ButtonLink to="/shop?sort=newest">Shop new arrivals</ButtonLink>}>
          Nothing in here yet. The good stuff is one tap away.
        </Empty>
      ) : (
        <>
          <FreeShippingMeter cart={cart} />
          <ul className="cart-lines">
            {cart.items.map((line) => (
              <CartLineRow key={line.id} line={line} compact />
            ))}
          </ul>
        </>
      )}
    </Drawer>
  );
}
