import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { lastOrder, orderPath, rememberOrder } from "../components/shopping/lastOrder";
import { Button, ButtonLink } from "../components/ui";
import { useCart } from "../context/cart";
import { api, ApiError } from "../lib/api";
import { money } from "../lib/format";
import { useTitle } from "../lib/hooks";
import type { PaymentVerification } from "../lib/types";
import "../styles/shopping.css";

type Phase = "verifying" | "paid" | "failed" | "pending" | "error" | "missing";
const MAX_POLLS = 4;

/**
 * Where the payment provider sends the shopper back. Nothing in the URL is treated as
 * proof of payment: the reference is handed to the server, which asks the provider.
 */
export default function CheckoutCallback() {
  useTitle("Confirming your payment");
  const [params] = useSearchParams();
  const reference = params.get("reference") || params.get("trxref") || "";
  const navigate = useNavigate();
  const { refresh } = useCart();
  const [phase, setPhase] = useState<Phase>(reference ? "verifying" : "missing");
  const [result, setResult] = useState<PaymentVerification | null>(null);
  const [message, setMessage] = useState("");
  const started = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const verify = useCallback(
    async (attempt: number) => {
      try {
        const response = await api.post<PaymentVerification>("/payments/verify", { reference });
        const data = response.data;
        setResult(data);
        rememberOrder(data.order.number, data.order.token);
        if (data.order.payment_status === "paid" || data.payment_status === "success") {
          setPhase("paid");
          void refresh();
          timer.current = window.setTimeout(() => {
            navigate(orderPath(data.order.number, data.order.token), { replace: true, state: { justPaid: true } });
          }, 1400);
        } else if (data.payment_status === "failed") {
          setPhase("failed");
        } else if (attempt < MAX_POLLS) {
          timer.current = window.setTimeout(() => void verify(attempt + 1), 2500);
        } else {
          setPhase("pending");
        }
      } catch (err) {
        setMessage(err instanceof ApiError ? err.message : "We could not confirm your payment.");
        setPhase("error");
      }
    },
    [reference, navigate, refresh],
  );

  useEffect(() => {
    if (!reference || started.current) return;
    started.current = true;
    void verify(1);
  }, [reference, verify]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function retry() {
    setPhase("verifying");
    setMessage("");
    void verify(1);
  }

  const known = result ? { number: result.order.number, token: result.order.token } : lastOrder();
  const orderLink = known ? orderPath(known.number, known.token) : null;

  return (
    <div className="wrap wrap--narrow pay-state" aria-live="polite">
      {phase === "verifying" && (
        <>
          <div className="pay-state__mark pay-state__mark--busy" aria-hidden="true">
            <span className="spinner" />
          </div>
          <h1 className="display display--m">Confirming your payment</h1>
          <p className="lede">We are checking with the payment provider. This usually takes a few seconds. Please keep this page open.</p>
        </>
      )}

      {phase === "paid" && result && (
        <>
          <div className="pay-state__mark pay-state__mark--good" aria-hidden="true">
            ✓
          </div>
          <h1 className="display display--m">
            Payment <em className="clay">received</em>
          </h1>
          <p className="lede">
            {money(result.order.total)} for order {result.order.number}. Taking you to your order…
          </p>
          <ButtonLink to={orderPath(result.order.number, result.order.token)}>View order</ButtonLink>
        </>
      )}

      {phase === "failed" && (
        <>
          <div className="pay-state__mark pay-state__mark--bad" aria-hidden="true">
            ×
          </div>
          <h1 className="display display--m">Payment did not go through</h1>
          <p className="lede">
            No money was taken for this attempt. Your order is saved and your items are still held for a short while, so you can
            try again from the order page.
          </p>
          {orderLink && <ButtonLink to={orderLink}>Try paying again</ButtonLink>}
        </>
      )}

      {phase === "pending" && (
        <>
          <div className="pay-state__mark" aria-hidden="true">
            …
          </div>
          <h1 className="display display--m">We have not seen your payment yet</h1>
          <p className="lede">
            If you completed the payment, it can take a minute to reach us and your order will update on its own. If you did not
            finish paying, you can pick up where you left off from the order page.
          </p>
          <div className="cluster" style={{ justifyContent: "center" }}>
            <Button onClick={retry}>Check again</Button>
            {orderLink && (
              <ButtonLink to={orderLink} variant="ghost">
                View order
              </ButtonLink>
            )}
          </div>
        </>
      )}

      {phase === "error" && (
        <>
          <div className="pay-state__mark pay-state__mark--bad" aria-hidden="true">
            !
          </div>
          <h1 className="display display--m">We could not confirm this payment</h1>
          <p className="lede" role="alert">
            {message}
          </p>
          <div className="cluster" style={{ justifyContent: "center" }}>
            <Button onClick={retry}>Try again</Button>
            {orderLink && (
              <ButtonLink to={orderLink} variant="ghost">
                View order
              </ButtonLink>
            )}
          </div>
        </>
      )}

      {phase === "missing" && (
        <>
          <h1 className="display display--m">Nothing to confirm</h1>
          <p className="lede">This page is where you land after paying. There is no payment reference in this link.</p>
          <div className="cluster" style={{ justifyContent: "center" }}>
            {orderLink && <ButtonLink to={orderLink}>View your last order</ButtonLink>}
            <ButtonLink to="/track-order" variant="ghost">
              Track an order
            </ButtonLink>
          </div>
        </>
      )}

      <p className="pay-state__help muted">
        Need a hand? <Link to="/help" className="link">Contact us</Link> and quote{" "}
        {known ? `order ${known.number}` : reference ? `reference ${reference}` : "your order number"}.
      </p>
    </div>
  );
}
