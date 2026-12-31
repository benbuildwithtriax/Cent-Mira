import { useState } from "react";

/** Body measurements in centimetres for each Cent Mira size chart. */
export interface SizeChart {
  key: string;
  label: string;
  note: string;
  columns: string[];
  rows: (string | number)[][];
}

/**
 * The charts below are general starting measurements, not figures supplied by Cent Mira. They stay
 * hidden from customers until the brand confirms its own measurements: replace the rows with the
 * real ones, then set this to true and the size guide appears on product pages and the Help page.
 */
export const SIZE_CHARTS_CONFIRMED = false;

export const SIZE_CHARTS: SizeChart[] = [
  {
    key: "tops",
    label: "Tops & knitwear",
    note: "Measure around the fullest part of your chest, keeping the tape level under your arms.",
    columns: ["Size", "Chest", "Shoulder", "Sleeve", "Length"],
    rows: [
      ["XS", "84–89", 42, 60, 66],
      ["S", "89–94", 44, 61, 68],
      ["M", "94–102", 46, 62, 70],
      ["L", "102–110", 48, 63, 72],
      ["XL", "110–118", 50, 64, 74],
    ],
  },
  {
    key: "outerwear",
    label: "Outerwear",
    note: "Cut with room for a knit or hoodie underneath. Take your usual size for the intended boxy fit.",
    columns: ["Size", "Chest", "Shoulder", "Sleeve", "Length"],
    rows: [
      ["XS", "86–91", 44, 61, 64],
      ["S", "91–97", 46, 62, 66],
      ["M", "97–105", 48, 63, 68],
      ["L", "105–113", 50, 64, 70],
      ["XL", "113–121", 52, 65, 72],
    ],
  },
  {
    key: "bottoms",
    label: "Trousers & skirts",
    note: "Measure your natural waist, then the fullest part of your hips. Inseam runs from crotch to ankle.",
    columns: ["Size", "Waist", "Hip", "Inseam"],
    rows: [
      ["XS / 28", "70–74", "90–94", 76],
      ["S / 30", "75–79", "95–99", 78],
      ["M / 32", "80–85", "100–105", 79],
      ["L / 34", "86–91", "106–111", 80],
      ["XL / 36", "92–98", "112–118", 81],
    ],
  },
  {
    key: "dresses",
    label: "Dresses",
    note: "If you are between sizes, choose by your bust measurement for fitted bodices and by hip for bias cuts.",
    columns: ["Size", "Bust", "Waist", "Hip"],
    rows: [
      ["XS", "80–84", "62–66", "88–92"],
      ["S", "85–89", "67–71", "93–97"],
      ["M", "90–95", "72–77", "98–103"],
      ["L", "96–102", "78–84", "104–110"],
      ["XL", "103–110", "85–92", "111–118"],
      ["S/M", "85–95", "67–77", "93–103"],
      ["L/XL", "96–110", "78–92", "104–118"],
    ],
  },
];

export function chartFor(key: string): SizeChart | null {
  return SIZE_CHARTS.find((chart) => chart.key === key) || null;
}

export function SizeTable({ chart }: { chart: SizeChart }) {
  return (
    <div className="size-table">
      <div className="size-table__scroll" tabIndex={0} role="region" aria-label={`${chart.label} size chart`}>
        <table>
          <caption className="sr-only">{chart.label}: body measurements in centimetres</caption>
          <thead>
            <tr>
              {chart.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row) => (
              <tr key={String(row[0])}>
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row">
                      {cell}
                    </th>
                  ) : (
                    <td key={index}>{cell}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="size-table__note">All measurements in centimetres. {chart.note}</p>
    </div>
  );
}

/** Every chart, switched with tabs. `initial` opens on the chart that matches the product. */
export function SizeGuide({ initial }: { initial?: string }) {
  const [active, setActive] = useState(chartFor(initial || "")?.key || SIZE_CHARTS[0].key);
  const chart = chartFor(active)!;
  return (
    <div className="size-guide">
      <div className="tabs" role="tablist" aria-label="Size charts">
        {SIZE_CHARTS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            className="tab"
            id={`size-tab-${item.key}`}
            aria-selected={active === item.key}
            aria-controls="size-guide-panel"
            onClick={() => setActive(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div id="size-guide-panel" role="tabpanel" aria-labelledby={`size-tab-${active}`}>
        <SizeTable chart={chart} />
      </div>
    </div>
  );
}
