import type { ReactNode } from "react";

/** Editors mark the second tone of a headline with asterisks: "Wear your story. *Live your freedom.*" */
export function emphasise(text: string): ReactNode[] {
  return text.split("*").map((part, index) => (index % 2 ? <em key={index}>{part}</em> : part));
}
