import { Link } from "react-router-dom";
import { ErrorState, Loading, StatusPill } from "../../components/ui";
import { FULFILMENT_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, formatDateTime, money, plural } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { OrderSummary } from "../../lib/types";
import { BarList, StatTile, TimeSeries } from "../charts";
import type { DashboardData, InventoryRow } from "../types";
import { Card, DataTable, PageHead, Pill, Segmented, Thumb, compactMoney, compactNumber, number, useParams, type Column } from "../ui";

const RANGES = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

const STATUS_LINK: Record<string, string> = {
  pending: "/admin/orders?status=pending",
  confirmed: "/admin/orders?status=confirmed",
  on_hold: "/admin/orders?status=on_hold",
  completed: "/admin/orders?status=completed",
  cancelled: "/admin/orders?status=cancelled",
};

const orderColumns: Column<OrderSummary>[] = [
  {
    header: "Order",
    primary: true,
    cell: (order) => (
      <Link to={`/admin/orders/${order.number}`} className="adm-strong">
        {order.number}
      </Link>
    ),
  },
  { header: "Customer", cell: (order) => order.customer_name },
  { header: "Placed", cell: (order) => <span className="nowrap">{formatDateTime(order.created_at)}</span> },
  { header: "Status", cell: (order) => <StatusPill status={order.status} label={ORDER_STATUS_LABEL[order.status]} /> },
  { header: "Payment", cell: (order) => <StatusPill status={order.payment_status} label={PAYMENT_STATUS_LABEL[order.payment_status]} /> },
  { header: "Fulfilment", cell: (order) => FULFILMENT_STATUS_LABEL[order.fulfilment_status] },
  { header: "Total", align: "right", cell: (order) => money(order.total) },
];

const stockColumns: Column<InventoryRow>[] = [
  {
    header: "Variant",
    primary: true,
    cell: (row) => (
      <span className="adm-cellmedia">
        <Thumb src={row.product.image?.sizes?.["480"] || row.product.image?.url} />
        <span>
          <Link to={`/admin/products/${row.product.id}`} className="adm-strong">
            {row.product.name}
          </Link>
          <small>
            {row.color} · {row.size} · {row.sku}
          </small>
        </span>
      </span>
    ),
  },
  { header: "On hand", align: "right", cell: (row) => number(row.stock_on_hand) },
  {
    header: "Available",
    align: "right",
    cell: (row) => <Pill tone={row.available <= 0 ? "bad" : "warn"}>{row.available <= 0 ? "Sold out" : `${row.available} left`}</Pill>,
  },
];

