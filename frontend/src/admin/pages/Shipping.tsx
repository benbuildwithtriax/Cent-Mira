import { useState, type FormEvent } from "react";
import { Icon } from "../../components/Icon";
import { Button, Empty, ErrorState, Field, Modal } from "../../components/ui";
import { useSite } from "../../context/site";
import { api } from "../../lib/api";
import { fromKobo, money, toKobo } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { ShippingMethod } from "../../lib/types";
import { Card, DataTable, MoneyField, PageHead, Pill, StatePicker, Toggle, useAction, useConfirm, type Column } from "../ui";

interface FormState {
  id?: number;
  name: string;
  description: string;
  eta: string;
  price: string;
  states: string[];
  free_shipping_eligible: boolean;
  is_pickup: boolean;
  is_active: boolean;
  position: string;
}

const empty: FormState = { name: "", description: "", eta: "", price: "0", states: [], free_shipping_eligible: true, is_pickup: false, is_active: true, position: "0" };

export default function Shipping() {
  useTitle("Delivery options · Back office");
  const { site } = useSite();
  const list = useApi<ShippingMethod[]>("/admin/shipping-methods");
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const patch = (changes: Partial<FormState>) => setForm((current) => (current ? { ...current, ...changes } : current));

  function open(method?: ShippingMethod) {
    setErrors({});
    setForm(
      method
        ? { id: method.id, name: method.name, description: method.description || "", eta: method.eta || "", price: fromKobo(method.price), states: method.states, free_shipping_eligible: method.free_shipping_eligible, is_pickup: method.is_pickup, is_active: method.is_active, position: String(method.position) }
        : { ...empty, position: String((list.data?.length || 0) + 1) },
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const payload = {
      name: form.name,
      description: form.description || null,
      eta: form.eta || null,
      price: toKobo(form.price || "0"),
      states: form.states,
      free_shipping_eligible: form.free_shipping_eligible,
      is_pickup: form.is_pickup,
      is_active: form.is_active,
      position: Number(form.position) || 0,
    };
    const result = await run("save", () => (form.id ? api.put<ShippingMethod>(`/admin/shipping-methods/${form.id}`, payload) : api.post<ShippingMethod>("/admin/shipping-methods", payload)), (error) => setErrors(error.fields));
    if (result) {
      setForm(null);
      list.reload();
    }
  }

  async function remove(method: ShippingMethod) {
    const ok = await confirm({ title: `Delete ${method.name}?`, body: "Shoppers will no longer see this option at checkout. Existing orders keep the delivery details they were placed with.", confirmLabel: "Delete option" });
    if (!ok) return;
    const result = await run(`del-${method.id}`, () => api.delete<null>(`/admin/shipping-methods/${method.id}`));
    if (result) list.reload();
  }

  const columns: Column<ShippingMethod>[] = [
    {
      header: "Option",
      primary: true,
      cell: (method) => (
        <>
          <button type="button" className="adm-strong adm-textbtn" onClick={() => open(method)}>
            {method.name}
          </button>
          {method.description && <small>{method.description}</small>}
        </>
      ),
    },
    { header: "Estimate", cell: (method) => method.eta || "—" },
    { header: "Serves", cell: (method) => (method.states.length === 0 ? "Nationwide" : method.states.length <= 3 ? method.states.join(", ") : `${method.states.length} states`) },
    { header: "Price", align: "right", cell: (method) => (method.price ? money(method.price) : "Free") },
    {
      header: "Rules",
      cell: (method) => (
        <span className="adm-pills">
          <Pill tone={method.is_active ? "good" : undefined}>{method.is_active ? "Offered" : "Hidden"}</Pill>
          {method.is_pickup && <Pill tone="clay">Pickup</Pill>}
          {method.free_shipping_eligible && <Pill>Free over threshold</Pill>}
        </span>
      ),
    },
    {
      header: "Actions",
      bare: true,
      align: "right",
      cell: (method) => (
        <span className="adm-rowactions">
          <button type="button" className="adm-linkbtn" onClick={() => open(method)}>
            Edit
          </button>
          <button type="button" className="adm-linkbtn adm-linkbtn--danger" disabled={busy === `del-${method.id}`} onClick={() => void remove(method)}>
            Delete
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHead
        title="Delivery options"
        kicker="Store"
        actions={
          <Button size="sm" onClick={() => open()}>
            <Icon name="plus" size="sm" /> New option
          </Button>
        }
      >
        What shoppers can choose at checkout, by destination state.
      </PageHead>

      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <Card flush>
          <DataTable caption="Delivery options" columns={columns} rows={list.data} rowKey={(method) => method.id} loading={list.loading} dim={(method) => !method.is_active} empty={<Empty title="No delivery options">Checkout needs at least one. Add one now.</Empty>} />
        </Card>
      )}

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit delivery option" : "New delivery option"}
        width={680}
        footer={
          <div className="adm-modal-actions">
            <Button variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button type="submit" form="shipping-form" loading={busy === "save"}>
              Save option
            </Button>
          </div>
        }
      >
        {form && (
          <form id="shipping-form" className="form-grid form-grid--2" onSubmit={save} noValidate>
            <Field label="Name" value={form.name} onChange={(event) => patch({ name: event.target.value })} error={errors.name} required maxLength={80} data-autofocus />
            <Field label="Delivery estimate" optional value={form.eta} onChange={(event) => patch({ eta: event.target.value })} error={errors.eta} maxLength={80} hint="e.g. 1–2 working days" />
            <Field label="Description" optional className="span-2" value={form.description} onChange={(event) => patch({ description: event.target.value })} error={errors.description} maxLength={200} />
            <MoneyField label="Price" value={form.price} onChange={(value) => patch({ price: value })} error={errors.price} hint="0 for free." />
            <Field label="Display order" type="number" min={0} value={form.position} onChange={(event) => patch({ position: event.target.value })} error={errors.position} />
            <div className="span-2">
              <StatePicker label="States served" states={site.states} value={form.states} onChange={(states) => patch({ states })} emptyLabel="Nationwide" />
              {errors.states && <p className="field__error">{errors.states}</p>}
            </div>
            <Toggle label="Free above the free-delivery threshold" checked={form.free_shipping_eligible} onChange={(value) => patch({ free_shipping_eligible: value })} />
            <Toggle label="Pickup (no courier)" checked={form.is_pickup} onChange={(value) => patch({ is_pickup: value })} />
            <Toggle label="Offered at checkout" checked={form.is_active} onChange={(value) => patch({ is_active: value })} />
          </form>
        )}
      </Modal>
      {dialog}
    </>
  );
}
