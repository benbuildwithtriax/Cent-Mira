import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { orderPath } from "../components/shopping/lastOrder";
import { Button, Field } from "../components/ui";
import { useAuth } from "../context/auth";
import { api, ApiError } from "../lib/api";
import { useTitle } from "../lib/hooks";
import "../styles/shopping.css";

export default function TrackOrder() {
  useTitle("Track an order");
  const { user } = useAuth();
  const navigate = useNavigate();
  const [number, setNumber] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!number.trim()) found.number = "Enter your order number.";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Enter the email used at checkout.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setSending(true);
    try {
      const result = await api.post<{ number: string; token: string }>("/orders/track", {
        number: number.trim().toUpperCase(),
        email: email.trim(),
      });
      navigate(orderPath(result.data.number, result.data.token));
    } catch (err) {
      setSending(false);
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setProblem(err.message);
      } else {
        setProblem("Something went wrong. Please try again.");
      }
    }
  }

  return (
    <div className="wrap track">
      <div className="track__copy">
        <p className="eyebrow">Order tracking</p>
        <h1 className="display display--l">
          Where is my <em className="clay">order?</em>
        </h1>
        <p className="lede">
          Enter the order number from your confirmation email and the email address you checked out with.
        </p>
        {user && (
          <p className="muted">
            Signed in? All of your orders are in{" "}
            <Link to="/account/orders" className="link">
              your account
            </Link>
            .
          </p>
        )}
      </div>

      <form className="panel track__form" onSubmit={submit} noValidate>
        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}
          </p>
        )}
        <div className="form-grid">
          <Field
            label="Order number"
            name="number"
            placeholder="CM-XXXXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={number}
            error={errors.number}
            onChange={(event) => setNumber(event.target.value)}
            maxLength={20}
            required
          />
          <Field
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            error={errors.email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <Button type="submit" block loading={sending} style={{ marginTop: "1.25rem" }}>
          Find my order
        </Button>
      </form>
    </div>
  );
}
