import { Link } from "react-router-dom";
import { SIZE_CHARTS, SizeTable } from "../components/catalog/SizeGuide";
import { Icon } from "../components/Icon";
import { Crumbs, ErrorState } from "../components/ui";
import { useSite } from "../context/site";
import { money } from "../lib/format";
import { useApi, useTitle } from "../lib/hooks";
import type { ShippingMethod } from "../lib/types";
import "../styles/catalog.css";

const SECTIONS = [
  { id: "delivery", label: "Delivery" },
  { id: "returns", label: "Returns & exchanges" },
  { id: "sizing", label: "Sizing" },
  { id: "faq", label: "Questions" },
  { id: "contact", label: "Contact" },
];

function areas(method: ShippingMethod): string {
  if (!method.states.length) return "All states";
  return method.states.length > 3 ? `${method.states.slice(0, 3).join(", ")} +${method.states.length - 3} more` : method.states.join(", ");
}

export default function Help() {
  useTitle("Help & delivery");
  const { site } = useSite();
  const shipping = useApi<{ methods: ShippingMethod[]; pay_on_delivery: boolean }>("/shipping-methods");
  const store = site.store;
  const threshold = store.free_shipping_threshold;
  const pod = store.pay_on_delivery_enabled;

  const faqs = [
    {
      q: "How do I pay?",
      a: (
        <>
          Checkout is handled securely by Paystack, so you can pay by debit card, bank transfer or USSD.
          {pod && store.pay_on_delivery_states.length > 0 && <> Pay on delivery is also available for addresses in {store.pay_on_delivery_states.join(", ")}.</>} We never
          see or store your card details.
        </>
      ),
    },
    {
      q: "Can I change or cancel my order?",
      a: (
        <>
          You can cancel an order yourself from its order page while it is still awaiting payment or has not yet been packed. After that, get in touch
          and we will do what we can before it leaves the studio.
        </>
      ),
    },
    {
      q: "Where is my order?",
      a: (
        <>
          Use <Link className="link" to="/track-order">Track an order</Link> with your order number and the email you used at checkout. If you have an account, every order
          is also listed under <Link className="link" to="/account">Your account</Link>.
        </>
      ),
    },
    {
      q: "A size I want is sold out. Will it come back?",
      a: <>We cut in small runs, so some sizes do sell through. Save the piece to your wishlist — popular pieces are usually recut, and restocks are announced in our letter first.</>,
    },
    {
      q: "How long do I have to pay for an order?",
      a: <>When you place an order we hold your pieces for a short while so nobody else can buy them. If payment is not completed in that time the order is released and the stock goes back on the shelf.</>,
    },
    {
      q: "Do you use discount codes?",
      a: <>Yes. Enter your code in the bag or at checkout and the saving is shown before you pay. One code per order.</>,
    },
  ];

  return (
    <div className="wrap help">
      <header className="shop-head">
        <Crumbs items={[{ label: "Home", to: "/" }, { label: "Help" }]} />
        <p className="eyebrow">Help</p>
        <h1 className="display display--l">
          Good to <em>know</em>
        </h1>
        <p className="lede">Delivery, returns, sizing and the answers to the questions we are asked most.</p>
      </header>

      <div className="help__layout">
        <nav className="help-nav" aria-label="On this page">
          <ul>
            {SECTIONS.map((section, index) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>
                  <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span> {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="help__body">
          <section id="delivery" className="help-section" aria-labelledby="delivery-title">
            <h2 id="delivery-title" className="display display--m">
              Delivery
            </h2>
            <p className="help-section__lead">
              Orders are packed at our studio and handed to the courier the next working day.
              {threshold > 0 && <> Standard delivery is free on orders over <strong>{money(threshold)}</strong>.</>}
            </p>
            {shipping.error ? (
              <ErrorState message="We could not load delivery options just now." onRetry={shipping.reload} />
            ) : !shipping.data ? (
              <div className="skeleton" style={{ height: "14rem" }} />
            ) : (
              <ul className="help-ship">
                {shipping.data.methods.map((method) => (
                  <li key={method.id}>
                    <div>
                      <h3>
                        <Icon name={method.is_pickup ? "pin" : "truck"} size="sm" /> {method.name}
                      </h3>
                      {method.description && <p>{method.description}</p>}
                    </div>
                    <dl>
                      <div>
                        <dt>When</dt>
                        <dd>{method.eta || "Confirmed at checkout"}</dd>
                      </div>
                      <div>
                        <dt>Where</dt>
                        <dd>{areas(method)}</dd>
                      </div>
                      <div>
                        <dt>Cost</dt>
                        <dd>
                          {method.price > 0 ? money(method.price) : "Free"}
                          {method.price > 0 && method.free_shipping_eligible && threshold > 0 && <span className="muted"> · free over {money(threshold)}</span>}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
            <p className="help-section__note">
              The options available for your address, and the exact cost, are shown at checkout once you choose your state.
              {pod && store.pay_on_delivery_states.length > 0 && <> Pay on delivery is offered in {store.pay_on_delivery_states.join(", ")}.</>}
            </p>
          </section>

          <section id="returns" className="help-section" aria-labelledby="returns-title">
            <h2 id="returns-title" className="display display--m">
              Returns &amp; exchanges
            </h2>
            <p className="help-section__lead">Changed your mind? You have 14 days from delivery to send a piece back.</p>
            <ol className="help-steps">
              <li>
                <span aria-hidden="true">1</span>
                <div>
                  <h3>Tell us</h3>
                  <p>
                    Email {store.support_email ? <a className="link" href={`mailto:${store.support_email}`}>{store.support_email}</a> : "our studio"} with your order number and the
                    piece you would like to return or swap.
                  </p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">2</span>
                <div>
                  <h3>Send it back</h3>
                  <p>Pieces must be unworn and unwashed, with tags attached, in their original packaging. We will confirm the return address by email.</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">3</span>
                <div>
                  <h3>Refund or exchange</h3>
                  <p>Once the piece is back with us and checked, we refund your original payment method or send the new size — whichever you asked for.</p>
                </div>
              </li>
            </ol>
            <p className="help-section__note">If a piece arrives faulty or is not what you ordered, tell us straight away and we will put it right, including the cost of sending it back.</p>
          </section>

          <section id="sizing" className="help-section" aria-labelledby="sizing-title">
            <h2 id="sizing-title" className="display display--m">
              Sizing
            </h2>
            <p className="help-section__lead">
              Our cuts are relaxed. If you like a closer fit, or sit between two sizes, take the smaller one. Each product page also notes the fit of that piece.
            </p>
            <div className="help-sizes">
              {SIZE_CHARTS.map((chart) => (
                <details key={chart.key} className="pdp-acc" open={chart.key === "tops"}>
                  <summary>
                    {chart.label}
                    <Icon name="plus" size="sm" />
                  </summary>
                  <div className="pdp-acc__body">
                    <SizeTable chart={chart} />
                  </div>
                </details>
              ))}
            </div>
          </section>

          <section id="faq" className="help-section" aria-labelledby="faq-title">
            <h2 id="faq-title" className="display display--m">
              Questions
            </h2>
            <div className="help-faq">
              {faqs.map((item) => (
                <details key={item.q} className="pdp-acc">
                  <summary>
                    {item.q}
                    <Icon name="plus" size="sm" />
                  </summary>
                  <div className="pdp-acc__body">
                    <p>{item.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </section>

          <section id="contact" className="help-section help-contact" aria-labelledby="contact-title">
            <h2 id="contact-title" className="display display--m">
              Still <em>stuck?</em>
            </h2>
            <p className="help-section__lead">A real person at the studio reads every message.</p>
            <ul className="help-contact__list">
              {store.support_email && (
                <li>
                  <Icon name="mail" />
                  <span className="label muted">Email</span>
                  <a href={`mailto:${store.support_email}`}>{store.support_email}</a>
                </li>
              )}
              {store.support_phone && (
                <li>
                  <Icon name="clock" />
                  <span className="label muted">Phone</span>
                  <a href={`tel:${store.support_phone.replace(/\s/g, "")}`}>{store.support_phone}</a>
                </li>
              )}
              {store.instagram && (
                <li>
                  <Icon name="instagram" />
                  <span className="label muted">Instagram</span>
                  <a href={store.instagram} target="_blank" rel="noreferrer noopener">
                    Message us
                  </a>
                </li>
              )}
              <li>
                <Icon name="box" />
                <span className="label muted">Orders</span>
                <Link to="/track-order">Track an order</Link>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
