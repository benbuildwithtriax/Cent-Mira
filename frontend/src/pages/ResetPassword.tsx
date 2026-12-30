import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell, passwordProblem, PasswordRules } from "../components/shopping/AuthShell";
import { Button, ButtonLink, Field } from "../components/ui";
import { useAuth } from "../context/auth";
import { api, ApiError } from "../lib/api";
import { useTitle } from "../lib/hooks";

export default function ResetPassword() {
  useTitle("Choose a new password");
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const weak = passwordProblem(password);
    if (weak) found.password = weak;
    if (confirm !== password) found.confirm = "The two passwords do not match.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setSending(true);
    try {
      const result = await api.post<null>("/auth/reset-password", { token, password });
      // Every existing session was signed out by the reset, including this browser's.
      setUser(null);
      navigate("/login", { replace: true, state: { notice: result.message || "Your password has been updated. You can sign in now." } });
    } catch (err) {
      setSending(false);
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length || err.fields.token) setProblem(err.fields.token || err.message);
      } else {
        setProblem("Something went wrong. Please try again.");
      }
    }
  }

  const title = (
    <>
      Choose a new <em className="clay">password.</em>
    </>
  );

  if (!token) {
    return (
      <AuthShell eyebrow="Password help" title={title}>
        <div className="auth__fields">
          <p className="alert alert--error" role="alert">
            This reset link is incomplete. Please use the link from your email, or request a new one.
          </p>
          <ButtonLink to="/forgot-password">Request a new link</ButtonLink>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Password help"
      title={title}
      intro="Pick something you do not use anywhere else. You will be signed out on every device."
      footer={
        <p>
          <Link to="/login" className="link">
            Back to sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} noValidate className="auth__fields">
        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}{" "}
            <Link to="/forgot-password" className="link">
              Request a new link
            </Link>
          </p>
        )}
        <Field
          label="New password"
          type="password"
          name="password"
          autoComplete="new-password"
          value={password}
          error={errors.password}
          onChange={(event) => setPassword(event.target.value)}
          aria-describedby="reset-rules"
          maxLength={128}
          required
        />
        <PasswordRules value={password} id="reset-rules" />
        <Field
          label="Confirm new password"
          type="password"
          name="confirm"
          autoComplete="new-password"
          value={confirm}
          error={errors.confirm}
          onChange={(event) => setConfirm(event.target.value)}
          maxLength={128}
          required
        />
        <Button type="submit" size="lg" block loading={sending}>
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}
