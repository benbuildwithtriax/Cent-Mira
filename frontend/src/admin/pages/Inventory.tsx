import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Empty, ErrorState, Field, Loading, Modal, Pager, SelectField } from "../../components/ui";
import { api, query } from "../../lib/api";
import { formatDateTime, money, titleCase } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import { StatTile } from "../charts";
import type { InventoryRow, InventorySummary, InventoryTransaction } from "../types";
import { Card, DataTable, ExportLink, FilterSelect, PageHead, Pill, SearchBox, Segmented, Thumb, Toolbar, compactMoney, number, useAction, useParams, type Column } from "../ui";

const TYPES = ["initial", "adjustment", "reserve", "release", "sale", "restock"];
const TYPE_LABEL: Record<string, string> = {
  initial: "Opening stock",
  adjustment: "Manual adjustment",
  reserve: "Reserved at checkout",
  release: "Reservation released",
  sale: "Sold",
  restock: "Returned to stock",
};
const signed = (value: number) => (value > 0 ? `+${value}` : value === 0 ? "—" : String(value).replace("-", "−"));

const ledgerColumns = (withVariant: boolean): Column<InventoryTransaction>[] => [
  { header: "When", primary: !withVariant, cell: (row) => formatDateTime(row.created_at) },
  ...(withVariant
    ? [
        {
          header: "Variant",
          primary: true,
          cell: (row: InventoryTransaction) => (
            <>
              <span className="adm-strong">{row.variant.product_name}</span>
              <small>
                {row.variant.label} · {row.variant.sku}
              </small>
            </>
          ),
        },
      ]
    : []),
  {
    header: "Movement",
    cell: (row) => (
      <>
        {TYPE_LABEL[row.type] || titleCase(row.type)}
        {row.note && <small>{row.note}</small>}
      </>
    ),
  },
  { header: "On hand", align: "right", cell: (row) => signed(row.on_hand_delta) },
  { header: "Reserved", align: "right", cell: (row) => signed(row.reserved_delta) },
  {
    header: "Balance",
    align: "right",
    cell: (row) => (
      <>
        {number(row.on_hand_after)}
        <small>{row.reserved_after} reserved</small>
      </>
    ),
  },
  {
    header: "By",
    cell: (row) => (
      <>
        {row.actor}
        {row.order_number && (
          <small>
            <Link to={`/admin/orders/${row.order_number}`} className="link">
              {row.order_number}
            </Link>
          </small>
        )}
      </>
    ),
  },
];

function History({ variant, onClose }: { variant: InventoryRow; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const ledger = useApi<InventoryTransaction[]>(`/admin/inventory/transactions${query({ variant_id: variant.id, page, per_page: 10 })}`);
  return (
    <Modal open onClose={onClose} title={`${variant.product.name} — ${variant.color} / ${variant.size}`} width={860}>
      <p className="adm-muted">Every movement for {variant.sku}, newest first.</p>
      {ledger.error ? <ErrorState message={ledger.error.message} onRetry={ledger.reload} /> : <DataTable caption="Stock movements" columns={ledgerColumns(false)} rows={ledger.data} rowKey={(row) => row.id} loading={ledger.loading} empty={<p className="adm-muted">No movements recorded.</p>} />}
      {ledger.meta && <Pager page={ledger.meta.page} pages={ledger.meta.pages} onChange={setPage} />}
    </Modal>
  );
}

function Adjust({ variant, onClose, onSaved }: { variant: InventoryRow; onClose: () => void; onSaved: () => void }) {
  const { run, busy } = useAction();
  const [mode, setMode] = useState<"add" | "remove" | "set">("add");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("Stock received");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const amount = Number(quantity);
  const result = !quantity ? variant.stock_on_hand : mode === "add" ? variant.stock_on_hand + amount : mode === "remove" ? variant.stock_on_hand - amount : amount;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!quantity || (mode !== "set" && amount <= 0)) return setError("Enter a quantity.");
    if (result < variant.stock_reserved) return setError(`${variant.stock_reserved} unit(s) are reserved for open orders; stock cannot go below that.`);
    if (result === variant.stock_on_hand) return setError("That would not change the stock level.");
    setError(null);
    const body = { ...(mode === "set" ? { set_to: amount } : { delta: mode === "add" ? amount : -amount }), note: [reason, note.trim()].filter(Boolean).join(" — ") };
    const saved = await run("adjust", () => api.post<InventoryRow>(`/admin/inventory/${variant.id}/adjust`, body), (err) => setError(err.message));
    if (saved) onSaved();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust stock"
      width={520}
      footer={
        <div className="adm-modal-actions">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="adjust-form" loading={busy === "adjust"}>
            Save adjustment
          </Button>
        </div>
      }
    >
      <form id="adjust-form" onSubmit={submit} noValidate>
        <p className="adm-strong">
          {variant.product.name} — {variant.color} / {variant.size}
        </p>
        <p className="adm-muted">
          {variant.sku} · {variant.stock_on_hand} on hand, {variant.stock_reserved} reserved, {variant.available} available
        </p>
        <Segmented
          label="Adjustment type"
          value={mode}
          onChange={(value) => setMode(value as typeof mode)}
          options={[
            { value: "add", label: "Add stock" },
            { value: "remove", label: "Remove stock" },
            { value: "set", label: "Set exact count" },
          ]}
        />
        <Field label={mode === "set" ? "Counted quantity" : "Quantity"} inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))} error={error} hint={`On hand after this change: ${Math.max(0, result)}`} data-autofocus />
        <SelectField label="Reason" value={reason} onChange={(event) => setReason(event.target.value)}>
          {["Stock received", "Stock count correction", "Damaged or faulty", "Customer return", "Lost or stolen", "Other"].map((option) => (
            <option key={option}>{option}</option>
          ))}
        </SelectField>
        <Field label="Note" optional value={note} maxLength={150} onChange={(event) => setNote(event.target.value)} />
      </form>
    </Modal>
  );
}

