import type { SVGProps } from "react";

const PATHS: Record<string, string> = {
  search: "M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm10 2-4.35-4.35",
  bag: "M5 8h14l-1 13H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0",
  heart: "M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.6c0 6.2-8.5 11.3-8.5 11.3Z",
  menu: "M3 7h18M3 12h18M3 17h12",
  close: "M5 5l14 14M19 5 5 19",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  "arrow-left": "M20 12H4m6 6-6-6 6-6",
  chevron: "m6 9 6 6 6-6",
  "chevron-right": "m9 6 6 6-6 6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "m5 12.5 4.5 4.5L19 7.5",
  trash: "M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13",
  filter: "M4 6h16M7 12h10M10 18h4",
  truck: "M3 6h11v10H3V6Zm11 4h4l3 3v3h-7v-6ZM7.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  ruler: "m3 16 13-13 5 5L8 21l-5-5Zm4-4 2 2m1-5 2 2m1-5 2 2",
  leaf: "M5 19c0-9 5-14 15-14 0 10-5 15-14 15m-1-1 8-8",
  return: "M4 9h11a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4",
  lock: "M6 11h12v9H6v-9Zm3 0V8a3 3 0 0 1 6 0v3",
  edit: "M4 20h4L19 9l-4-4L4 16v4Zm10-14 4 4",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 19 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 20h16",
  download: "M12 4v12m0 0-5-5m5 5 5-5M4 20h16",
  grid: "M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z",
  box: "m3 8 9-5 9 5v8l-9 5-9-5V8Zm0 0 9 5 9-5m-9 5v10",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9a7 7 0 0 1 14 0m1-9.5a3 3 0 0 0 0-6M22 20a6 6 0 0 0-4-5.6",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  ticket: "M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Zm11-2v12",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-3a8 8 0 0 0-.2-1.6l2-1.5-2-3.4-2.3 1a8 8 0 0 0-2.8-1.6L14.3 2h-4l-.4 2.5a8 8 0 0 0-2.8 1.6l-2.3-1-2 3.4 2 1.5a8 8 0 0 0 0 3.2l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 2.8 1.6l.4 2.5h4l.4-2.5a8 8 0 0 0 2.8-1.6l2.3 1 2-3.4-2-1.5c.1-.5.2-1 .2-1.6Z",
  star: "m12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.300l1.2-6.3L3 9.6l6.3-.8L12 3Z",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z",
  logout: "M9 4H5v16h4m3-8h9m-3-4 4 4-4 4",
  external: "M14 4h6v6m0-6-9 9M10 6H5v13h13v-5",
  instagram: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm5.2-9.200h.01",
  pin: "M12 21s7-6.2 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  mail: "M3 6h18v12H3V6Zm0 1 9 6 9-6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2",
  card: "M3 6h18v12H3V6Zm0 4h18M7 15h4",
  copy: "M9 9h11v11H9V9Zm-5 6V4h11",
  tag: "M3 12V3h9l9 9-9 9-9-9Zm5-4h.01",
  alert: "M12 3 2 20h20L12 3Zm0 6v5m0 3h.01",
};

export type IconName = keyof typeof PATHS;

interface Props extends SVGProps<SVGSVGElement> {
  name: string;
  size?: "sm" | "md";
}

/** Line icons drawn on a 24px grid; decorative unless given a title. */
export function Icon({ name, size = "md", className = "", ...rest }: Props) {
  return (
    <svg
      className={`icon ${size === "sm" ? "icon--sm" : ""} ${className}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={PATHS[name] || PATHS.plus} />
    </svg>
  );
}
