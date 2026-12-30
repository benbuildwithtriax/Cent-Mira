import { useState, type FormEvent } from "react";
import { Icon } from "../../components/Icon";
import { Button, Empty, ErrorState, Field, Modal, SelectField } from "../../components/ui";
import { api } from "../../lib/api";
import { formatDate, fromKobo, money, toKobo } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { Coupon } from "../types";
import { Card, DataTable, MoneyField, PageHead, Pill, Toggle, fromLocalInput, number, toLocalInput, useAction, useConfirm, type Column } from "../ui";

interface FormState {
  id?: number;
  code: string;
  description: string;
  type: Coupon["type"];
  value: string;
  min_subtotal: string;
  max_discount: string;
  usage_limit: string;
  once_per_customer: boolean;
  is_active: boolean;
  starts_at: string;
  ends_at: string;
}

const empty: FormState = { code: "", description: "", type: "percent", value: "10", min_subtotal: "", max_discount: "", usage_limit: "", once_per_customer: false, is_active: true, starts_at: "", ends_at: "" };

function describe(coupon: Coupon): string {
  if (coupon.type === "percent") return `${coupon.value}% off${coupon.max_discount ? `, up to ${money(coupon.max_discount)}` : ""}`;
  if (coupon.type === "fixed") return `${money(coupon.value)} off`;
  return "Free delivery";
}

function state(coupon: Coupon): { label: string; tone?: "good" | "warn" | "bad" } {
  const now = Date.now();
  if (!coupon.is_active) return { label: "Switched off" };
  if (coupon.ends_at && new Date(coupon.ends_at).getTime() < now) return { label: "Expired", tone: "bad" };
  if (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) return { label: "Scheduled", tone: "warn" };
  if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) return { label: "Used up", tone: "bad" };
  return { label: "Live", tone: "good" };
}

