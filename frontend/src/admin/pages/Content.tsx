import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "../../components/Icon";
import { Button, ErrorState, Field, Loading, TextField } from "../../components/ui";
import { api } from "../../lib/api";
import { useApi, useTitle } from "../../lib/hooks";
import type { CampaignContent, HeroContent, StoryContent } from "../../lib/types";
import type { AllSettings } from "../types";
import { Card, ImageField, PageHead, Segmented, Toggle, useAction, useParams } from "../ui";

type Announcement = AllSettings["announcement"];
type Section = "hero" | "campaign" | "story" | "announcement";

const SECTIONS: { value: Section; label: string }[] = [
  { value: "hero", label: "Hero" },
  { value: "campaign", label: "Campaign" },
  { value: "story", label: "Brand story" },
  { value: "announcement", label: "Announcement bar" },
];

const HEADLINE_HINT = "Wrap words in *asterisks* to set them in clay italics.";

function Shell({ id, title, intro, busy, dirty, onSubmit, children }: { id: string; title: string; intro: string; busy: boolean; dirty: boolean; onSubmit: (event: FormEvent) => void; children: ReactNode }) {
  return (
    <Card title={title}>
      <p className="adm-muted">{intro}</p>
      <form id={id} className="form-grid form-grid--2" onSubmit={onSubmit} noValidate>
        {children}
      </form>
      <div className="adm-actions adm-actions--end">
        {dirty && <span className="adm-muted">Unsaved changes</span>}
        <a href="/" target="_blank" rel="noreferrer" className="btn btn--ghost btn--sm">
          <Icon name="external" size="sm" /> View homepage
        </a>
        <Button type="submit" form={id} size="sm" loading={busy} disabled={!dirty}>
          Save {title.toLowerCase()}
        </Button>
      </div>
    </Card>
  );
}

/** Edits one settings document; `dirty` compares against what the server last returned. */
function useSection<T>(saved: T | undefined, key: Section, onSaved: (value: T) => void) {
  const [value, setValue] = useState<T | undefined>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, busy } = useAction();
  useEffect(() => setValue(saved), [saved]);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  async function save(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    const result = await run(key, () => api.put<T>(`/admin/settings/${key}`, value), (error) => setErrors(error.fields));
    if (result) onSaved(result.data);
  }
  return { value, setValue, errors, dirty, save, busy: busy === key };
}

