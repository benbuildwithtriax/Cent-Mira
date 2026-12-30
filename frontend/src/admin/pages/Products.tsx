import { Link } from "react-router-dom";
import { Icon } from "../../components/Icon";
import { ButtonLink, Empty, ErrorState, Pager } from "../../components/ui";
import { api, query } from "../../lib/api";
import { money, plural } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { Category } from "../../lib/types";
import type { AdminProductCard } from "../types";
import { Card, DataTable, FilterSelect, PageHead, Pill, SearchBox, Thumb, Toolbar, number, useAction, useConfirm, useParams, type Column } from "../ui";

const STATUS_TONE: Record<string, "good" | "warn" | undefined> = { active: "good", draft: "warn", archived: undefined };

export default function Products() {
  useTitle("Products · Back office");
  const { get, set, page } = useParams();
  const filters = { q: get("q"), status: get("status"), category_id: get("category_id"), low_stock: get("low_stock") };
  const list = useApi<AdminProductCard[]>(`/admin/products${query({ ...filters, page })}`);
  const categories = useApi<Category[]>("/admin/categories");
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();

  async function setStatus(product: AdminProductCard, status: string) {
    const result = await run(`status-${product.id}`, () => api.patch<AdminProductCard>(`/admin/products/${product.id}`, { status }));
    if (result) list.reload();
  }

  async function toggleFeatured(product: AdminProductCard) {
    const result = await run(`feat-${product.id}`, () => api.patch<AdminProductCard>(`/admin/products/${product.id}`, { is_featured: !product.is_featured }));
    if (result) list.reload();
  }

  async function remove(product: AdminProductCard) {
    const ok = await confirm({
      title: `Delete ${product.name}?`,
      body: "Products that appear on past orders are archived instead of deleted, so order history stays intact. Otherwise the product, its variants and images are removed for good.",
      confirmLabel: "Delete product",
    });
    if (!ok) return;
    const result = await run(`del-${product.id}`, () => api.delete<{ archived: boolean }>(`/admin/products/${product.id}`));
    if (result) list.reload();
  }

  const columns: Column<AdminProductCard>[] = [
    {
      header: "Product",
      primary: true,
      cell: (product) => (
        <span className="adm-cellmedia">
          <Thumb src={product.image?.sizes?.["480"] || product.image?.url} />
          <span>
            <Link to={`/admin/products/${product.id}`} className="adm-strong">
              {product.name}
            </Link>
            <small>{product.category?.name || "No category"}</small>
          </span>
        </span>
      ),
    },
    { header: "Status", cell: (product) => <Pill tone={STATUS_TONE[product.status]}>{product.status}</Pill> },
    {
      header: "Price",
      align: "right",
      cell: (product) => (
        <>
          {money(product.price)}
          {product.compare_at_price ? <small className="adm-was">{money(product.compare_at_price)}</small> : null}
        </>
      ),
    },
    {
      header: "Stock",
      align: "right",
      cell: (product) => (
        <>
          {number(product.stock_on_hand)}
          <small>{plural(product.variant_count, "variant")}</small>
        </>
      ),
    },
    { header: "Sold", align: "right", cell: (product) => number(product.sold_count) },
    {
      header: "Featured",
      cell: (product) => (
        <button
          type="button"
          className={`adm-star ${product.is_featured ? "is-on" : ""}`}
          aria-pressed={product.is_featured}
          aria-label={product.is_featured ? `Remove ${product.name} from featured` : `Feature ${product.name}`}
          disabled={busy === `feat-${product.id}`}
          onClick={() => void toggleFeatured(product)}
        >
          <Icon name="star" size="sm" />
        </button>
      ),
    },
    {
      header: "Actions",
      bare: true,
      align: "right",
      cell: (product) => (
        <span className="adm-rowactions">
          <Link to={`/admin/products/${product.id}`} className="adm-linkbtn">
            Edit
          </Link>
          {product.status === "active" ? (
            <button type="button" className="adm-linkbtn" disabled={busy === `status-${product.id}`} onClick={() => void setStatus(product, "draft")}>
              Unpublish
            </button>
          ) : (
            <button type="button" className="adm-linkbtn" disabled={busy === `status-${product.id}`} onClick={() => void setStatus(product, "active")}>
              Publish
            </button>
          )}
          <button type="button" className="adm-linkbtn adm-linkbtn--danger" disabled={busy === `del-${product.id}`} onClick={() => void remove(product)}>
            Delete
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHead
        title="Products"
        kicker="Catalogue"
        actions={
          <ButtonLink to="/admin/products/new" size="sm">
            <Icon name="plus" size="sm" /> New product
          </ButtonLink>
        }
      >
        {list.meta ? plural(list.meta.total, "product") : " "}
      </PageHead>

      <Toolbar>
        <SearchBox value={filters.q} onChange={(value) => set({ q: value })} placeholder="Search by name or SKU" />
        <FilterSelect
          label="Status"
          value={filters.status}
          onChange={(value) => set({ status: value })}
          options={[
            { value: "", label: "Live and drafts" },
            { value: "active", label: "Active" },
            { value: "draft", label: "Draft" },
            { value: "archived", label: "Archived" },
            { value: "all", label: "Everything" },
          ]}
        />
        <FilterSelect
          label="Category"
          value={filters.category_id}
          onChange={(value) => set({ category_id: value })}
          options={[{ value: "", label: "All categories" }, ...(categories.data || []).map((c) => ({ value: String(c.id), label: c.name }))]}
        />
        <label className="check adm-toolbar__check">
          <input type="checkbox" checked={filters.low_stock === "1"} onChange={(event) => set({ low_stock: event.target.checked ? "1" : null })} />
          <span>Low stock only</span>
        </label>
      </Toolbar>

      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <Card flush>
          <DataTable
            caption="Products"
            columns={columns}
            rows={list.data}
            rowKey={(product) => product.id}
            loading={list.loading}
            dim={(product) => product.status === "archived"}
            empty={
              <Empty title="No products match" action={<ButtonLink to="/admin/products/new" variant="ghost">Add a product</ButtonLink>}>
                Try clearing the filters, or add the first product.
              </Empty>
            }
          />
        </Card>
      )}
      {list.meta && <Pager page={list.meta.page} pages={list.meta.pages} onChange={(next) => set({ page: next }, true)} />}
      {dialog}
    </>
  );
}
