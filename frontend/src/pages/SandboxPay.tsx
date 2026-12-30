import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Button, ButtonLink, Empty, Loading } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { money } from "../lib/format";
import { useApi, useTitle } from "../lib/hooks";
import type { SandboxPayment } from "../lib/types";
import "../styles/shopping.css";

/**
 * Development stand-in for the payment provider's hosted page. It only exists when the
 * API runs with the mock provider (never in production). Choosing an outcome records
 * what the "provider" will answer; the order is still only updated by server-side
 * verification on the return page.
 */
export default function SandboxPay() {
  useTitle("Sandbox payment");
  const { reference = "" } = useParams();
  const navigate = useNavigate();
  const { data, loading, error } = useApi<SandboxPayment>(`/payments/sandbox/${encodeURIComponent(reference)}`);
  const [sending, setSending] = useState<"success" | "failed" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const back = () => navigate(`/checkout/callback?reference=${encodeURIComponent(reference)}`, { replace: true });

  async function settle(outcome: "success" | "failed") {
    setSending(outcome);
    setProblem(null);
    try {
      await api.post(`/payments/sandbox/${encodeURIComponent(reference)}`, { outcome });
      back();
    } catch (err) {
      setSending(null);
      setProblem(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (loading) {
    return (
      <div className="wrap section">
        <Loading label="Opening the sandbox payment page" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="wrap section">
        <Empty title="Payment page not found" action={<ButtonLink to="/track-order">Track an order</ButtonLink>}>
          {error?.message || "This sandbox payment does not exist."}
        </Empty>
      </div>
    );
  }

  const open = data.status === "initialized" || data.status === "abandoned";
  return (
    <div className="wrap sandbox">
      <div className="sandbox__card">
        <p className="sandbox__flag">
          <Icon name="alert" size="sm" /> Sandbox — test mode
        </p>
        <h1 className="display display--s">Simulated payment</h1>
        <p className="muted">
          This page stands in for the payment provider while the store runs without live keys. No card details are collected and
          no money moves.
        </p>

        <dl className="dl sandbox__facts">
          <dt>Order</dt>
          <dd>{data.order_number}</dd>
          <dt>Customer</dt>
          <dd className="sandbox__email">{data.email}</dd>
          <dt>Reference</dt>
          <dd className="sandbox__ref">{data.reference}</dd>
          <dt className="dl__total">Amount</dt>
          <dd className="dl__total">{money(data.amount)}</dd>
        </dl>

        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}
          </p>
        )}

        {open ? (
          <div className="sandbox__actions">
            <Button variant="primary" size="lg" block loading={sending === "success"} disabled={sending !== null} onClick={() => void settle("success")}>
              Approve payment
            </Button>
            <Button variant="ghost" block loading={sending === "failed"} disabled={sending !== null} onClick={() => void settle("failed")}>
              Decline payment
            </Button>
            <button type="button" className="link sandbox__leave" onClick={back} disabled={sending !== null}>
              Leave without paying
            </button>
          </div>
        ) : (
          <div className="sandbox__actions">
            <p className="alert">
              This payment attempt is already {data.status === "success" ? "approved" : "declined"}.
            </p>
            <Button block onClick={back}>
              Return to the store
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
