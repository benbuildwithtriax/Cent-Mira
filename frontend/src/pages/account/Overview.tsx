import { Link } from "react-router-dom";
import { ButtonLink, Empty, ErrorState, Loading } from "../../components/ui";
import { money } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { AccountOverview } from "../../lib/types";
import { OrderRow } from "./OrderRow";

export default function Overview() {
  useTitle("Your account");
  const { data, loading, error, reload } = useApi<AccountOverview>("/account/overview");

  if (loading && !data) return <Loading label="Loading your account" />;
  if (error || !data) return <ErrorState message={error?.message} onRetry={reload} />;

  const address = data.default_address;
  return (
    <div className="acct-overview">
      <ul className="acct-stats">
        <li>
          <Link to="/account/orders">
            <span className="acct-stats__value">{data.order_count}</span>
            <span className="label">Orders</span>
          </Link>
        </li>
        <li>
          <Link to="/account/orders">
            <span className="acct-stats__value">{data.open_order_count}</span>
            <span className="label">In progress</span>
          </Link>
        </li>
        <li>
          <Link to="/account/wishlist">
            <span className="acct-stats__value">{data.wishlist_count}</span>
            <span className="label">Saved pieces</span>
          </Link>
        </li>
        <li>
          <div>
            <span className="acct-stats__value acct-stats__value--money">{money(data.total_spent)}</span>
            <span className="label">Spent with us</span>
          </div>
        </li>
      </ul>

      <section aria-labelledby="acct-recent">
        <div className="acct-section__head">
          <h2 className="display display--s" id="acct-recent">
            Recent orders
          </h2>
          {data.order_count > 0 && (
            <Link to="/account/orders" className="link">
              View all
            </Link>
          )}
        </div>
        {data.recent_orders.length === 0 ? (
          <Empty title="No orders yet" action={<ButtonLink to="/shop?sort=newest">Shop new arrivals</ButtonLink>}>
            When you place an order it will show up here, with tracking.
          </Empty>
        ) : (
          <ul className="acct-orders">
            {data.recent_orders.map((order) => (
              <OrderRow key={order.number} order={order} />
            ))}
          </ul>
        )}
      </section>

      <section className="acct-cards" aria-label="Saved details">
        <div className="panel">
          <h2 className="panel__title">Default address</h2>
          {address ? (
            <address className="acct-address">
              <strong>{address.full_name}</strong>
              <br />
              {address.line1}
              {address.line2 ? `, ${address.line2}` : ""}
              <br />
              {address.city}, {address.state}
              <br />
              {address.phone}
            </address>
          ) : (
            <p className="muted">Save an address for a faster checkout.</p>
          )}
          <Link to="/account/addresses" className="link">
            {address ? "Manage addresses" : "Add an address"}
          </Link>
        </div>
        <div className="panel acct-cards__forest">
          <h2 className="panel__title">Tailor your feed</h2>
          <p>Tell us your sizes and favourite categories and we will remember them.</p>
          <Link to="/account/preferences" className="link">
            Set preferences
          </Link>
        </div>
      </section>
    </div>
  );
}
