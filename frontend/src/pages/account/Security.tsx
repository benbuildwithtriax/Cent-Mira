import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { passwordProblem, PasswordRules } from "../../components/shopping/AuthShell";
import { Button, Field } from "../../components/ui";
import { useAuth } from "../../context/auth";
import { useToast } from "../../context/toast";
import { api, ApiError } from "../../lib/api";
import { useTitle } from "../../lib/hooks";
import type { User } from "../../lib/types";

export default function Security() {
  useTitle("Account security");
  const { setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!current) found.current_password = "Enter your current password.";
    const weak = passwordProblem(next);
    if (weak) found.new_password = weak;
    else if (next === current) found.new_password = "Choose a password you are not already using.";
    if (confirm !== next) found.confirm = "The two passwords do not match.";
    setErrors(found);
    setProblem(null);
    setDone(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const result = await api.post<{ user: User }>("/auth/change-password", { current_password: current, new_password: next });
      setUser(result.data.user);
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(result.message || "Password updated.");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setProblem(err.message);
      } else {
        setProblem("Something went wrong. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    await logout();
    toast.success("You are signed out.");
    navigate("/", { replace: true });
  }

  return (
    <section aria-labelledby="acct-security">
      <div className="acct-section__head">
        <h2 className="display display--s" id="acct-security">
          Security
        </h2>
      </div>
      <form className="panel acct-form" onSubmit={save} noValidate>
        <h3 className="panel__title">Change password</h3>
        {done && (
          <p className="alert alert--success" role="status">
            {done}
          </p>
        )}
        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}
          </p>
        )}
        <div className="form-grid">
          <Field
            label="Current password"
            type="password"
            name="current_password"
            autoComplete="current-password"
            value={current}
            error={errors.current_password}
            onChange={(event) => setCurrent(event.target.value)}
            required
          />
          <Field
            label="New password"
            type="password"
            name="new_password"
            autoComplete="new-password"
            value={next}
            error={errors.new_password}
            onChange={(event) => setNext(event.target.value)}
            maxLength={128}
            required
          />
          <PasswordRules value={next} />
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
        </div>
        <div className="acct-form__actions">
          <Button type="submit" loading={saving}>
            Update password
          </Button>
        </div>
        <p className="muted acct-form__note">Changing your password signs you out on every other device.</p>
      </form>

      <div className="panel acct-form">
        <h3 className="panel__title">This device</h3>
        <p className="muted">Finished here? Sign out to end this session.</p>
        <div className="acct-form__actions">
          <Button variant="ghost" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </section>
  );
}
