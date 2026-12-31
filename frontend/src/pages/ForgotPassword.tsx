import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthShell } from "../components/shopping/AuthShell";
import { Button, Field } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useTitle } from "../lib/hooks";
import { useSite } from "../context/site";

export default function ForgotPassword() {
  useTitle("Reset your password");
  const { site, ready } = useSite();
  const emailOff = ready && site.email_enabled === false;
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter the email address you signed up with.");
      return;
    }
    setError(null);
    setSending(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields.email) setError(err.fields.email);
        else setProblem(err.message);
      } else {
        setProblem("Something went wrong. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Password help"
      title={
        sent ? (
          <>
            Check your <em className="clay">inbox.</em>
          </>
        ) : (
          <>
            Forgot your <em className="clay">password?</em>
          </>
        )
      }
      intro={
        sent
          ? undefined
          : "Enter your email and we will send a link to choose a new one. The link works once and expires after an hour."
      }
      footer={
        <p>
          Remembered it?{" "}
          <Link to="/login" className="link">
            Back to sign in
          </Link>
        </p>
      }
    >
      {sent ? (
        <div className="auth__fields" role="status">
          <p className="alert alert--success">
            If <strong>{email.trim()}</strong> has an account, a reset link is on its way. It can take a couple of minutes, so check
            your spam folder too.
          </p>
          <Button variant="ghost" onClick={() => setSent(false)}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="auth__fields">
          {emailOff && (
            <p className="alert alert--warning" role="status">
              Password reset emails are not switched on for this store yet, so a link cannot be sent right now.
            </p>
          )}
          {problem && (
            <p className="alert alert--error" role="alert">
              {problem}
            </p>
          )}
          <Field
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            error={error}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <Button type="submit" size="lg" block loading={sending}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
