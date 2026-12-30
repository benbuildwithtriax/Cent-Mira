import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams as useRouteParams } from "react-router-dom";
import { Icon } from "../../components/Icon";
import { Button, ErrorState, Field, Loading, SelectField, TextField } from "../../components/ui";
import { useToast } from "../../context/toast";
import { api, ApiError } from "../../lib/api";
import { formatDateTime, fromKobo, money, titleCase, toKobo } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { Category, Collection, ImageData } from "../../lib/types";
import type { AdminProduct } from "../types";
import { Card, MoneyField, PageHead, Pill, Toggle, number, useAction, useConfirm } from "../ui";

interface VariantRow {
  key: string;
  id?: number;
  size: string;
  color: string;
  color_hex: string;
  sku: string;
  price: string;
  stock: string;
  is_active: boolean;
  on_hand?: number;
  reserved?: number;
}

interface FormState {
  name: string;
  slug: string;
  subtitle: string;
  description: string;
  care: string;
  size_guide: string;
  price: string;
  compare_at_price: string;
  status: string;
  is_featured: boolean;
  category_id: string;
  collection_ids: number[];
  details: { key: string; label: string; value: string }[];
  variants: VariantRow[];
}

const SIZE_GUIDES = ["none", "tops", "bottoms", "dresses", "outerwear", "accessories"];
let counter = 0;
const nextKey = () => `row-${++counter}`;

const blank: FormState = {
  name: "",
  slug: "",
  subtitle: "",
  description: "",
  care: "",
  size_guide: "none",
  price: "",
  compare_at_price: "",
  status: "draft",
  is_featured: false,
  category_id: "",
  collection_ids: [],
  details: [],
  variants: [],
};

function fromProduct(product: AdminProduct): FormState {
  return {
    name: product.name,
    slug: product.slug,
    subtitle: product.subtitle || "",
    description: product.description || "",
    care: product.care || "",
    size_guide: product.size_guide || "none",
    price: fromKobo(product.price),
    compare_at_price: product.compare_at_price ? fromKobo(product.compare_at_price) : "",
    status: product.status,
    is_featured: product.is_featured,
    category_id: product.category_id ? String(product.category_id) : "",
    collection_ids: product.collections.map((collection) => collection.id),
    details: product.details.map((row) => ({ key: nextKey(), ...row })),
    variants: product.variants.map((variant) => ({
      key: nextKey(),
      id: variant.id,
      size: variant.size,
      color: variant.color,
      color_hex: variant.color_hex,
      sku: variant.sku,
      price: variant.price_override !== null ? fromKobo(variant.price_override) : "",
      stock: "",
      is_active: variant.is_active,
      on_hand: variant.stock_on_hand,
      reserved: variant.stock_reserved,
    })),
  };
}

