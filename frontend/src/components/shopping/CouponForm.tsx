import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { useCart } from "../../context/cart";
import { ApiError } from "../../lib/api";
import { Icon } from "../Icon";
import { Button } from "../ui";

/** Apply or remove a discount code. The server decides whether a code is valid. */
export function CouponForm({ nested }: { nested?: boolean }) {
  const { cart, applyCoupon, removeCoupon, busy } = useCart();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const id = useId();

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!code.trim()) {
      setError("Enter a code first.");
      return;
    }
    setError(null);
    setSending(true);
    try {
      await applyCoupon(code.trim());
      setCode("");
    } catch (err) {
      setError(err instanceof ApiError ? err.fields.code || err.message : "We could not apply that code.");
    } finally {
      setSending(false);
    }
  }

  if (cart.coupon) {
    return (
      <div className="coupon coupon--applied">
        <p className="coupon__applied">
          <Icon name="ticket" size="sm" />
          <span>
            <strong>{cart.coupon.code}</strong>
            {cart.coupon.description && <span className="muted"> — {cart.coupon.description}</span>}
          </span>
        </p>
        <button type="button" className="link" onClick={() => void removeCoupon()} disabled={busy}>
          Remove<span className="sr-only"> code {cart.coupon.code}</span>
        </button>
      </div>
    );
  }

  // Inside the checkout form a nested <form> would be invalid HTML, so the field
  // submits itself on Enter / button press instead.
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (nested && event.key === "Enter") {
      event.preventDefault();
      void submit();
    }
  };
  const Wrapper = nested ? "div" : "form";
  const wrapperProps = nested ? {} : { onSubmit: submit, noValidate: true };

  return (
    <Wrapper className="coupon" {...wrapperProps}>
      <label className="field__label" htmlFor={id}>
        <span>Discount code</span>
      </label>
      <div className="coupon__row">
        <input
          id={id}
          className="input"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          onKeyDown={onKeyDown}
          aria-invalid={error || cart.coupon_error ? true : undefined}
          aria-describedby={error || cart.coupon_error ? `${id}-error` : undefined}
        />
        <Button type={nested ? "button" : "submit"} variant="ghost" loading={sending} onClick={nested ? () => void submit() : undefined}>
          Apply
        </Button>
      </div>
      {(error || cart.coupon_error) && (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error || cart.coupon_error}
        </p>
      )}
    </Wrapper>
  );
}
