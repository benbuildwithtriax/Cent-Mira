import { useState, type FormEvent } from "react";
import { Icon } from "../../components/Icon";
import { AddressFields, EMPTY_ADDRESS, type AddressValues } from "../../components/shopping/AddressFields";
import { Button, Empty, ErrorState, Field, Loading, Modal } from "../../components/ui";
import { useAuth } from "../../context/auth";
import { useSite } from "../../context/site";
import { useToast } from "../../context/toast";
import { api, ApiError } from "../../lib/api";
import { useApi, useTitle } from "../../lib/hooks";
import type { Address } from "../../lib/types";

const MAX_ADDRESSES = 10;

interface Draft {
  id: number | null;
  label: string;
  values: AddressValues;
  is_default: boolean;
}

export default function Addresses() {
  useTitle("Your addresses");
  const { user } = useAuth();
  const { site } = useSite();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useApi<Address[]>("/account/addresses");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<Address | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  if (loading && !data) return <Loading label="Loading your addresses" />;
  if (error || !data) return <ErrorState message={error?.message} onRetry={reload} />;

  function open(address?: Address) {
    setErrors({});
    setProblem(null);
    setDraft(
      address
        ? {
            id: address.id,
            label: address.label,
            is_default: address.is_default,
            values: {
              full_name: address.full_name,
              phone: address.phone,
              line1: address.line1,
              line2: address.line2 || "",
              city: address.city,
              state: address.state,
            },
          }
        : {
            id: null,
            label: data && data.length ? "Other" : "Home",
            is_default: !data || data.length === 0,
            values: { ...EMPTY_ADDRESS, full_name: user?.name || "", phone: user?.phone || "" },
          },
    );
  }

  async function refreshList() {
    const result = await api.get<Address[]>("/account/addresses");
    setData(result.data);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const values = draft.values;
    const found: Record<string, string> = {};
    if (values.full_name.trim().length < 2) found.full_name = "Enter a full name.";
    if (!values.phone.trim()) found.phone = "Enter a phone number.";
    if (values.line1.trim().length < 3) found.line1 = "Enter a street address.";
    if (!values.city.trim()) found.city = "Enter a city or town.";
    if (!values.state) found.state = "Choose a state.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;

    setSaving(true);
    const body = {
      label: draft.label.trim() || "Home",
      full_name: values.full_name.trim(),
      phone: values.phone.trim(),
      line1: values.line1.trim(),
      line2: values.line2.trim() || null,
      city: values.city.trim(),
      state: values.state,
      is_default: draft.is_default,
    };
    try {
      const result = draft.id
        ? await api.put<Address>(`/account/addresses/${draft.id}`, body)
        : await api.post<Address>("/account/addresses", body);
      await refreshList();
      toast.success(result.message || "Address saved.");
      setDraft(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setProblem(err.message);
      } else {
        setProblem("Something went wrong. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function makeDefault(address: Address) {
    setBusyId(address.id);
    try {
      await api.put<Address>(`/account/addresses/${address.id}`, { ...address, is_default: true });
      await refreshList();
      toast.success(`${address.label} is now your default address.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update that address.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove() {
    if (!removing) return;
    setBusyId(removing.id);
    try {
      await api.delete(`/account/addresses/${removing.id}`);
      await refreshList();
      toast.success("Address removed.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not remove that address.");
    } finally {
      setBusyId(null);
      setRemoving(null);
    }
  }

  const full = data.length >= MAX_ADDRESSES;
  return (
    <section aria-labelledby="acct-addresses">
      <div className="acct-section__head">
        <h2 className="display display--s" id="acct-addresses">
          Addresses
        </h2>
        {data.length > 0 && (
          <Button size="sm" onClick={() => open()} disabled={full} title={full ? `You can save up to ${MAX_ADDRESSES} addresses.` : undefined}>
            <Icon name="plus" size="sm" /> Add address
          </Button>
        )}
      </div>

      {data.length === 0 ? (
        <Empty title="No saved addresses" action={<Button onClick={() => open()}>Add an address</Button>}>
          Save where you live or work and checkout takes seconds.
        </Empty>
      ) : (
        <ul className="acct-addresses">
          {data.map((address) => (
            <li key={address.id} className={`acct-addr ${address.is_default ? "is-default" : ""} ${busyId === address.id ? "is-busy" : ""}`}>
              <p className="acct-addr__label">
                <span className="label">{address.label}</span>
                {address.is_default && <span className="pill pill--good">Default</span>}
              </p>
              <address className="acct-address">
                <strong>{address.full_name}</strong>
                <br />
                {address.line1}
                {address.line2 && (
                  <>
                    <br />
                    {address.line2}
                  </>
                )}
                <br />
                {address.city}, {address.state}
                <br />
                {address.phone}
              </address>
              <div className="acct-addr__actions">
                <button type="button" className="link" onClick={() => open(address)}>
                  Edit<span className="sr-only"> {address.label} address</span>
                </button>
                {!address.is_default && (
                  <button type="button" className="link" onClick={() => void makeDefault(address)} disabled={busyId !== null}>
                    Make default
                  </button>
                )}
                <button type="button" className="link acct-addr__remove" onClick={() => setRemoving(address)}>
                  Remove<span className="sr-only"> {address.label} address</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={draft !== null} onClose={() => !saving && setDraft(null)} title={draft?.id ? "Edit address" : "New address"} width={620}>
        {draft && (
          <form onSubmit={save} noValidate>
            {problem && (
              <p className="alert alert--error" role="alert" style={{ marginBottom: "1rem" }}>
                {problem}
              </p>
            )}
            <Field
              label="Label"
              hint="For example Home, Work, Mum's place."
              value={draft.label}
              error={errors.label}
              maxLength={40}
              onChange={(event) => setDraft({ ...draft, label: event.target.value })}
              style={{ marginBottom: 0 }}
              data-autofocus
            />
            <div style={{ marginTop: "1rem" }}>
              <AddressFields
                idPrefix="addr"
                values={draft.values}
                errors={errors}
                states={site.states}
                onChange={(key, value) => {
                  setDraft({ ...draft, values: { ...draft.values, [key]: value } });
                  if (errors[key]) setErrors((current) => ({ ...current, [key]: "" }));
                }}
              />
            </div>
            <label className="check" style={{ marginTop: "1.1rem" }}>
              <input type="checkbox" checked={draft.is_default} onChange={(event) => setDraft({ ...draft, is_default: event.target.checked })} />
              <span>Use as my default delivery address</span>
            </label>
            <div className="cluster" style={{ justifyContent: "flex-end", marginTop: "1.5rem" }}>
              <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save address
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={removing !== null}
        onClose={() => busyId === null && setRemoving(null)}
        title="Remove this address?"
        width={440}
        footer={
          <div className="cluster" style={{ justifyContent: "flex-end" }}>
            <Button variant="ghost" onClick={() => setRemoving(null)} disabled={busyId !== null}>
              Keep it
            </Button>
            <Button variant="danger" loading={busyId !== null} onClick={() => void remove()}>
              Remove
            </Button>
          </div>
        }
      >
        {removing && (
          <p>
            {removing.label}: {removing.line1}, {removing.city}. Past orders keep their delivery details.
          </p>
        )}
      </Modal>
    </section>
  );
}
