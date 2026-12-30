import { useSearchParams } from "react-router-dom";
import { ButtonLink, Empty, ErrorState, Loading, Pager } from "../../components/ui";
import { query } from "../../lib/api";
import { plural } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { OrderSummary } from "../../lib/types";
import { OrderRow } from "./OrderRow";

export default function Orders() {
  useTitle("Your orders");
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const { data, meta, loading, error, reload } = useApi<OrderSummary[]>(`/account/orders${query({ page, per_page: 8 })}`);

  if (loading && !data) return <Loading label="Loading your orders" />;
  if (error || !data) return <ErrorState message={error?.message} onRetry={reload} />;

  return (
    <section aria-labelledby="acct-orders">
      <div className="acct-section__head">
        <h2 className="display display--s" id="acct-orders">
          Order history
        </h2>
        {meta && meta.total > 0 && <p className="muted">{plural(meta.total, "order")}</p>}
      </div>
      {data.length === 0 ? (
        <Empty title="No orders yet" action={<ButtonLink to="/shop?sort=newest">Shop new arrivals</ButtonLink>}>
          When you place an order it will show up here, with tracking.
        </Empty>
      ) : (
        <>
          <ul className={`acct-orders ${loading ? "is-busy" : ""}`}>
            {data.map((order) => (
              <OrderRow key={order.number} order={order} />
            ))}
          </ul>
          <Pager
            page={meta?.page ?? page}
            pages={meta?.pages ?? 1}
            onChange={(next) => {
              setParams(next > 1 ? { page: String(next) } : {});
              window.scrollTo({ top: 0 });
            }}
          />
        </>
      )}
    </section>
  );
}
