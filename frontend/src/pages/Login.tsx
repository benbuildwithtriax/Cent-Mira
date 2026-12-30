import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell, safeNext } from "../components/shopping/AuthShell";
import { Button, Field, Loading } from "../components/ui";
import { useAuth } from "../context/auth";
import { ApiError } from "../lib/api";
import { useTitle } from "../lib/hooks";

export default function Login() {
  useTitle("Sign in");
  const { user, ready, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const nextParam = params.get("next");
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [email, setEmail] = useState("");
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
  if (user && !sending) {
    return <Navigate to={safeNext(nextParam, user.role === "admin" ? "/admin" : "/account")} replace />;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Enter your email address.";
    if (!password) found.password = "Enter your password.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setSending(true);
    try {
      const signedIn = await login(email.trim(), password);
      navigate(safeNext(nextParam, signedIn.role === "admin" ? "/admin" : "/account"), { replace: true });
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

  const registerLink = `/register${nextParam ? `?next=${encodeURIComponent(nextParam)}` : ""}`;
  return (
    <AuthShell
      eyebrow="Your account"
      title={
        <>
          Welcome <em className="clay">back.</em>
        </>
      }
      intro="Sign in to see your orders, saved addresses and wishlist."
      footer={
        <p>
          New to Cent Mira?{" "}
          <Link to={registerLink} className="link">
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} noValidate className="auth__fields">
        {notice && !problem && (
          <p className="alert" role="status">
            {notice}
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
          error={errors.email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <Field
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          error={errors.password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <p className="auth__aside">
          <Link to="/forgot-password" className="link">
            Forgot your password?
          </Link>
        </p>
        <Button type="submit" size="lg" block loading={sending}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  );
}
