import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorState, Field, Loading } from "../../components/ui";
import { useSite } from "../../context/site";
import { api } from "../../lib/api";
import { fromKobo, toKobo } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { StoreSettings } from "../../lib/types";
import type { AllSettings } from "../types";
import { Card, MoneyField, PageHead, StatePicker, Toggle, useAction } from "../ui";

interface FormState extends Omit<StoreSettings, "free_shipping_threshold"> {
  free_shipping_threshold: string;
}

const toForm = (store: StoreSettings): FormState => ({ ...store, free_shipping_threshold: store.free_shipping_threshold ? fromKobo(store.free_shipping_threshold) : "" });

export default function Settings() {
  useTitle("Store settings · Back office");
  const { site } = useSite();
  const settings = useApi<AllSettings>("/admin/settings");
  const saved = settings.data?.store;
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, busy } = useAction();
  useEffect(() => {
    if (saved) setForm(toForm(saved));
  }, [saved]);

  if (settings.error && !settings.data) return <ErrorState message={settings.error.message} onRetry={settings.reload} />;
  if (!form || !saved) return <Loading label="Loading settings" />;

  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(saved));
  const patch = (changes: Partial<FormState>) => setForm({ ...form, ...changes });

  async function save(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    const payload = { ...form, free_shipping_threshold: form!.free_shipping_threshold ? toKobo(form!.free_shipping_threshold) : 0 };
    const result = await run("save", () => api.put<StoreSettings>("/admin/settings/store", payload), (error) => setErrors(error.fields));
    if (result && settings.data) settings.setData({ ...settings.data, store: result.data });
  }

  return (
    <form onSubmit={save} noValidate>
      <PageHead
        title="Store settings"
        kicker="Store"
        actions={
          <Button type="submit" size="sm" loading={busy === "save"} disabled={!dirty}>
            Save settings
          </Button>
        }
      >
        Contact details, the free-delivery threshold and pay-on-delivery rules.
      </PageHead>

      <div className="adm-grid adm-grid--2">
        <Card title="Contact">
          <Field label="Store name" value={form.name} maxLength={60} error={errors.name} required onChange={(event) => patch({ name: event.target.value })} />
          <Field label="Support email" type="email" value={form.support_email} error={errors.support_email} onChange={(event) => patch({ support_email: event.target.value })} />
          <Field label="Support phone" optional value={form.support_phone} maxLength={30} error={errors.support_phone} onChange={(event) => patch({ support_phone: event.target.value })} />
          <Field label="Instagram link" optional value={form.instagram} maxLength={200} error={errors.instagram} onChange={(event) => patch({ instagram: event.target.value })} />
        </Card>

        <Card title="Delivery and payment">
          <MoneyField label="Free delivery on orders over" optional value={form.free_shipping_threshold} error={errors.free_shipping_threshold} hint="Leave empty to switch free delivery off." onChange={(value) => patch({ free_shipping_threshold: value })} />
          <Toggle label="Offer pay on delivery" hint="Shoppers pay the courier in cash or by transfer; staff record the payment on the order." checked={form.pay_on_delivery_enabled} onChange={(value) => patch({ pay_on_delivery_enabled: value })} />
          {form.pay_on_delivery_enabled && (
            <>
              <StatePicker label="States where pay on delivery is offered" states={site.states} value={form.pay_on_delivery_states} onChange={(states) => patch({ pay_on_delivery_states: states })} emptyLabel="None selected" />
              {errors.pay_on_delivery_states && <p className="field__error">{errors.pay_on_delivery_states}</p>}
            </>
          )}
          <p className="adm-muted">
            Online payments are processed by <strong>{site.payment_provider === "mock" ? "the built-in sandbox (development only)" : "Paystack"}</strong>. The provider and its keys are set in the server environment, not here.
          </p>
        </Card>
      </div>
    </form>
  );
}