/* ------------------------------------------------------------------- images */
function Images({ product, colors, onChange }: { product: AdminProduct; colors: string[]; onChange: (images: ImageData[]) => void }) {
  const toast = useToast();
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();
  const [rows, setRows] = useState<ImageData[]>(product.images);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(0);

  const dirtyRef = useRef(false);

  // Server state changed (upload, delete, save): keep any unsaved ordering, drop removed, append new.
  useEffect(() => {
    setRows((current) =>
      dirtyRef.current
        ? [...current.filter((row) => product.images.some((image) => image.id === row.id)), ...product.images.filter((image) => !current.some((row) => row.id === image.id))]
        : product.images,
    );
  }, [product.images]);

  function edit(next: ImageData[]) {
    setRows(next);
    dirtyRef.current = true;
    setDirty(true);
  }

  function move(index: number, to: number) {
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    const [item] = next.splice(index, 1);
    next.splice(to, 0, item);
    edit(next);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const added: ImageData[] = [];
    setUploading(files.length);
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.append("image", file);
      try {
        const result = await api.upload<ImageData>(`/admin/products/${product.id}/images`, form);
        added.push(result.data);
      } catch (error) {
        toast.error(`${file.name}: ${error instanceof ApiError ? error.message : "upload failed"}`);
      }
      setUploading((left) => left - 1);
    }
    setUploading(0);
    if (added.length) {
      toast.success(added.length === 1 ? "Image uploaded." : `${added.length} images uploaded.`);
      onChange(product.images.concat(added));
    }
  }

  async function save() {
    const result = await run("images", () =>
      api.put<ImageData[]>(`/admin/products/${product.id}/images`, { images: rows.map((row) => ({ id: row.id, alt: row.alt, color: row.color })) }),
    );
    if (result) {
      dirtyRef.current = false;
      setDirty(false);
      onChange(result.data);
    }
  }

  async function remove(image: ImageData) {
    const ok = await confirm({ title: "Remove this image?", body: "The image file is deleted from storage. This cannot be undone.", confirmLabel: "Remove image" });
    if (!ok) return;
    const result = await run(`img-${image.id}`, () => api.delete<null>(`/admin/products/${product.id}/images/${image.id}`));
    if (result) onChange(product.images.filter((row) => row.id !== image.id));
  }

  return (
    <Card
      title="Images"
      action={
        <label className={`btn btn--ghost btn--sm ${uploading ? "is-disabled" : ""}`}>
          <Icon name="upload" size="sm" /> {uploading ? `Uploading ${uploading}…` : "Upload images"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            disabled={uploading > 0}
            onChange={(event) => {
              void upload(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      }
    >
      {rows.length === 0 ? (
        <p className="adm-muted">No images yet. Upload JPEG, PNG or WebP files; they are re-encoded and resized on the server. The first image is the one shown on product cards.</p>
      ) : (
        <ol className="adm-images">
          {rows.map((image, index) => (
            <li key={image.id} className="adm-image">
              <img src={image.sizes?.["480"] || image.url} alt="" />
              <div className="adm-image__fields">
                {index === 0 ? <Pill tone="dark">Primary</Pill> : <span className="adm-muted">Position {index + 1}</span>}
                <label>
                  <span className="sr-only">Alt text for image {index + 1}</span>
                  <input className="input" value={image.alt || ""} placeholder="Describe the image" onChange={(event) => edit(rows.map((row) => (row.id === image.id ? { ...row, alt: event.target.value } : row)))} />
                </label>
                <label>
                  <span className="sr-only">Colourway for image {index + 1}</span>
                  <select className="select" value={image.color || ""} onChange={(event) => edit(rows.map((row) => (row.id === image.id ? { ...row, color: event.target.value || null } : row)))}>
                    <option value="">All colours</option>
                    {colors.map((color) => (
                      <option key={color}>{color}</option>
                    ))}
                    {image.color && !colors.includes(image.color) && <option>{image.color}</option>}
                  </select>
                </label>
              </div>
              <div className="adm-image__actions">
                <button type="button" className="icon-btn" disabled={index === 0} onClick={() => move(index, 0)} aria-label={`Make image ${index + 1} the primary image`} title="Make primary">
                  <Icon name="star" size="sm" />
                </button>
                <button type="button" className="icon-btn" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move image ${index + 1} earlier`} title="Move earlier">
                  <Icon name="arrow-left" size="sm" />
                </button>
                <button type="button" className="icon-btn" disabled={index === rows.length - 1} onClick={() => move(index, index + 1)} aria-label={`Move image ${index + 1} later`} title="Move later">
                  <Icon name="arrow" size="sm" />
                </button>
                <button type="button" className="icon-btn adm-danger" disabled={busy === `img-${image.id}`} onClick={() => void remove(image)} aria-label={`Remove image ${index + 1}`} title="Remove">
                  <Icon name="trash" size="sm" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {dirty && (
        <div className="adm-inline-save">
          <span>Image order or details changed.</span>
          <Button size="sm" loading={busy === "images"} onClick={() => void save()}>
            Save images
          </Button>
        </div>
      )}
      {dialog}
    </Card>
  );
}

/* --------------------------------------------------------------------- page */
export default function ProductEdit() {
  const { id } = useRouteParams();
  const isNew = !id;
  const navigate = useNavigate();
  const product = useApi<AdminProduct>(isNew ? null : `/admin/products/${id}`);
  const categories = useApi<Category[]>("/admin/categories");
  const collections = useApi<Collection[]>("/admin/collections");
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();
  const [form, setForm] = useState<FormState>(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState({ color: "", hex: "#5f6b3a", sizes: "S, M, L, XL", stock: "0" });
  useTitle(`${isNew ? "New product" : product.data?.name || "Product"} · Back office`);

  const loadedId = product.data?.id;
  const loadedAt = product.data?.updated_at;
  useEffect(() => {
    if (product.data) setForm(fromProduct(product.data));
    // Re-seed the form only when a different product, or a freshly saved one, arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedId, loadedAt]);

  const patch = (changes: Partial<FormState>) => setForm((current) => ({ ...current, ...changes }));
  const patchVariant = (key: string, changes: Partial<VariantRow>) =>
    setForm((current) => ({ ...current, variants: current.variants.map((row) => (row.key === key ? { ...row, ...changes } : row)) }));
  const colors = Array.from(new Set(form.variants.map((row) => row.color.trim()).filter(Boolean)));

  function addVariants() {
    const color = bulk.color.trim();
    const sizes = bulk.sizes.split(",").map((size) => size.trim()).filter(Boolean);
    if (!color || !sizes.length) {
      setErrors((current) => ({ ...current, variants: "Enter a colour name and at least one size." }));
      return;
    }
    const existing = new Set(form.variants.map((row) => `${row.color.toLowerCase()}|${row.size.toLowerCase()}`));
    const rows = sizes
      .filter((size) => !existing.has(`${color.toLowerCase()}|${size.toLowerCase()}`))
      .map((size) => ({ key: nextKey(), size, color, color_hex: bulk.hex, sku: "", price: "", stock: bulk.stock || "0", is_active: true }));
    if (!rows.length) {
      setErrors((current) => ({ ...current, variants: "Those size and colour combinations already exist." }));
      return;
    }
    setErrors((current) => ({ ...current, variants: "" }));
    patch({ variants: [...form.variants, ...rows] });
    setBulk((current) => ({ ...current, color: "" }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    const payload = {
      name: form.name,
      slug: form.slug || undefined,
      subtitle: form.subtitle || null,
      description: form.description || null,
      care: form.care || null,
      size_guide: form.size_guide,
      price: toKobo(form.price),
      compare_at_price: form.compare_at_price ? toKobo(form.compare_at_price) : null,
      status: form.status,
      is_featured: form.is_featured,
      category_id: form.category_id ? Number(form.category_id) : null,
      collection_ids: form.collection_ids,
      details: form.details.filter((row) => row.label.trim() && row.value.trim()).map(({ label, value }) => ({ label, value })),
      variants: form.variants.map((row) => ({
        ...(row.id ? { id: row.id } : {}),
        size: row.size,
        color: row.color,
        color_hex: row.color_hex,
        ...(row.sku.trim() ? { sku: row.sku.trim() } : {}),
        price_override: row.price ? toKobo(row.price) : null,
        ...(row.id ? {} : { stock: Number(row.stock) || 0 }),
        is_active: row.is_active,
      })),
    };
    if (!form.price) {
      setErrors({ price: "Enter a price." });
      return;
    }
    const result = await run(
      "save",
      () => (isNew ? api.post<AdminProduct>("/admin/products", payload) : api.put<AdminProduct>(`/admin/products/${id}`, payload)),
      (error) => setErrors(error.fields),
    );
    if (!result) return;
    if (isNew) navigate(`/admin/products/${result.data.id}`, { replace: true });
    else {
      product.setData(result.data);
      setForm(fromProduct(result.data));
    }
  }

  async function remove() {
    const ok = await confirm({
      title: `Delete ${form.name}?`,
      body: "If this product appears on any order it is archived instead, so order history stays intact. Otherwise it is removed for good, with its variants and images.",
      confirmLabel: "Delete product",
    });
    if (!ok) return;
    const result = await run("delete", () => api.delete<{ archived: boolean }>(`/admin/products/${id}`));
    if (result) navigate("/admin/products");
  }

  if (!isNew && product.error) return <ErrorState message={product.error.message} onRetry={product.reload} />;
  if (!isNew && !product.data) return <Loading label="Loading product" />;

  const saved = product.data;
  return (
    <form onSubmit={save} noValidate>
      <PageHead
        title={isNew ? "New product" : saved?.name}
        back={{ to: "/admin/products", label: "Products" }}
        actions={
          <>
            {saved && saved.status === "active" && (
              <Link to={`/products/${saved.slug}`} className="btn btn--ghost btn--sm" target="_blank" rel="noreferrer">
                <Icon name="external" size="sm" /> View in shop
              </Link>
            )}
            <Button type="submit" size="sm" loading={busy === "save"}>
              {isNew ? "Create product" : "Save changes"}
            </Button>
          </>
        }
      >
        {saved ? (
          <>
            <Pill tone={saved.status === "active" ? "good" : saved.status === "draft" ? "warn" : undefined}>{saved.status}</Pill> Last saved {formatDateTime(saved.updated_at)} · {number(saved.sold_count)} sold
          </>
        ) : (
          "Save the product first, then add its photographs."
        )}
      </PageHead>

      {Object.keys(errors).some((key) => errors[key]) && (
        <div className="alert alert--error" role="alert">
          Please fix the highlighted fields. {errors.variants || errors.status || ""}
        </div>
      )}

      <div className="adm-edit">
        <div className="adm-edit__main">
          <Card title="Details">
            <div className="form-grid form-grid--2">
              <Field label="Name" className="span-2" value={form.name} onChange={(event) => patch({ name: event.target.value })} error={errors.name} required maxLength={120} />
              <Field label="Subtitle" optional className="span-2" value={form.subtitle} onChange={(event) => patch({ subtitle: event.target.value })} error={errors.subtitle} maxLength={160} hint="One line under the name, e.g. the fabric or fit." />
              <TextField label="Description" optional className="span-2" rows={6} value={form.description} onChange={(event) => patch({ description: event.target.value })} error={errors.description} />
              <TextField label="Care" optional className="span-2" rows={3} value={form.care} onChange={(event) => patch({ care: event.target.value })} error={errors.care} />
              <Field label="URL slug" optional value={form.slug} onChange={(event) => patch({ slug: event.target.value })} error={errors.slug} hint={isNew ? "Left empty, it is made from the name." : `/products/${form.slug}`} />
              <SelectField label="Size guide" value={form.size_guide} onChange={(event) => patch({ size_guide: event.target.value })}>
                {SIZE_GUIDES.map((guide) => (
                  <option key={guide} value={guide}>
                    {titleCase(guide)}
                  </option>
                ))}
              </SelectField>
            </div>
          </Card>

          <Card title="Specifications" action={<button type="button" className="adm-linkbtn" onClick={() => patch({ details: [...form.details, { key: nextKey(), label: "", value: "" }] })}>+ Add row</button>}>
            {form.details.length === 0 ? (
              <p className="adm-muted">Add rows such as Fabric, Fit or Origin. They appear in the product specifications table.</p>
            ) : (
              <ul className="adm-rows">
                {form.details.map((row, index) => (
                  <li key={row.key} className="adm-rows__row adm-rows__row--spec">
                    <label>
                      <span className="sr-only">Specification {index + 1} label</span>
                      <input className="input" placeholder="Label" value={row.label} maxLength={60} onChange={(event) => patch({ details: form.details.map((d) => (d.key === row.key ? { ...d, label: event.target.value } : d)) })} />
                    </label>
                    <label>
                      <span className="sr-only">Specification {index + 1} value</span>
                      <input className="input" placeholder="Value" value={row.value} maxLength={300} onChange={(event) => patch({ details: form.details.map((d) => (d.key === row.key ? { ...d, value: event.target.value } : d)) })} />
                    </label>
                    <button type="button" className="icon-btn adm-danger" aria-label={`Remove specification ${index + 1}`} onClick={() => patch({ details: form.details.filter((d) => d.key !== row.key) })}>
                      <Icon name="trash" size="sm" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Variants">
            <p className="adm-muted">
              Each size and colour is its own stock-keeping unit. Stock for a new variant is set here once; after that it only changes through{" "}
              <Link to={`/admin/inventory?q=${encodeURIComponent(form.name)}`} className="link">
                inventory adjustments
              </Link>
              , so every movement is recorded.
            </p>
            {errors.variants && <p className="field__error" role="alert">{errors.variants}</p>}

            {form.variants.length > 0 && (
              <ul className="adm-rows adm-variants">
                <li className="adm-variants__head" aria-hidden="true">
                  <span>Colour</span>
                  <span>Size</span>
                  <span>SKU</span>
                  <span>Price override</span>
                  <span>Stock</span>
                  <span>Selling</span>
                  <span />
                </li>
                {form.variants.map((row, index) => (
                  <li key={row.key} className="adm-rows__row adm-variants__row">
                    <label className="adm-variants__color" data-label="Colour">
                      <input type="color" value={row.color_hex} aria-label={`Variant ${index + 1} swatch colour`} onChange={(event) => patchVariant(row.key, { color_hex: event.target.value })} />
                      <input className="input" value={row.color} placeholder="Colour" aria-label={`Variant ${index + 1} colour name`} maxLength={40} onChange={(event) => patchVariant(row.key, { color: event.target.value })} />
                    </label>
                    <label data-label="Size">
                      <input className="input" value={row.size} placeholder="Size" aria-label={`Variant ${index + 1} size`} maxLength={20} onChange={(event) => patchVariant(row.key, { size: event.target.value })} />
                    </label>
                    <label data-label="SKU">
                      <input className="input" value={row.sku} placeholder="Auto" aria-label={`Variant ${index + 1} SKU`} maxLength={64} onChange={(event) => patchVariant(row.key, { sku: event.target.value })} />
                    </label>
                    <label data-label="Price override">
                      <input className="input" inputMode="decimal" value={row.price} placeholder={form.price ? money(toKobo(form.price)) : "Same"} aria-label={`Variant ${index + 1} price override in naira`} onChange={(event) => patchVariant(row.key, { price: event.target.value.replace(/[^0-9.]/g, "") })} />
                    </label>
                    <span data-label="Stock" className="adm-variants__stock">
                      {row.id ? (
                        <>
                          <strong>{number(row.on_hand ?? 0)}</strong>
                          {row.reserved ? <small>{row.reserved} reserved</small> : null}
                        </>
                      ) : (
                        <input className="input" inputMode="numeric" value={row.stock} aria-label={`Variant ${index + 1} opening stock`} onChange={(event) => patchVariant(row.key, { stock: event.target.value.replace(/\D/g, "") })} />
                      )}
                    </span>
                    <span data-label="Selling">
                      <input type="checkbox" className="adm-checkbox" checked={row.is_active} aria-label={`Variant ${index + 1} is on sale`} onChange={(event) => patchVariant(row.key, { is_active: event.target.checked })} />
                    </span>
                    <button type="button" className="icon-btn adm-danger" aria-label={`Remove variant ${row.color} ${row.size}`} title="Remove variant" onClick={() => patch({ variants: form.variants.filter((v) => v.key !== row.key) })}>
                      <Icon name="trash" size="sm" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <fieldset className="adm-bulk">
              <legend>Add a colourway</legend>
              <label className="adm-variants__color">
                <input type="color" value={bulk.hex} aria-label="Swatch colour" onChange={(event) => setBulk({ ...bulk, hex: event.target.value })} />
                <input className="input" placeholder="Colour name, e.g. Moss" value={bulk.color} aria-label="Colour name" onChange={(event) => setBulk({ ...bulk, color: event.target.value })} />
              </label>
              <label>
                <span className="sr-only">Sizes, separated by commas</span>
                <input className="input" placeholder="Sizes: S, M, L" value={bulk.sizes} onChange={(event) => setBulk({ ...bulk, sizes: event.target.value })} />
              </label>
              <label className="adm-bulk__stock">
                <span>Stock each</span>
                <input className="input" inputMode="numeric" value={bulk.stock} onChange={(event) => setBulk({ ...bulk, stock: event.target.value.replace(/\D/g, "") })} />
              </label>
              <Button type="button" variant="ghost" size="sm" onClick={addVariants}>
                <Icon name="plus" size="sm" /> Add variants
              </Button>
            </fieldset>
          </Card>

          {saved ? (
            <Images product={saved} colors={colors} onChange={(images) => product.setData({ ...saved, images })} />
          ) : (
            <Card title="Images">
              <p className="adm-muted">Create the product to start uploading photographs.</p>
            </Card>
          )}
        </div>

        <aside className="adm-edit__side">
          <Card title="Visibility">
            <SelectField label="Status" value={form.status} onChange={(event) => patch({ status: event.target.value })} error={errors.status} hint="Only active products appear in the shop. Publishing needs at least one selling variant.">
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </SelectField>
            <Toggle label="Featured" hint="Shown in staff picks on the homepage." checked={form.is_featured} onChange={(value) => patch({ is_featured: value })} />
          </Card>

          <Card title="Pricing">
            <MoneyField label="Price" value={form.price} onChange={(value) => patch({ price: value })} error={errors.price} required />
            <MoneyField label="Compare-at price" optional value={form.compare_at_price} onChange={(value) => patch({ compare_at_price: value })} error={errors.compare_at_price} hint="Set higher than the price to show the product as on sale." />
          </Card>

          <Card title="Organisation">
            <SelectField label="Category" value={form.category_id} onChange={(event) => patch({ category_id: event.target.value })} error={errors.category_id}>
              <option value="">No category</option>
              {(categories.data || []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </SelectField>
            <fieldset className="adm-checks">
              <legend className="field__label">Collections</legend>
              {(collections.data || []).map((collection) => (
                <label key={collection.id} className="check">
                  <input
                    type="checkbox"
                    checked={form.collection_ids.includes(collection.id)}
                    onChange={(event) => patch({ collection_ids: event.target.checked ? [...form.collection_ids, collection.id] : form.collection_ids.filter((c) => c !== collection.id) })}
                  />
                  <span>{collection.name}</span>
                </label>
              ))}
              {collections.data?.length === 0 && <p className="adm-muted">No collections yet.</p>}
            </fieldset>
          </Card>

          {!isNew && (
            <Card title="Danger zone">
              <p className="adm-muted">Removes the product from the shop. Products with order history are archived, never erased.</p>
              <Button type="button" variant="danger" size="sm" loading={busy === "delete"} onClick={() => void remove()}>
                Delete product
              </Button>
            </Card>
          )}
        </aside>
      </div>

      <div className="adm-savebar">
        <Link to="/admin/products" className="btn btn--ghost btn--sm">
          Cancel
        </Link>
        <Button type="submit" size="sm" loading={busy === "save"}>
          {isNew ? "Create product" : "Save changes"}
        </Button>
      </div>
      {dialog}
    </form>
  );
}
