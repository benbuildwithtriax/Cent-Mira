import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Img } from "../components/Img";
import { AddressFields, EMPTY_ADDRESS, type AddressValues } from "../components/shopping/AddressFields";
import { CouponForm } from "../components/shopping/CouponForm";
import { rememberOrder } from "../components/shopping/lastOrder";
import { Totals } from "../components/shopping/Totals";
import { Button, Field, Loading, TextField } from "../components/ui";
import { useAuth } from "../context/auth";
import { useCart } from "../context/cart";
import { useSite } from "../context/site";
import { api, ApiError, query } from "../lib/api";
import { money, plural } from "../lib/format";
import { useApi, useTitle } from "../lib/hooks";
import type { Address, Cart, CheckoutResult, ShippingOptions } from "../lib/types";
import "../styles/shopping.css";

type PaymentMethod = "online" | "pay_on_delivery";

function newKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

const FIELD_ORDER = ["email", "phone", "full_name", "line1", "line2", "city", "state", "shipping_method_id", "payment_method", "note"];

export default function Checkout() {
  useTitle("Checkout");
  const { user, ready } = useAuth();
  const { cart, loading: cartLoading, refresh } = useCart();
  const { site } = useSite();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [address, setAddress] = useState<AddressValues>(EMPTY_ADDRESS);
  const [addressId, setAddressId] = useState<number | "new">("new");
  const [saveAddress, setSaveAddress] = useState(true);
  const [methodId, setMethodId] = useState<number | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>("online");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyKey = useRef(newKey());
  const leaving = useRef(false);
  const alertRef = useRef<HTMLDivElement | null>(null);

  const addresses = useApi<Address[]>(user ? "/account/addresses" : null);
  const options = useApi<ShippingOptions>(address.state ? `/shipping-methods${query({ state: address.state })}` : null);
  const methods = address.state ? options.data?.methods ?? [] : [];
  const podAllowed = Boolean(address.state && options.data?.pay_on_delivery);

  // Prefill from the account once it is known.
  const prefilled = useRef(false);
  useEffect(() => {
    if (!ready || prefilled.current) return;
    if (!user) {
      prefilled.current = true;
      return;
    }
    if (addresses.loading) return;
    prefilled.current = true;
    setEmail(user.email);
    const saved = addresses.data ?? [];
    const preferred = saved.find((item) => item.is_default) || saved[0];
    if (preferred) {
      chooseAddress(preferred);
    } else {
      setAddress((current) => ({ ...current, full_name: user.name, phone: user.phone || "" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user, addresses.loading]);

  function chooseAddress(item: Address) {
    setAddressId(item.id);
    setAddress({
      full_name: item.full_name,
      phone: item.phone,
      line1: item.line1,
      line2: item.line2 || "",
      city: item.city,
      state: item.state,
    });
  }

  function chooseNewAddress() {
    setAddressId("new");
    setAddress({ ...EMPTY_ADDRESS, full_name: user?.name || "", phone: user?.phone || "" });
  }

  // Keep the chosen delivery option valid for the selected state.
  useEffect(() => {
    if (!address.state || options.loading || !options.data) return;
    if (!options.data.methods.some((method) => method.id === methodId)) {
      setMethodId(options.data.methods[0]?.id ?? null);
    }
    if (!options.data.pay_on_delivery && payment === "pay_on_delivery") setPayment("online");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.data, options.loading, address.state]);

  // Server-priced totals for the chosen state and delivery option.
  const [priced, setPriced] = useState<Cart | null>(null);
  const cartVersion = `${cart.subtotal}:${cart.discount_total}:${cart.item_count}:${cart.coupon?.code ?? ""}`;
  useEffect(() => {
    if (!address.state || !methodId) {
      setPriced(null);
      return;
    }
    const controller = new AbortController();
    api
      .get<Cart>(`/cart${query({ state: address.state, shipping_method_id: methodId })}`, controller.signal)
      .then((result) => setPriced(result.data))
      .catch(() => undefined);
    return () => controller.abort();
  }, [address.state, methodId, cartVersion]);

  const summary = priced ?? cart;
  const freeDelivery = cart.free_shipping_threshold > 0 && cart.free_shipping_remaining === 0;
  const selectedMethod = useMemo(() => methods.find((method) => method.id === methodId) || null, [methods, methodId]);

  if (!leaving.current && !cartLoading && cart.items.length === 0) {
    return <Navigate to="/bag" replace />;
  }
  if (cartLoading || !ready) {
    return (
      <div className="wrap section">
        <Loading label="Preparing checkout" />
      </div>
    );
  }

  function setAddressField(key: keyof AddressValues, value: string) {
    setAddress((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: "" }));
  }

  function localErrors(): Record<string, string> {
    const found: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Enter a valid email address.";
    if (address.full_name.trim().length < 2) found.full_name = "Enter the name of the person receiving the order.";
    if (!address.phone.trim()) found.phone = "Enter a phone number.";
    if (address.line1.trim().length < 3) found.line1 = "Enter a street address.";
    if (!address.city.trim()) found.city = "Enter a city or town.";
    if (!address.state) found.state = "Choose a state.";
    if (address.state && !methodId) found.shipping_method_id = "Choose a delivery option.";
    return found;
  }

  function focusFirstError(found: Record<string, string>) {
    const key = FIELD_ORDER.find((name) => found[name]);
    if (!key) {
      alertRef.current?.focus();
      return;
    }
    // A saved address hides its fields; open them so the problem is visible.
    if (["full_name", "phone", "line1", "line2", "city", "state"].includes(key)) setAddressId("new");
    window.setTimeout(() => {
      const node = document.getElementById(`co-${key}`) || document.querySelector<HTMLElement>(`[data-field="${key}"]`);
      node?.scrollIntoView({ block: "center" });
      node?.focus({ preventScroll: true });
    }, 30);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);
    setProblems([]);
    const found = localErrors();
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstError(found);
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.post<CheckoutResult>("/checkout", {
        email: email.trim(),
        phone: address.phone.trim(),
        full_name: address.full_name.trim(),
        line1: address.line1.trim(),
        line2: address.line2.trim() || null,
        city: address.city.trim(),
        state: address.state,
        shipping_method_id: methodId,
        payment_method: payment,
        note: note.trim() || null,
        save_address: Boolean(user) && addressId === "new" && saveAddress,
        idempotency_key: idempotencyKey.current,
      });
      const { order, order_token: token, payment: session } = result.data;
      leaving.current = true;
      rememberOrder(order.number, token);
      if (session?.authorization_url) {
        // Hand over to the payment provider. The order is only marked paid after the
        // server has verified the transaction with the provider.
        window.location.assign(session.authorization_url);
        return;
      }
      navigate(`/orders/${order.number}${query({ token })}`, { replace: true, state: { justPlaced: true } });
      void refresh();
    } catch (err) {
      setSubmitting(false);
      if (!(err instanceof ApiError)) {
        setFormError("Something went wrong. Please try again.");
        alertRef.current?.focus();
        return;
      }
      if (err.code === "payment_unavailable" && typeof err.payload.order_number === "string") {
        // The order exists; only the payment session failed. Send the shopper to the order to retry.
        leaving.current = true;
        const token = String(err.payload.order_token || "");
        rememberOrder(err.payload.order_number, token);
        navigate(`/orders/${err.payload.order_number}${query({ token })}`, { replace: true, state: { notice: err.message } });
        void refresh();
        return;
      }
      if (Object.keys(err.fields).length) {
        setErrors(err.fields);
        setFormError(err.message);
        focusFirstError(err.fields);
        return;
      }
      setFormError(err.message);
      if (Array.isArray(err.payload.problems)) setProblems(err.payload.problems as string[]);
      if (err.status === 409) void refresh();
      window.setTimeout(() => alertRef.current?.focus(), 30);
    }
  }

  const saved = addresses.data ?? [];
  const showAddressFields = !user || addressId === "new" || saved.length === 0;

  return (
    <div className="wrap co">
      <header className="co__head">
        <Link to="/bag" className="link co__back">
          <Icon name="arrow-left" size="sm" /> Back to bag
        </Link>
        <h1 className="display display--m">Checkout</h1>
        {!user && (
          <p className="muted">
            Have an account?{" "}
            <Link to="/login?next=/checkout" className="link">
              Sign in
            </Link>{" "}
            for saved addresses, or continue as a guest.
          </p>
        )}
      </header>

      <form className="co__grid" onSubmit={submit} noValidate>
        <div className="co__main">
          <div ref={alertRef} tabIndex={-1} className="co__alert">
            {formError && (
              <div className="alert alert--error" role="alert">
                <p>{formError}</p>
                {problems.length > 0 && (
                  <ul className="co__problems">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                )}
                {problems.length > 0 && (
                  <p>
                    <Link to="/bag" className="link">
                      Review your bag
                    </Link>
                  </p>
                )}
              </div>
            )}
          </div>

          <section className="co-step" aria-labelledby="co-contact">
            <h2 className="co-step__title" id="co-contact">
              <span className="co-step__no">01</span> Contact
            </h2>
            <Field
              id="co-email"
              label="Email address"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              error={errors.email}
              hint="Your receipt and delivery updates go here."
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) setErrors((current) => ({ ...current, email: "" }));
              }}
              required
              maxLength={254}
            />
          </section>

          <section className="co-step" aria-labelledby="co-delivery">
            <h2 className="co-step__title" id="co-delivery">
              <span className="co-step__no">02</span> Delivery address
            </h2>

            {user && saved.length > 0 && (
              <fieldset className="co-options">
                <legend className="sr-only">Choose a saved address</legend>
                {saved.map((item) => (
                  <label key={item.id} className={`co-option ${addressId === item.id ? "is-selected" : ""}`}>
                    <input type="radio" name="address" checked={addressId === item.id} onChange={() => chooseAddress(item)} />
                    <span className="co-option__body">
                      <span className="co-option__title">
                        {item.label}
                        {item.is_default && <span className="pill">Default</span>}
                      </span>
                      <span className="co-option__text">
                        {item.full_name} · {item.phone}
                        <br />
                        {item.line1}
                        {item.line2 ? `, ${item.line2}` : ""}, {item.city}, {item.state}
                      </span>
                    </span>
                  </label>
                ))}
                <label className={`co-option ${addressId === "new" ? "is-selected" : ""}`}>
                  <input type="radio" name="address" checked={addressId === "new"} onChange={chooseNewAddress} />
                  <span className="co-option__body">
                    <span className="co-option__title">Use a different address</span>
                  </span>
                </label>
              </fieldset>
            )}

            {showAddressFields && (
              <div className="co-step__fields">
                <AddressFields values={address} errors={errors} states={site.states} onChange={setAddressField} idPrefix="co" />
                {user && (
                  <label className="check" style={{ marginTop: "1rem" }}>
                    <input type="checkbox" checked={saveAddress} onChange={(event) => setSaveAddress(event.target.checked)} />
                    <span>Save this address to my account</span>
                  </label>
                )}
              </div>
            )}
          </section>

          <section className="co-step" aria-labelledby="co-shipping">
            <h2 className="co-step__title" id="co-shipping">
              <span className="co-step__no">03</span> Delivery option
            </h2>
            {!address.state ? (
              <p className="muted">Choose your state to see delivery options.</p>
            ) : options.loading ? (
              <Loading label="Loading delivery options" />
            ) : options.error ? (
              <p className="alert alert--error" role="alert">
                {options.error.message}{" "}
                <button type="button" className="link" onClick={options.reload}>
                  Try again
                </button>
              </p>
            ) : methods.length === 0 ? (
              <p className="alert alert--warning" role="alert">
                We do not deliver to {address.state} yet. Please choose another address or contact us.
              </p>
            ) : (
              <fieldset className="co-options" data-field="shipping_method_id" tabIndex={-1}>
                <legend className="sr-only">Delivery option</legend>
                {methods.map((method) => {
                  const free = method.price === 0 || (freeDelivery && method.free_shipping_eligible);
                  return (
                    <label key={method.id} className={`co-option ${methodId === method.id ? "is-selected" : ""}`}>
                      <input
                        type="radio"
                        name="shipping_method"
                        checked={methodId === method.id}
                        onChange={() => {
                          setMethodId(method.id);
                          if (errors.shipping_method_id) setErrors((current) => ({ ...current, shipping_method_id: "" }));
                        }}
                      />
                      <span className="co-option__body">
                        <span className="co-option__title">
                          {method.name}
                          <span className="co-option__price">
                            {free && method.price > 0 && <s className="muted">{money(method.price)}</s>} {free ? "Free" : money(method.price)}
                          </span>
                        </span>
                        <span className="co-option__text">
                          {[method.eta, method.description].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            )}
            {errors.shipping_method_id && (
              <p className="field__error" role="alert">
                {errors.shipping_method_id}
              </p>
            )}
          </section>

          <section className="co-step" aria-labelledby="co-payment">
            <h2 className="co-step__title" id="co-payment">
              <span className="co-step__no">04</span> Payment
            </h2>
            <fieldset className="co-options" data-field="payment_method" tabIndex={-1}>
              <legend className="sr-only">Payment method</legend>
              <label className={`co-option ${payment === "online" ? "is-selected" : ""}`}>
                <input type="radio" name="payment_method" checked={payment === "online"} onChange={() => setPayment("online")} />
                <span className="co-option__body">
                  <span className="co-option__title">
                    Pay now
                    <Icon name="lock" size="sm" />
                  </span>
                  <span className="co-option__text">
                    Card, bank transfer or USSD on Paystack's secure page. Your items are held while you pay.
                  </span>
                </span>
              </label>
              {podAllowed && (
                <label className={`co-option ${payment === "pay_on_delivery" ? "is-selected" : ""}`}>
                  <input
                    type="radio"
                    name="payment_method"
                    checked={payment === "pay_on_delivery"}
                    onChange={() => setPayment("pay_on_delivery")}
                  />
                  <span className="co-option__body">
                    <span className="co-option__title">Pay on delivery</span>
                    <span className="co-option__text">Pay the rider by transfer or POS when your order arrives.</span>
                  </span>
                </label>
              )}
            </fieldset>
            {errors.payment_method && (
              <p className="field__error" role="alert">
                {errors.payment_method}
              </p>
            )}
            {site.payment_provider === "mock" && payment === "online" && (
              <p className="co__sandbox">
                <Icon name="alert" size="sm" /> Sandbox mode: payments on this site are simulated and no money moves.
              </p>
            )}

            <TextField
              id="co-note"
              label="Order note"
              optional
              rows={3}
              maxLength={500}
              value={note}
              error={errors.note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Gate code, a landmark, or anything the rider should know."
              className="co__note"
            />
          </section>
        </div>

        <aside className="co__side" aria-label="Order summary">
          <div className="panel co-summary">
            <h2 className="panel__title">
              Your order <span className="muted co-summary__count">{plural(cart.item_count, "item")}</span>
            </h2>
            <ul className="co-summary__lines">
              {cart.items.map((line) => (
                <li key={line.id} className="co-line">
                  <div className="co-line__media">
                    <Img image={line.image} alt="" ratio="4 / 5" sizes="64px" />
                    <span className="co-line__qty" aria-hidden="true">
                      {line.quantity}
                    </span>
                  </div>
                  <div className="co-line__text">
                    <p className="co-line__name">{line.name}</p>
                    <p className="muted">
                      {line.color} · {line.size} <span className="sr-only">· quantity {line.quantity}</span>
                    </p>
                    {line.issue && <p className="cart-line__issue">{line.issue}</p>}
                  </div>
                  <p className="co-line__price">{money(line.line_total)}</p>
                </li>
              ))}
            </ul>
            <div className="co-summary__coupon">
              <CouponForm nested />
            </div>
            <div aria-live="polite">
              <Totals
                subtotal={summary.subtotal}
                discount={summary.discount_total}
                couponCode={summary.coupon?.code}
                shipping={priced ? priced.shipping_total : null}
                shippingHint={address.state ? "Choose an option" : "Enter your address"}
                total={priced ? priced.total : cart.subtotal - cart.discount_total}
              />
            </div>
            <Button type="submit" variant="clay" size="lg" block loading={submitting} disabled={cart.has_issues}>
              {payment === "online" ? `Pay ${money(priced ? priced.total : cart.subtotal - cart.discount_total)}` : "Place order"}
            </Button>
            {cart.has_issues && (
              <p className="field__error" role="alert">
                Stock has changed for an item.{" "}
                <Link to="/bag" className="link">
                  Update your bag
                </Link>{" "}
                to continue.
              </p>
            )}
            <p className="co-summary__fine">
              {selectedMethod?.eta ? `${selectedMethod.name}: ${selectedMethod.eta}. ` : ""}
              By placing this order you agree to our{" "}
              <Link to="/help#returns" className="link">
                returns policy
              </Link>
              .
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
