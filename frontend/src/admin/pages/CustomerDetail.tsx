import { useParams as useRouteParams } from "react-router-dom";
import { Button, ErrorState, Loading } from "../../components/ui";
import { useAuth } from "../../context/auth";
import { api } from "../../lib/api";
import { formatDate, formatDateTime, money } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import { StatTile } from "../charts";
import type { CustomerDetail as Customer } from "../types";
import { Card, DataTable, PageHead, Pill, number, useAction, useConfirm } from "../ui";
import { orderColumns } from "./Orders";

export default function CustomerDetail() {
  const { id } = useRouteParams();
  const { user: me } = useAuth();
  const resource = useApi<Customer>(`/admin/customers/${id}`);
  const customer = resource.data;
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();
  useTitle(`${customer?.name || "Customer"} · Back office`);

  if (resource.error && !customer) return <ErrorState message={resource.error.message} onRetry={resource.reload} />;
  if (!customer) return <Loading label="Loading customer" />;

  const isSelf = me?.id === customer.id;

  async function update(key: string, changes: { is_active?: boolean; role?: string }, prompt: { title: string; body: string; confirmLabel: string; danger?: boolean }) {
    if (!(await confirm(prompt))) return;
    const result = await run(key, () => api.patch<Customer>(`/admin/customers/${customer!.id}`, changes));
    if (result) resource.setData(result.data);
  }

  return (
    <>
      <PageHead title={customer.name} back={{ to: "/admin/customers", label: "Customers" }}>
        <span className="adm-pills">
          <Pill tone={customer.role === "admin" ? "dark" : undefined}>{customer.role === "admin" ? "Admin" : "Customer"}</Pill>
          <Pill tone={customer.is_active ? "good" : "bad"}>{customer.is_active ? "Active" : "Disabled"}</Pill>
          {customer.is_repeat && <Pill tone="clay">Repeat buyer</Pill>}
        </span>
      </PageHead>

      <div className="adm-stats">
        <StatTile label="Orders" value={number(customer.order_count)} hint="Excluding cancelled" />
        <StatTile label="Total spent" value={money(customer.total_spent)} />
        <StatTile label="Last order" value={formatDate(customer.last_order_at)} />
        <StatTile label="Joined" value={formatDate(customer.created_at)} hint={customer.last_login_at ? `Last sign-in ${formatDateTime(customer.last_login_at)}` : "Has not signed in since joining"} />
      </div>

      <div className="adm-edit">
        <div className="adm-edit__main">
          <Card title="Order history" flush>
            <DataTable caption={`Orders placed by ${customer.name}`} columns={orderColumns} rows={customer.orders} rowKey={(order) => order.number} dim={(order) => order.status === "cancelled"} empty={<p className="adm-muted">This account has not placed an order yet.</p>} />
          </Card>
        </div>
        <aside className="adm-edit__side">
          <Card title="Contact">
            <dl className="adm-dl">
              <div>
                <dt>Email</dt>
                <dd><a className="link" href={`mailto:${customer.email}`}>{customer.email}</a></dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{customer.phone ? <a className="link" href={`tel:${customer.phone}`}>{customer.phone}</a> : "Not provided"}</dd>
              </div>
              <div>
                <dt>Newsletter</dt>
                <dd>{customer.preferences?.newsletter ? "Subscribed" : "Not subscribed"}</dd>
              </div>
            </dl>
          </Card>

          <Card title="Saved addresses">
            {customer.addresses.length === 0 ? (
              <p className="adm-muted">No saved addresses.</p>
            ) : (
              <ul className="adm-addresses">
                {customer.addresses.map((address) => (
                  <li key={address.id}>
                    <strong>
                      {address.label} {address.is_default && <Pill>Default</Pill>}
                    </strong>
                    <address className="adm-address">
                      {address.full_name}, {address.line1}
                      {address.line2 ? `, ${address.line2}` : ""}, {address.city}, {address.state} · {address.phone}
                    </address>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Access">
            {isSelf ? (
              <p className="adm-muted">This is your own account. You cannot disable or demote yourself.</p>
            ) : (
              <div className="adm-actions adm-actions--stack">
                {customer.is_active ? (
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busy === "active"}
                    onClick={() => void update("active", { is_active: false }, { title: `Disable ${customer.name}'s account?`, body: "They are signed out everywhere immediately and cannot sign in again until the account is re-enabled. Their orders are kept.", confirmLabel: "Disable account" })}
                  >
                    Disable account
                  </Button>
                ) : (
                  <Button size="sm" loading={busy === "active"} onClick={() => void update("active", { is_active: true }, { title: "Re-enable this account?", body: "They will be able to sign in again.", confirmLabel: "Enable account", danger: false })}>
                    Enable account
                  </Button>
                )}
                {customer.role === "admin" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busy === "role"}
                    onClick={() => void update("role", { role: "customer" }, { title: "Remove back-office access?", body: `${customer.name} will become an ordinary customer and be signed out of the back office.`, confirmLabel: "Remove admin access" })}
                  >
                    Remove admin access
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busy === "role"}
                    onClick={() => void update("role", { role: "admin" }, { title: `Make ${customer.name} an administrator?`, body: "Administrators can see every order and customer, change prices and stock, and grant access to others. Only do this for store staff.", confirmLabel: "Grant admin access" })}
                  >
                    Grant admin access
                  </Button>
                )}
              </div>
            )}
          </Card>
        </aside>
      </div>
      {dialog}
    </>
  );
}
