import { useState, type FormEvent } from "react";
import { Icon } from "../../components/Icon";
import { Button, Empty, ErrorState, Field, Modal, TextField } from "../../components/ui";
import { api } from "../../lib/api";
import { plural } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { Collection } from "../../lib/types";
import { Card, DataTable, ImageField, PageHead, Pill, Thumb, Toggle, useAction, useConfirm, type Column } from "../ui";

type Kind = "categories" | "collections";
type Item = Collection; // categories simply lack tagline / is_featured

interface FormState {
  id?: number;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  image_url: string;
  position: string;
  is_active: boolean;
  is_featured: boolean;
}

const COPY = {
  categories: { title: "Categories", one: "category", intro: "Product types shoppers browse by. They drive the Shop menu and the category pages.", path: "/shop/" },
  collections: { title: "Collections", one: "collection", intro: "Curated edits and campaigns. Featured collections appear on the homepage.", path: "/collections/" },
};

const empty: FormState = { name: "", slug: "", tagline: "", description: "", image_url: "", position: "0", is_active: true, is_featured: false };

export default function Taxonomy({ kind }: { kind: Kind }) {
  const copy = COPY[kind];
  useTitle(`${copy.title} · Back office`);
  const list = useApi<Item[]>(`/admin/${kind}`);
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const patch = (changes: Partial<FormState>) => setForm((current) => (current ? { ...current, ...changes } : current));

  function open(item?: Item) {
    setErrors({});
    setForm(
      item
        ? {
            id: item.id,
            name: item.name,
            slug: item.slug,
            tagline: item.tagline || "",
            description: item.description || "",
            image_url: item.image_url || "",
            position: String(item.position),
            is_active: item.is_active,
            is_featured: Boolean(item.is_featured),
          }
        : { ...empty, position: String((list.data?.length || 0) + 1) },
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const payload: Record<string, unknown> = {
      name: form.name,
      slug: form.slug || undefined,
      description: form.description || null,
      image_url: form.image_url || null,
      position: Number(form.position) || 0,
      is_active: form.is_active,
    };
    if (kind === "collections") {
      payload.tagline = form.tagline || null;
      payload.is_featured = form.is_featured;
    }
    const result = await run("save", () => (form.id ? api.put<Item>(`/admin/${kind}/${form.id}`, payload) : api.post<Item>(`/admin/${kind}`, payload)), (error) => setErrors(error.fields));
    if (result) {
      setForm(null);
      list.reload();
    }
  }

  async function remove(item: Item) {
    const ok = await confirm({
      title: `Delete ${item.name}?`,
      body: `Its ${plural(item.product_count || 0, "product")} stay in the catalogue; they are simply no longer linked to this ${copy.one}.`,
      confirmLabel: `Delete ${copy.one}`,
    });
    if (!ok) return;
    const result = await run(`del-${item.id}`, () => api.delete<null>(`/admin/${kind}/${item.id}`));
    if (result) list.reload();
  }

  const columns: Column<Item>[] = [
    {
      header: "Name",
      primary: true,
      cell: (item) => (
        <span className="adm-cellmedia">
          <Thumb src={item.image_url} />
          <span>
            <button type="button" className="adm-strong adm-textbtn" onClick={() => open(item)}>
              {item.name}
            </button>
            <small>
              {copy.path}
              {item.slug}
            </small>
          </span>
        </span>
      ),
    },
    ...(kind === "collections" ? [{ header: "Tagline", cell: (item: Item) => item.tagline || "—" }] : []),
    { header: "Products", align: "right" as const, cell: (item) => item.product_count ?? 0 },
    { header: "Order", align: "right" as const, cell: (item) => item.position },
    {
      header: "Status",
      cell: (item) => (
        <span className="adm-pills">
          <Pill tone={item.is_active ? "good" : undefined}>{item.is_active ? "Visible" : "Hidden"}</Pill>
          {item.is_featured && <Pill tone="clay">Featured</Pill>}
        </span>
      ),
    },
    {
      header: "Actions",
      bare: true,
      align: "right" as const,
      cell: (item) => (
        <span className="adm-rowactions">
          <button type="button" className="adm-linkbtn" onClick={() => open(item)}>
            Edit
          </button>
          <button type="button" className="adm-linkbtn adm-linkbtn--danger" disabled={busy === `del-${item.id}`} onClick={() => void remove(item)}>
            Delete
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHead
        title={copy.title}
        kicker="Catalogue"
        actions={
          <Button size="sm" onClick={() => open()}>
            <Icon name="plus" size="sm" /> New {copy.one}
          </Button>
        }
      >
        {copy.intro}
      </PageHead>

      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <Card flush>
          <DataTable
            caption={copy.title}
            columns={columns}
            rows={list.data}
            rowKey={(item) => item.id}
            loading={list.loading}
            dim={(item) => !item.is_active}
            empty={<Empty title={`No ${kind} yet`}>Create the first one to organise the catalogue.</Empty>}
          />
        </Card>
      )}

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? `Edit ${copy.one}` : `New ${copy.one}`}
        width={620}
        footer={
          <div className="adm-modal-actions">
            <Button variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button type="submit" form="taxonomy-form" loading={busy === "save"}>
              Save {copy.one}
            </Button>
          </div>
        }
      >
        {form && (
          <form id="taxonomy-form" className="form-grid form-grid--2" onSubmit={save} noValidate>
            <Field label="Name" className="span-2" value={form.name} onChange={(event) => patch({ name: event.target.value })} error={errors.name} required maxLength={80} data-autofocus />
            {kind === "collections" && <Field label="Tagline" optional className="span-2" value={form.tagline} onChange={(event) => patch({ tagline: event.target.value })} error={errors.tagline} maxLength={160} />}
            <TextField label="Description" optional className="span-2" rows={3} value={form.description} onChange={(event) => patch({ description: event.target.value })} error={errors.description} />
            <div className="span-2">
              <ImageField label="Image" value={form.image_url} onChange={(url) => patch({ image_url: url })} error={errors.image_url} />
            </div>
            <Field label="URL slug" optional value={form.slug} onChange={(event) => patch({ slug: event.target.value })} error={errors.slug} hint="Left empty, it is made from the name." />
            <Field label="Display order" type="number" min={0} value={form.position} onChange={(event) => patch({ position: event.target.value })} error={errors.position} hint="Lower numbers come first." />
            <Toggle label="Visible in the shop" checked={form.is_active} onChange={(value) => patch({ is_active: value })} />
            {kind === "collections" && <Toggle label="Featured on the homepage" checked={form.is_featured} onChange={(value) => patch({ is_featured: value })} />}
          </form>
        )}
      </Modal>
      {dialog}
    </>
  );
}
