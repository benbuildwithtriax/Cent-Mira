import { photo } from "../../brandPhotos";
import type { ReactNode } from "react";
import { Img } from "../Img";
import "../../styles/shopping.css";

/** Two-column frame for the sign-in family of pages: form on paper, editorial image on forest. */
export function AuthShell({ eyebrow, title, intro, children, footer }: {
  eyebrow: string;
  title: ReactNode;
  intro?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="auth">
      <div className="auth__form">
        <div className="auth__inner">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="display display--m auth__title">{title}</h1>
          {intro && <p className="auth__intro">{intro}</p>}
          {children}
          {footer && <div className="auth__footer">{footer}</div>}
        </div>
      </div>
      <aside className="auth__art" aria-hidden="true">
        <div className="auth__disc" />
        <Img image={photo("campaign-seated")} alt="" arch ratio="4 / 5" sizes="(min-width: 900px) 30vw, 0px" />
        <p className="auth__quote">
          Wear your story. <em>Live your freedom.</em>
        </p>
      </aside>
    </div>
  );
}

const RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: "At least 8 characters", test: (value) => value.length >= 8 },
  { label: "At least one letter", test: (value) => /[A-Za-z]/.test(value) },
  { label: "At least one number", test: (value) => /[0-9]/.test(value) },
];

export function passwordProblem(value: string): string | null {
  const failed = RULES.find((rule) => !rule.test(value));
  if (failed) return `Password needs: ${failed.label.toLowerCase()}.`;
  if (value.length > 128) return "Password must be at most 128 characters.";
  return null;
}

/** Live checklist of the password rules the server enforces. */
export function PasswordRules({ value, id }: { value: string; id?: string }) {
  return (
    <ul className="auth-rules" id={id} aria-label="Password requirements">
      {RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li key={rule.label} className={met ? "is-met" : ""}>
            <span aria-hidden="true">{met ? "✓" : "○"}</span> {rule.label}
            <span className="sr-only">{met ? " — met" : " — not met yet"}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Only same-site paths are accepted as a post-login destination. */
export function safeNext(value: string | null, fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