export default function Coupons() {
  useTitle("Coupons · Back office");
  const list = useApi<Coupon[]>("/admin/coupons");
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const patch = (changes: Partial<FormState>) => setForm((current) => (current ? { ...current, ...changes } : current));

  function open(coupon?: Coupon) {
    setErrors({});
    setForm(
      coupon
        ? {
            id: coupon.id,
            code: coupon.code,
            description: coupon.description || "",
            type: coupon.type,
            value: coupon.type === "fixed" ? fromKobo(coupon.value) : String(coupon.value || ""),
            min_subtotal: coupon.min_subtotal ? fromKobo(coupon.min_subtotal) : "",
            max_discount: coupon.max_discount ? fromKobo(coupon.max_discount) : "",
            usage_limit: coupon.usage_limit ? String(coupon.usage_limit) : "",
            once_per_customer: coupon.once_per_customer,
            is_active: coupon.is_active,
            starts_at: toLocalInput(coupon.starts_at),
            ends_at: toLocalInput(coupon.ends_at),
          }
        : empty,
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const payload = {
      code: form.code,
      description: form.description || null,
      type: form.type,
      value: form.type === "fixed" ? toKobo(form.value) : form.type === "percent" ? Number(form.value) || 0 : 0,
      min_subtotal: form.min_subtotal ? toKobo(form.min_subtotal) : 0,
      max_discount: form.type === "percent" && form.max_discount ? toKobo(form.max_discount) : null,
      usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
      once_per_customer: form.once_per_customer,
      is_active: form.is_active,
      starts_at: fromLocalInput(form.starts_at),
      ends_at: fromLocalInput(form.ends_at),
    };
    const result = await run("save", () => (form.id ? api.put<Coupon>(`/admin/coupons/${form.id}`, payload) : api.post<Coupon>("/admin/coupons", payload)), (error) => setErrors(error.fields));
    if (result) {
      setForm(null);
      list.reload();
    }
  }

  async function remove(coupon: Coupon) {
    const ok = await confirm({ title: `Delete ${coupon.code}?`, body: "Shoppers will no longer be able to use this code. Orders that already used it keep their discount.", confirmLabel: "Delete coupon" });
    if (!ok) return;
    const result = await run(`del-${coupon.id}`, () => api.delete<null>(`/admin/coupons/${coupon.id}`));
    if (result) list.reload();
  }

  const columns: Column<Coupon>[] = [
    {
      header: "Code",
      primary: true,
      cell: (coupon) => (
        <>
          <button type="button" className="adm-code adm-textbtn" onClick={() => open(coupon)}>
            {coupon.code}
          </button>
          {coupon.description && <small>{coupon.description}</small>}
        </>
      ),
    },
    { header: "Discount", cell: (coupon) => describe(coupon) },
    { header: "Minimum spend", align: "right", cell: (coupon) => (coupon.min_subtotal ? money(coupon.min_subtotal) : "None") },
    {
      header: "Used",
      align: "right",
      cell: (coupon) => (
        <>
          {number(coupon.used_count)}
          {coupon.usage_limit ? ` / ${number(coupon.usage_limit)}` : ""}
          {coupon.once_per_customer && <small>Once per customer</small>}
        </>
      ),
    },
    {
      header: "Runs",
      cell: (coupon) => (coupon.starts_at || coupon.ends_at ? `${coupon.starts_at ? formatDate(coupon.starts_at) : "Now"} → ${coupon.ends_at ? formatDate(coupon.ends_at) : "no end"}` : "Always"),
    },
    {
      header: "Status",
      cell: (coupon) => {
        const s = state(coupon);
        return <Pill tone={s.tone}>{s.label}</Pill>;
      },
    },
    {
      header: "Actions",
      bare: true,
      align: "right",
      cell: (coupon) => (
        <span className="adm-rowactions">
          <button type="button" className="adm-linkbtn" onClick={() => open(coupon)}>
            Edit
          </button>
          <button type="button" className="adm-linkbtn adm-linkbtn--danger" disabled={busy === `del-${coupon.id}`} onClick={() => void remove(coupon)}>
            Delete
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHead
        title="Coupons"
        kicker="Marketing"
        actions={
          <Button size="sm" onClick={() => open()}>
            <Icon name="plus" size="sm" /> New coupon
          </Button>
        }
      >
        Discount codes shoppers enter in the bag or at checkout.
      </PageHead>

      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <Card flush>
          <DataTable caption="Coupons" columns={columns} rows={list.data} rowKey={(coupon) => coupon.id} loading={list.loading} dim={(coupon) => !coupon.is_active} empty={<Empty title="No coupons yet">Create a code to run your first promotion.</Empty>} />
        </Card>
      )}

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit coupon" : "New coupon"}
        width={640}
        footer={
          <div className="adm-modal-actions">
            <Button variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button type="submit" form="coupon-form" loading={busy === "save"}>
              Save coupon
            </Button>
          </div>
        }
      >
        {form && (
          <form id="coupon-form" className="form-grid form-grid--2" onSubmit={save} noValidate>
            <Field label="Code" value={form.code} onChange={(event) => patch({ code: event.target.value.toUpperCase() })} error={errors.code} required maxLength={40} hint="Letters, numbers, - and _." data-autofocus />
            <SelectField label="Type" value={form.type} onChange={(event) => patch({ type: event.target.value as Coupon["type"] })} error={errors.type}>
              <option value="percent">Percentage off</option>
              <option value="fixed">Fixed amount off</option>
              <option value="free_shipping">Free delivery</option>
            </SelectField>
            <Field label="Description" optional className="span-2" value={form.description} onChange={(event) => patch({ description: event.target.value })} error={errors.description} maxLength={200} hint="Shown to the shopper when the code is applied." />
            {form.type === "percent" && (
              <>
                <Field label="Percent off" inputMode="numeric" value={form.value} onChange={(event) => patch({ value: event.target.value.replace(/\D/g, "") })} error={errors.value} hint="1 to 100." />
                <MoneyField label="Maximum discount" optional value={form.max_discount} onChange={(value) => patch({ max_discount: value })} error={errors.max_discount} />
              </>
            )}
            {form.type === "fixed" && <MoneyField label="Amount off" value={form.value} onChange={(value) => patch({ value })} error={errors.value} />}
            <MoneyField label="Minimum spend" optional value={form.min_subtotal} onChange={(value) => patch({ min_subtotal: value })} error={errors.min_subtotal} />
            <Field label="Total uses allowed" optional inputMode="numeric" value={form.usage_limit} onChange={(event) => patch({ usage_limit: event.target.value.replace(/\D/g, "") })} error={errors.usage_limit} hint="Leave empty for unlimited." />
            <Field label="Starts" optional type="datetime-local" value={form.starts_at} onChange={(event) => patch({ starts_at: event.target.value })} error={errors.starts_at} />
            <Field label="Ends" optional type="datetime-local" value={form.ends_at} onChange={(event) => patch({ ends_at: event.target.value })} error={errors.ends_at} />
            <Toggle label="One use per customer" hint="Requires the shopper to be signed in." checked={form.once_per_customer} onChange={(value) => patch({ once_per_customer: value })} />
            <Toggle label="Active" checked={form.is_active} onChange={(value) => patch({ is_active: value })} />
          </form>
        )}
      </Modal>
      {dialog}
    </>
  );
}
