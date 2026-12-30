import { useState, type FormEvent } from "react";
import { Button, Field } from "../../components/ui";
import { useAuth } from "../../context/auth";
import { useToast } from "../../context/toast";
import { api, ApiError } from "../../lib/api";
import { useTitle } from "../../lib/hooks";
import type { User } from "../../lib/types";

export default function Profile() {
  useTitle("Your profile");
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  const dirty = name.trim() !== user.name || phone.trim() !== (user.phone || "");

  async function save(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (name.trim().length < 2) found.name = "Enter your name.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const result = await api.patch<{ user: User }>("/account/profile", { name: name.trim(), phone: phone.trim() || null });
      setUser(result.data.user);
      setName(result.data.user.name);
      setPhone(result.data.user.phone || "");
      toast.success(result.message || "Profile updated.");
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

  return (
    <section aria-labelledby="acct-profile">
      <div className="acct-section__head">
        <h2 className="display display--s" id="acct-profile">
          Profile
        </h2>
      </div>
      <form className="panel acct-form" onSubmit={save} noValidate>
        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}
          </p>
        )}
        <div className="form-grid">
          <Field label="Full name" name="name" autoComplete="name" value={name} error={errors.name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
          <Field
            label="Email address"
            type="email"
            value={user.email}
            readOnly
            aria-readonly="true"
            hint="Your email is your sign-in. Contact us if you need to change it."
          />
          <Field
            label="Phone number"
            type="tel"
            name="phone"
            inputMode="tel"
            autoComplete="tel"
            optional
            value={phone}
            error={errors.phone}
            onChange={(event) => setPhone(event.target.value)}
            maxLength={20}
          />
        </div>
        <div className="acct-form__actions">
          <Button type="submit" loading={saving} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </form>
    </section>
  );
}
