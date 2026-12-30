import { Link } from "react-router-dom";
import { Empty, ErrorState, Pager } from "../../components/ui";
import { query } from "../../lib/api";
import { formatDate, money, plural } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { CustomerRow } from "../types";
import { Card, DataTable, FilterSelect, PageHead, Pill, SearchBox, Segmented, Toolbar, number, useParams, type Column } from "../ui";

const columns: Column<CustomerRow>[] = [
  {
    header: "Customer",
    primary: true,
    cell: (customer) => (
      <span className="adm-cellmedia">
        <span className="adm-user__avatar" aria-hidden="true">
          {customer.name.slice(0, 1).toUpperCase()}
        </span>
        <span>
          <Link to={`/admin/customers/${customer.id}`} className="adm-strong">
            {customer.name}
          </Link>
          <small>{customer.email}</small>
        </span>
      </span>
    ),
  },
  {
    header: "Account",
    cell: (customer) => (
      <span className="adm-pills">
        {customer.role === "admin" && <Pill tone="dark">Admin</Pill>}
        {!customer.is_active && <Pill tone="bad">Disabled</Pill>}
        {customer.is_repeat && <Pill tone="clay">Repeat</Pill>}
        {customer.role !== "admin" && customer.is_active && !customer.is_repeat && <Pill>{customer.order_count ? "Customer" : "No orders yet"}</Pill>}
      </span>
    ),
  },
  { header: "Orders", align: "right", cell: (customer) => number(customer.order_count) },
  { header: "Spent", align: "right", cell: (customer) => money(customer.total_spent) },
  { header: "Last order", cell: (customer) => formatDate(customer.last_order_at) },
  { header: "Joined", cell: (customer) => formatDate(customer.created_at) },
];

export default function Customers() {
  useTitle("Customers · Back office");
  const { get, set, page } = useParams();
  const filters = { q: get("q"), segment: get("segment"), sort: get("sort") };
  const list = useApi<CustomerRow[]>(`/admin/customers${query({ ...filters, page })}`);

  return (
    <>
      <PageHead title="Customers" kicker="Sell">
        {list.meta ? plural(list.meta.total, "account") : " "}
      </PageHead>
      <div className="adm-filters">
        <Segmented
          label="Segment"
          value={filters.segment}
          onChange={(value) => set({ segment: value })}
          options={[
            { value: "", label: "Everyone" },
            { value: "repeat", label: "Repeat buyers" },
            { value: "new", label: "No orders yet" },
            { value: "admins", label: "Staff" },
            { value: "disabled", label: "Disabled" },
          ]}
        />
      </div>
      <Toolbar>
        <SearchBox value={filters.q} onChange={(value) => set({ q: value })} placeholder="Name, email or phone" />
        <FilterSelect
          label="Sort"
          value={filters.sort}
          onChange={(value) => set({ sort: value })}
          options={[
            { value: "", label: "Newest accounts" },
            { value: "spent", label: "Highest spend" },
            { value: "orders", label: "Most orders" },
          ]}
        />
      </Toolbar>
      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <Card flush>
          <DataTable caption="Customers" columns={columns} rows={list.data} rowKey={(customer) => customer.id} loading={list.loading} dim={(customer) => !customer.is_active} empty={<Empty title="No customers match">Try a different search or segment.</Empty>} />
        </Card>
      )}
      {list.meta && <Pager page={list.meta.page} pages={list.meta.pages} onChange={(next) => set({ page: next }, true)} />}
    </>
  );
}
