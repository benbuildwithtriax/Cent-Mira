import { useState, type FormEvent } from "react";
import { Button, SelectField } from "../../components/ui";
import { useAuth } from "../../context/auth";
import { useSite } from "../../context/site";
import { useToast } from "../../context/toast";
import { api, ApiError } from "../../lib/api";
import { useTitle } from "../../lib/hooks";
import type { User } from "../../lib/types";

const TOP_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const BOTTOM_SIZES = ["28", "30", "32", "34", "36", "38", "XS", "S", "M", "L", "XL"];

export default function Preferences() {
  useTitle("Your preferences");
  const { user, setUser } = useAuth();
  const { site } = useSite();
  const toast = useToast();
  const saved = user?.preferences || {};
  const [topSize, setTopSize] = useState(saved.top_size || "");
  const [bottomSize, setBottomSize] = useState(saved.bottom_size || "");
  const [favourites, setFavourites] = useState<string[]>(saved.favourite_categories || []);
  const [newsletter, setNewsletter] = useState(Boolean(saved.newsletter));
  const [orderUpdates, setOrderUpdates] = useState(saved.order_updates !== false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  function toggle(slug: string) {
    setFavourites((current) => (current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug]));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setProblem(null);
    try {
      const result = await api.put<{ user: User }>("/account/preferences", {
        top_size: topSize || null,
        bottom_size: bottomSize || null,
        favourite_categories: favourites,
        newsletter,
        order_updates: orderUpdates,
      });
      setUser(result.data.user);
      toast.success(result.message || "Preferences saved.");
    } catch (err) {
      setProblem(err instanceof ApiError ? Object.values(err.fields)[0] || err.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="acct-prefs">
      <div className="acct-section__head">
        <h2 className="display display--s" id="acct-prefs">
          Preferences
        </h2>
      </div>
      <form className="panel acct-form" onSubmit={save} noValidate>
        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}
          </p>
        )}
        <fieldset className="acct-fieldset">
          <legend className="label">Your sizes</legend>
          <div className="form-grid form-grid--2">
            <SelectField label="Tops & outerwear" value={topSize} onChange={(event) => setTopSize(event.target.value)}>
              <option value="">No preference</option>
              {TOP_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </SelectField>
            <SelectField label="Trousers" value={bottomSize} onChange={(event) => setBottomSize(event.target.value)}>
              <option value="">No preference</option>
              {BOTTOM_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </SelectField>
          </div>
        </fieldset>

        {site.categories.length > 0 && (
          <fieldset className="acct-fieldset">
            <legend className="label">What you like to wear</legend>
            <div className="acct-chips">
              {site.categories.map((category) => {
                const on = favourites.includes(category.slug);
                return (
                  <label key={category.id} className={`acct-chip ${on ? "is-on" : ""}`}>
                    <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(category.slug)} />
                    {category.name}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        <fieldset className="acct-fieldset">
          <legend className="label">Emails</legend>
          <label className="check">
            <input type="checkbox" checked={orderUpdates} onChange={(event) => setOrderUpdates(event.target.checked)} />
            <span>
              <strong>Order updates</strong>
              <br />
              <span className="muted">Confirmation, shipping and delivery emails for your orders.</span>
            </span>
          </label>
          <label className="check" style={{ marginTop: "0.9rem" }}>
            <input type="checkbox" checked={newsletter} onChange={(event) => setNewsletter(event.target.checked)} />
            <span>
              <strong>The Cent Mira letter</strong>
              <br />
              <span className="muted">New drops and restocks, twice a month at most.</span>
            </span>
          </label>
        </fieldset>

        <div className="acct-form__actions">
          <Button type="submit" loading={saving}>
            Save preferences
          </Button>
        </div>
      </form>
    </section>
  );
}