export default function Dashboard() {
  useTitle("Dashboard · Back office");
  const { get, set } = useParams();
  const days = ["7", "30", "90"].includes(get("days")) ? get("days") : "30";
  const { data, loading, error, reload } = useApi<DashboardData>(`/admin/dashboard?days=${days}`);

  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  if (!data) return <Loading label="Loading dashboard" />;

  const { period, totals } = data;
  const versus = `vs previous ${data.range_days} days`;
  const statusTotal = Object.values(data.orders_by_status).reduce((sum, count) => sum + count, 0);

  return (
    <div className={loading ? "is-busy" : undefined}>
      <PageHead title="Dashboard" kicker="Overview">
        Paid revenue and order activity, straight from the order book.
      </PageHead>

      <div className="adm-filters">
        <Segmented label="Date range" value={days} onChange={(value) => set({ days: value })} options={RANGES} />
      </div>

      <div className="adm-stats adm-stats--lead">
        <StatTile hero label="Paid revenue" value={compactMoney(period.revenue)} change={period.revenue_change} period={versus} hint={`${money(period.revenue)} from ${plural(period.paid_orders, "paid order")}`} />
        <StatTile label="Orders placed" value={compactNumber(period.orders)} change={period.orders_change} period={versus} />
        <StatTile label="Average order value" value={compactMoney(period.average_order_value)} change={period.average_order_change} period={versus} />
        <StatTile label="New customers" value={compactNumber(period.new_customers)} hint={`${number(totals.customers)} in total, ${number(totals.repeat_customers)} repeat`} />
      </div>

      <div className="adm-grid adm-grid--2">
        <Card title="Paid revenue per day">
          <TimeSeries kind="line" tone="clay" label="Paid revenue" points={data.series.map((row) => ({ date: row.date, value: row.revenue }))} format={money} axisFormat={compactMoney} />
        </Card>
        <Card title="Paid orders per day">
          <TimeSeries kind="column" tone="forest" integer label="Paid orders" points={data.series.map((row) => ({ date: row.date, value: row.orders }))} format={(value) => plural(value, "order")} axisFormat={(value) => number(value)} />
        </Card>
      </div>

      <h2 className="adm-section">Needs attention</h2>
      <div className="adm-stats">
        <StatTile label="Awaiting payment" value={number(totals.awaiting_payment)} to="/admin/orders?status=pending" hint="Stock is held until they pay or expire" />
        <StatTile label="To pack and ship" value={number(totals.to_fulfil)} to="/admin/orders?view=to_fulfil" hint="Confirmed, not yet shipped" />
        <StatTile label="In transit" value={number(totals.in_transit)} to="/admin/orders?status=confirmed&fulfilment_status=shipped" hint="Shipped, not yet delivered" />
        <StatTile label="Refunds due" value={number(totals.refunds_due)} to="/admin/orders?payment_status=refund_pending" hint="Paid after the order was cancelled" />
        <StatTile label="Low-stock variants" value={number(totals.low_stock)} to="/admin/inventory?level=low" hint={`${data.low_stock_threshold} or fewer available`} />
      </div>

      <div className="adm-grid adm-grid--3">
        <Card title="Best sellers" action={<span className="adm-card__note">Units sold</span>}>
          <BarList
            tone="forest"
            empty="No paid orders in this period."
            format={(value) => number(value)}
            rows={data.best_sellers.map((row) => ({
              key: row.product_id ?? row.name,
              label: row.name,
              value: row.units,
              detail: `${money(row.revenue)} revenue`,
              to: row.product_id ? `/admin/products/${row.product_id}` : undefined,
            }))}
          />
        </Card>
        <Card title="Revenue by category" action={<span className="adm-card__note">Paid, this period</span>}>
          <BarList
            tone="clay"
            empty="No paid orders in this period."
            format={compactMoney}
            rows={data.revenue_by_category.map((row) => ({ key: row.category, label: row.category, value: row.revenue, detail: money(row.revenue) }))}
          />
        </Card>
        <Card title="Orders by status" action={<span className="adm-card__note">All time · {number(statusTotal)}</span>}>
          <BarList
            tone="forest"
            empty="No orders yet."
            format={(value) => number(value)}
            rows={["pending", "confirmed", "on_hold", "completed", "cancelled"].map((status) => [status, data.orders_by_status[status] || 0] as const).map(([status, count]) => ({
              key: status,
              label: ORDER_STATUS_LABEL[status] || status,
              value: count,
              detail: statusTotal ? `${Math.round((count / statusTotal) * 100)}% of all orders` : undefined,
              to: STATUS_LINK[status],
            }))}
          />
        </Card>
      </div>

      <div className="adm-grid adm-grid--wide">
        <Card title="Recent orders" flush action={<Link to="/admin/orders" className="link">All orders</Link>}>
          <DataTable caption="Most recent orders" columns={orderColumns} rows={data.recent_orders} rowKey={(order) => order.number} empty={<p className="adm-muted">No orders yet.</p>} />
        </Card>
        <Card title="Running low" flush action={<Link to="/admin/inventory?level=low" className="link">Inventory</Link>}>
          <DataTable caption="Variants at or below the low-stock threshold" columns={stockColumns} rows={data.low_stock} rowKey={(row) => row.id} empty={<p className="adm-muted">Every active variant is above the threshold.</p>} />
        </Card>
      </div>

      <dl className="adm-lifetime">
        <div>
          <dt>Lifetime paid revenue</dt>
          <dd>{money(totals.revenue)}</dd>
        </div>
        <div>
          <dt>Orders, all time</dt>
          <dd>{number(totals.orders)}</dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>{number(totals.completed)}</dd>
        </div>
        <div>
          <dt>Cancelled</dt>
          <dd>{number(totals.cancelled)}</dd>
        </div>
        <div>
          <dt>Products live</dt>
          <dd>
            {number(totals.active_products)} of {number(totals.products)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