export default function Inventory() {
  useTitle("Inventory · Back office");
  const { get, set, page } = useParams();
  const tab = get("tab") === "ledger" ? "ledger" : "stock";
  const filters = { q: get("q"), level: get("level") };
  const type = get("type");
  const stock = useApi<InventoryRow[]>(tab === "stock" ? `/admin/inventory${query({ ...filters, page })}` : null);
  const ledger = useApi<InventoryTransaction[]>(tab === "ledger" ? `/admin/inventory/transactions${query({ type, page })}` : null);
  const summary = (stock.meta?.summary as InventorySummary | undefined) || null;
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);
  const [history, setHistory] = useState<InventoryRow | null>(null);

  const columns: Column<InventoryRow>[] = [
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
              <i className="adm-swatch" style={{ background: row.color_hex }} aria-hidden="true" /> {row.color} · {row.size}
            </small>
          </span>
        </span>
      ),
    },
    { header: "SKU", cell: (row) => <code>{row.sku}</code> },
    { header: "On hand", align: "right", cell: (row) => number(row.stock_on_hand) },
    { header: "Reserved", align: "right", cell: (row) => number(row.stock_reserved) },
    {
      header: "Available",
      align: "right",
      cell: (row) => {
        const free = row.stock_on_hand - row.stock_reserved;
        if (!row.is_active) return <Pill>Not selling</Pill>;
        if (free <= 0) return <Pill tone="bad">Sold out</Pill>;
        return <span className="adm-strong">{number(free)}</span>;
      },
    },
    { header: "Price", align: "right", cell: (row) => money(row.price) },
    {
      header: "Actions",
      bare: true,
      align: "right",
      cell: (row) => (
        <span className="adm-rowactions">
          <button type="button" className="adm-linkbtn" onClick={() => setAdjusting(row)}>
            Adjust
          </button>
          <button type="button" className="adm-linkbtn" onClick={() => setHistory(row)}>
            History
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHead title="Inventory" kicker="Catalogue" actions={<ExportLink href={`/api/v1/admin/inventory/export.csv${query(filters)}`}>Export CSV</ExportLink>}>
        Stock is tracked per size and colour. Every change is written to the ledger.
      </PageHead>

      <div className="adm-filters">
        <Segmented
          label="View"
          value={tab}
          onChange={(value) => set({ tab: value === "ledger" ? "ledger" : null, q: null, level: null, type: null })}
          options={[
            { value: "stock", label: "Stock levels" },
            { value: "ledger", label: "Movement ledger" },
          ]}
        />
      </div>

      {tab === "stock" ? (
        <>
          {summary && (
            <div className="adm-stats">
              <StatTile label="Units on hand" value={number(summary.units_on_hand)} hint={`${number(summary.reserved)} reserved for open orders`} />
              <StatTile label="Retail value" value={compactMoney(summary.retail_value)} hint={money(summary.retail_value)} />
              <StatTile label="Low stock" value={number(summary.low_stock)} to="/admin/inventory?level=low" hint="At or below the threshold" />
              <StatTile label="Sold out" value={number(summary.out_of_stock)} to="/admin/inventory?level=out" hint="Nothing available to sell" />
            </div>
          )}
          <Toolbar>
            <SearchBox value={filters.q} onChange={(value) => set({ q: value })} placeholder="Product name or SKU" />
            <FilterSelect
              label="Level"
              value={filters.level}
              onChange={(value) => set({ level: value })}
              options={[
                { value: "", label: "All variants" },
                { value: "low", label: "Low stock" },
                { value: "out", label: "Sold out" },
              ]}
            />
          </Toolbar>
          {stock.error ? (
            <ErrorState message={stock.error.message} onRetry={stock.reload} />
          ) : !stock.data ? (
            <Loading />
          ) : (
            <Card flush>
              <DataTable caption="Stock by variant" columns={columns} rows={stock.data} rowKey={(row) => row.id} loading={stock.loading} dim={(row) => !row.is_active} empty={<Empty title="No variants match">Try a different search or level.</Empty>} />
            </Card>
          )}
          {stock.meta && <Pager page={stock.meta.page} pages={stock.meta.pages} onChange={(next) => set({ page: next }, true)} />}
        </>
      ) : (
        <>
          <Toolbar>
            <FilterSelect label="Movement" value={type} onChange={(value) => set({ type: value })} options={[{ value: "", label: "All movements" }, ...TYPES.map((value) => ({ value, label: TYPE_LABEL[value] }))]} />
          </Toolbar>
          {ledger.error ? (
            <ErrorState message={ledger.error.message} onRetry={ledger.reload} />
          ) : (
            <Card flush>
              <DataTable caption="Stock movement ledger" columns={ledgerColumns(true)} rows={ledger.data} rowKey={(row) => row.id} loading={ledger.loading} empty={<Empty title="No movements yet">Stock changes will be listed here.</Empty>} />
            </Card>
          )}
          {ledger.meta && <Pager page={ledger.meta.page} pages={ledger.meta.pages} onChange={(next) => set({ page: next }, true)} />}
        </>
      )}

      {adjusting && (
        <Adjust
          variant={adjusting}
          onClose={() => setAdjusting(null)}
          onSaved={() => {
            setAdjusting(null);
            stock.reload();
          }}
        />
      )}
      {history && <History variant={history} onClose={() => setHistory(null)} />}
    </>
  );
}
