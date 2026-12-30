import { Link } from "react-router-dom";
import { Empty, ErrorState, Pager, StatusPill } from "../../components/ui";
import { query } from "../../lib/api";
import { FULFILMENT_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, formatDateTime, money, plural } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { OrderSummary } from "../../lib/types";
import { Card, DataTable, ExportLink, FilterSelect, PageHead, SearchBox, Segmented, Toolbar, useParams, type Column } from "../ui";

const options = (labels: Record<string, string>, all: string) => [{ value: "", label: all }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))];

export const orderColumns: Column<OrderSummary>[] = [
  {
    header: "Order",
    primary: true,
    cell: (order) => (
      <span className="adm-cellmedia">
        <span>
          <Link to={`/admin/orders/${order.number}`} className="adm-strong">
            {order.number}
          </Link>
          <small>{formatDateTime(order.created_at)}</small>
        </span>
      </span>
    ),
  },
  {
    header: "Customer",
    cell: (order) => (
      <>
        {order.customer_name}
        <small>{order.email}</small>
      </>
    ),
  },
  { header: "Status", cell: (order) => <StatusPill status={order.status} label={ORDER_STATUS_LABEL[order.status]} /> },
  { header: "Payment", cell: (order) => <StatusPill status={order.payment_status} label={PAYMENT_STATUS_LABEL[order.payment_status]} /> },
  { header: "Fulfilment", cell: (order) => <StatusPill status={order.fulfilment_status} label={FULFILMENT_STATUS_LABEL[order.fulfilment_status]} /> },
  { header: "Items", align: "right", cell: (order) => order.item_count },
  {
    header: "Total",
    align: "right",
    cell: (order) => (
      <>
        {money(order.total)}
        <small>{order.payment_method === "pay_on_delivery" ? "Pay on delivery" : "Online"}</small>
      </>
    ),
  },
];

export default function Orders() {
  useTitle("Orders · Back office");
  const { get, set, page } = useParams();
  const filters = {
    q: get("q"),
    status: get("status"),
    payment_status: get("payment_status"),
    fulfilment_status: get("fulfilment_status"),
    view: get("view"),
    from: get("from"),
    to: get("to"),
  };
  const list = useApi<OrderSummary[]>(`/admin/orders${query({ ...filters, page })}`);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHead title="Orders" kicker="Sell" actions={<ExportLink href={`/api/v1/admin/orders/export.csv${query(filters)}`}>Export CSV</ExportLink>}>
        {list.meta ? `${plural(list.meta.total, "order")}${filtered ? " match these filters" : ""}` : " "}
      </PageHead>

      <div className="adm-filters">
        <Segmented
          label="Queue"
          value={filters.view === "to_fulfil" ? "to_fulfil" : filters.status === "pending" ? "pending" : filters.payment_status === "refund_pending" ? "refunds" : filtered ? "custom" : ""}
          onChange={(value) =>
            set({
              q: null,
              from: null,
              to: null,
              fulfilment_status: null,
              view: value === "to_fulfil" ? "to_fulfil" : null,
              status: value === "pending" ? "pending" : null,
              payment_status: value === "refunds" ? "refund_pending" : null,
            })
          }
          options={[
            { value: "", label: "All orders" },
            { value: "to_fulfil", label: "To fulfil" },
            { value: "pending", label: "Awaiting payment" },
            { value: "refunds", label: "Refunds due" },
          ]}
        />
      </div>

      <Toolbar>
        <SearchBox value={filters.q} onChange={(value) => set({ q: value })} placeholder="Order number, name, email or phone" />
        <FilterSelect label="Status" value={filters.status} onChange={(value) => set({ status: value, view: null })} options={options(ORDER_STATUS_LABEL, "Any status")} />
        <FilterSelect label="Payment" value={filters.payment_status} onChange={(value) => set({ payment_status: value })} options={options(PAYMENT_STATUS_LABEL, "Any payment")} />
        <FilterSelect label="Fulfilment" value={filters.fulfilment_status} onChange={(value) => set({ fulfilment_status: value, view: null })} options={options(FULFILMENT_STATUS_LABEL, "Any fulfilment")} />
        <label className="adm-filter">
          <span className="adm-filter__label">From</span>
          <input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => set({ from: event.target.value })} />
        </label>
        <label className="adm-filter">
          <span className="adm-filter__label">To</span>
          <input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => set({ to: event.target.value })} />
        </label>
        {filtered && (
          <button type="button" className="adm-linkbtn" onClick={() => set({ q: null, status: null, payment_status: null, fulfilment_status: null, view: null, from: null, to: null })}>
            Clear filters
          </button>
        )}
      </Toolbar>

      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <Card flush>
          <DataTable
            caption="Orders"
            columns={orderColumns}
            rows={list.data}
            rowKey={(order) => order.number}
            loading={list.loading}
            dim={(order) => order.status === "cancelled"}
            empty={<Empty title="No orders match">Try a different search or clear the filters.</Empty>}
          />
        </Card>
      )}
      {list.meta && <Pager page={list.meta.page} pages={list.meta.pages} onChange={(next) => set({ page: next }, true)} />}
    </>
  );
}
