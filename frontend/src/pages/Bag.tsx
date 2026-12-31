import { CartLineRow, FreeShippingMeter } from "../components/layout/CartDrawer";
import { photo } from "../brandPhotos";
import { Icon } from "../components/Icon";
import { Img } from "../components/Img";
import { CouponForm } from "../components/shopping/CouponForm";
import { Totals } from "../components/shopping/Totals";
import { ButtonLink, Crumbs, Empty, Loading } from "../components/ui";
import { useCart } from "../context/cart";
import { plural } from "../lib/format";
import { useTitle } from "../lib/hooks";
import "../styles/shopping.css";

export default function Bag() {
  const { cart, loading, busy } = useCart();
  useTitle("Your bag");

  if (loading) {
    return (
      <div className="wrap section">
        <Loading label="Loading your bag" />
      </div>
    );
  }

  if (!cart.items.length) {
    return (
      <div className="wrap section">
        <Empty
          page
          title="Your bag is empty"
          action={<ButtonLink to="/shop">Shop the collection</ButtonLink>}
          media={<Img image={photo("paper-bag-planter")} alt="" arch ratio="4 / 5" sizes="220px" />}
        >
          Nothing in here yet. Find something that feels like you and it will wait for you here.
        </Empty>
      </div>
    );
  }

  return (
    <div className="wrap bag">
      <header className="page-head">
        <Crumbs items={[{ label: "Home", to: "/" }, { label: "Bag" }]} />
        <div className="page-head__row">
          <h1 className="display display--l">
            Your <em className="clay">bag</em>
          </h1>
          <p className="muted">{plural(cart.item_count, "item")}</p>
        </div>
      </header>

      <div className="bag__grid">
        <section aria-label="Items in your bag">
          {cart.has_issues && (
            <p className="alert alert--warning" role="alert" style={{ marginBottom: "1.25rem" }}>
              Stock has changed for something in your bag. Update the highlighted items to continue.
            </p>
          )}
          <FreeShippingMeter cart={cart} />
          <ul className="cart-lines">
            {cart.items.map((line) => (
              <CartLineRow key={line.id} line={line} />
            ))}
          </ul>
          <p className="bag__continue">
            <ButtonLink to="/shop" variant="ghost" size="sm">
              Continue shopping
            </ButtonLink>
          </p>
        </section>

        <aside className="bag__summary panel" aria-label="Order summary">
          <h2 className="panel__title">Summary</h2>
          <CouponForm />
          <div className={`bag__totals ${busy ? "is-busy" : ""}`} aria-live="polite">
            <Totals
              subtotal={cart.subtotal}
              discount={cart.discount_total}
              couponCode={cart.coupon?.code}
              shipping={null}
              shippingHint={cart.free_shipping_threshold && cart.free_shipping_remaining === 0 ? "Free" : "Calculated at checkout"}
              total={cart.subtotal - cart.discount_total}
            />
          </div>
          {cart.has_issues ? (
            <button type="button" className="btn btn--clay btn--block btn--lg" disabled>
              Checkout
            </button>
          ) : (
            <ButtonLink to="/checkout" variant="clay" size="lg" block>
              Checkout <Icon name="arrow" size="sm" />
            </ButtonLink>
          )}
          <ul className="bag__notes">
            <li>
              <Icon name="lock" size="sm" /> Secure payment by card, transfer or USSD
            </li>
            <li>
              <Icon name="heart" size="sm" /> Personalised care on every order
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
