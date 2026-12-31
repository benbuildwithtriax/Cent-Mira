/**
 * Where each piece of the Cent Mira emblem sits, measured from the founder's leather patch.
 * Generated with the artwork in /public/brand/emblem; change the two together.
 */
export type Box = { x: number; y: number; w: number; h: number };

/** The whole patch, and the engraved border inside it. */
export const PATCH: Box = { x: -28, y: 0, w: 1970, h: 1325 };
export const BORDER: Box = { x: 12, y: 40, w: 1890, h: 1245 };
/** The three figures, the monogram and the wordmark together. */
export const MARK: Box = { x: 318, y: 188, w: 1192, h: 940 };
export const MONOGRAM: Box = { x: 790.6, y: 610.6, w: 330.1, h: 426.4 };
export const WORDMARK: Box = { x: 752.4, y: 1032.5, w: 412.3, h: 80.6 };
/** The figures are named for their place in the emblem. */
export const FIGURES = {
  top: { x: 808.7, y: 201.3, w: 305.7, h: 400.3 },
  left: { x: 333, y: 604.3, w: 447.7, h: 499.3 },
  right: { x: 1179.7, y: 639, w: 315.3, h: 423.7 },
} as const satisfies Record<string, Box>;
export type FigureName = keyof typeof FIGURES;