export default function Content() {
  useTitle("Homepage content · Back office");
  const { get, set } = useParams();
  const section = (SECTIONS.find((s) => s.value === get("section"))?.value || "hero") as Section;
  const settings = useApi<AllSettings>("/admin/settings");
  const data = settings.data;
  const merge = <K extends Section>(key: K) => (value: AllSettings[K]) => data && settings.setData({ ...data, [key]: value });

  const hero = useSection<HeroContent>(data?.hero, "hero", merge("hero"));
  const campaign = useSection<CampaignContent>(data?.campaign, "campaign", merge("campaign"));
  const story = useSection<StoryContent>(data?.story, "story", merge("story"));
  const bar = useSection<Announcement>(data?.announcement, "announcement", merge("announcement"));

  if (settings.error && !data) return <ErrorState message={settings.error.message} onRetry={settings.reload} />;
  if (!data || !hero.value || !campaign.value || !story.value || !bar.value) return <Loading label="Loading content" />;

  const h = hero.value;
  const c = campaign.value;
  const s = story.value;
  const a = bar.value;

  return (
    <>
      <PageHead title="Homepage content" kicker="Marketing">
        The words and images on the storefront homepage. Changes go live as soon as they are saved.
      </PageHead>
      <div className="adm-filters">
        <Segmented label="Section" value={section} onChange={(value) => set({ section: value === "hero" ? null : value })} options={SECTIONS} />
      </div>

      {section === "hero" && (
        <Shell id="hero-form" title="Hero" intro="The first thing shoppers see: headline, supporting line, two links and the arched photograph." busy={hero.busy} dirty={hero.dirty} onSubmit={hero.save}>
          <Field label="Eyebrow" value={h.eyebrow} maxLength={80} onChange={(event) => hero.setValue({ ...h, eyebrow: event.target.value })} />
          <Field label="Headline" value={h.headline} maxLength={120} hint={HEADLINE_HINT} onChange={(event) => hero.setValue({ ...h, headline: event.target.value })} />
          <TextField label="Supporting line" className="span-2" rows={2} value={h.subheadline} maxLength={300} onChange={(event) => hero.setValue({ ...h, subheadline: event.target.value })} />
          <Field label="Button label" value={h.cta_label} maxLength={40} onChange={(event) => hero.setValue({ ...h, cta_label: event.target.value })} />
          <Field label="Button link" value={h.cta_href} maxLength={200} error={hero.errors.cta_href} hint="An internal path, e.g. /shop?sort=newest" onChange={(event) => hero.setValue({ ...h, cta_href: event.target.value })} />
          <Field label="Second link label" optional value={h.secondary_label} maxLength={40} onChange={(event) => hero.setValue({ ...h, secondary_label: event.target.value })} />
          <Field label="Second link" optional value={h.secondary_href} maxLength={200} error={hero.errors.secondary_href} onChange={(event) => hero.setValue({ ...h, secondary_href: event.target.value })} />
          <div className="span-2">
            <ImageField label="Photograph" value={h.image_url} error={hero.errors.image_url} onChange={(url) => hero.setValue({ ...h, image_url: url })} />
          </div>
          <Field label="Image description" className="span-2" value={h.image_alt} maxLength={200} hint="Read aloud by screen readers." onChange={(event) => hero.setValue({ ...h, image_alt: event.target.value })} />
        </Shell>
      )}

      {section === "campaign" && (
        <Shell id="campaign-form" title="Campaign" intro="The clay promotional band with the coupon ticket. Switch it off between campaigns." busy={campaign.busy} dirty={campaign.dirty} onSubmit={campaign.save}>
          <div className="span-2">
            <Toggle label="Show the campaign band" checked={c.enabled} onChange={(value) => campaign.setValue({ ...c, enabled: value })} />
          </div>
          <Field label="Eyebrow" value={c.eyebrow} maxLength={80} onChange={(event) => campaign.setValue({ ...c, eyebrow: event.target.value })} />
          <Field label="Headline" value={c.headline} maxLength={120} hint={HEADLINE_HINT} onChange={(event) => campaign.setValue({ ...c, headline: event.target.value })} />
          <TextField label="Body" className="span-2" rows={3} value={c.body} maxLength={1200} onChange={(event) => campaign.setValue({ ...c, body: event.target.value })} />
          <Field label="Coupon code" optional value={c.coupon_code} maxLength={40} hint="Must match a live coupon. Leave empty to hide the ticket." onChange={(event) => campaign.setValue({ ...c, coupon_code: event.target.value.toUpperCase() })} />
          <span />
          <Field label="Button label" value={c.cta_label} maxLength={40} onChange={(event) => campaign.setValue({ ...c, cta_label: event.target.value })} />
          <Field label="Button link" value={c.cta_href} maxLength={200} error={campaign.errors.cta_href} onChange={(event) => campaign.setValue({ ...c, cta_href: event.target.value })} />
          <div className="span-2">
            <ImageField label="Photograph" value={c.image_url} error={campaign.errors.image_url} onChange={(url) => campaign.setValue({ ...c, image_url: url })} />
          </div>
        </Shell>
      )}

      {section === "story" && (
        <Shell id="story-form" title="Brand story" intro="The forest-green section that explains how Cent Mira makes its clothes." busy={story.busy} dirty={story.dirty} onSubmit={story.save}>
          <Field label="Eyebrow" value={s.eyebrow} maxLength={80} onChange={(event) => story.setValue({ ...s, eyebrow: event.target.value })} />
          <Field label="Headline" value={s.headline} maxLength={120} hint={HEADLINE_HINT} onChange={(event) => story.setValue({ ...s, headline: event.target.value })} />
          <TextField label="Body" className="span-2" rows={5} value={s.body} maxLength={1200} onChange={(event) => story.setValue({ ...s, body: event.target.value })} />
          <div className="span-2">
            <ImageField label="Photograph" value={s.image_url} error={story.errors.image_url} onChange={(url) => story.setValue({ ...s, image_url: url })} />
          </div>
          <fieldset className="span-2 adm-points">
            <legend className="field__label">
              <span>Numbered points</span>
              <span className="muted">Up to 4</span>
            </legend>
            <ul className="adm-rows">
              {s.points.map((point, index) => (
                <li key={index} className="adm-rows__row adm-rows__row--point">
                  <label>
                    <span className="sr-only">Point {index + 1} title</span>
                    <input className="input" placeholder="Title" value={point.title} maxLength={60} onChange={(event) => story.setValue({ ...s, points: s.points.map((p, i) => (i === index ? { ...p, title: event.target.value } : p)) })} />
                  </label>
                  <label>
                    <span className="sr-only">Point {index + 1} text</span>
                    <input className="input" placeholder="One supporting sentence" value={point.text} maxLength={240} onChange={(event) => story.setValue({ ...s, points: s.points.map((p, i) => (i === index ? { ...p, text: event.target.value } : p)) })} />
                  </label>
                  <button type="button" className="icon-btn adm-danger" aria-label={`Remove point ${index + 1}`} onClick={() => story.setValue({ ...s, points: s.points.filter((_, i) => i !== index) })}>
                    <Icon name="trash" size="sm" />
                  </button>
                </li>
              ))}
            </ul>
            {s.points.length < 4 && (
              <button type="button" className="adm-linkbtn" onClick={() => story.setValue({ ...s, points: [...s.points, { title: "", text: "" }] })}>
                + Add point
              </button>
            )}
          </fieldset>
        </Shell>
      )}

      {section === "announcement" && (
        <Shell id="announcement-form" title="Announcement bar" intro="The slim band above the header. Messages rotate one at a time." busy={bar.busy} dirty={bar.dirty} onSubmit={bar.save}>
          <div className="span-2">
            <Toggle label="Show the announcement bar" checked={a.enabled} onChange={(value) => bar.setValue({ ...a, enabled: value })} />
          </div>
          <fieldset className="span-2 adm-points">
            <legend className="field__label">
              <span>Messages</span>
              <span className="muted">Up to 6</span>
            </legend>
            <ul className="adm-rows">
              {a.messages.map((message, index) => (
                <li key={index} className="adm-rows__row adm-rows__row--single">
                  <label>
                    <span className="sr-only">Message {index + 1}</span>
                    <input className="input" value={message} maxLength={120} onChange={(event) => bar.setValue({ ...a, messages: a.messages.map((m, i) => (i === index ? event.target.value : m)) })} />
                  </label>
                  <button type="button" className="icon-btn adm-danger" aria-label={`Remove message ${index + 1}`} onClick={() => bar.setValue({ ...a, messages: a.messages.filter((_, i) => i !== index) })}>
                    <Icon name="trash" size="sm" />
                  </button>
                </li>
              ))}
            </ul>
            {a.messages.length < 6 && (
              <button type="button" className="adm-linkbtn" onClick={() => bar.setValue({ ...a, messages: [...a.messages, ""] })}>
                + Add message
              </button>
            )}
          </fieldset>
        </Shell>
      )}
    </>
  );
}
