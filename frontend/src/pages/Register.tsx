import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell, passwordProblem, PasswordRules, safeNext } from "../components/shopping/AuthShell";
import { Button, Field, Loading } from "../components/ui";
import { useAuth } from "../context/auth";
import { ApiError } from "../lib/api";
import { useTitle } from "../lib/hooks";

export default function Register() {
  useTitle("Create an account");
  const { user, ready, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextParam = params.get("next");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  if (!ready) {
    return (
      <div className="wrap section">
        <Loading />
      </div>
    );
  }
  if (user && !sending) return <Navigate to={safeNext(nextParam, "/account")} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (name.trim().length < 2) found.name = "Enter your name.";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Enter a valid email address.";
    const weak = passwordProblem(password);
    if (weak) found.password = weak;
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setSending(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password, phone: phone.trim() || undefined });
      navigate(safeNext(nextParam, "/account"), { replace: true });
    } catch (err) {
      setSending(false);
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setProblem(Object.keys(err.fields).length ? null : err.message);
      } else {
        setProblem("Something went wrong. Please try again.");
      }
    }
  }

  return (
    <AuthShell
      eyebrow="Join Cent Mira"
      title={
        <>
          Make it <em className="clay">yours.</em>
        </>
      }
      intro="Faster checkout, order tracking and a wishlist that remembers."
      footer={
        <p>
          Already have an account?{" "}
          <Link to={`/login${nextParam ? `?next=${encodeURIComponent(nextParam)}` : ""}`} className="link">
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} noValidate className="auth__fields">
        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}
          </p>
        )}
        <Field label="Full name" name="name" autoComplete="name" value={name} error={errors.name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        <Field
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          error={errors.email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <Field
          label="Phone number"
          type="tel"
          name="phone"
          autoComplete="tel"
          inputMode="tel"
          optional
          value={phone}
          error={errors.phone}
          onChange={(event) => setPhone(event.target.value)}
          maxLength={20}
        />
        <Field
          label="Password"
          type="password"
          name="password"
          autoComplete="new-password"
          value={password}
          error={errors.password}
          onChange={(event) => setPassword(event.target.value)}
          aria-describedby="register-rules"
          maxLength={128}
          required
        />
        <PasswordRules value={password} id="register-rules" />
        <Button type="submit" size="lg" block loading={sending}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
