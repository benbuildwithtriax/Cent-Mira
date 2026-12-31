/**
 * Cent Mira brand content. The wording here comes from the founder's own brand material;
 * keep it as written. Editable homepage copy (hero, story) lives in the admin instead.
 */
import type { BrandPhotoName } from "./brandPhotos";

export const TAGLINE = "Wear your story. Live your freedom.";
export const SIGNATURE = "Free Lifestyle";

export const MARQUEE = [
  "Free Lifestyle",
  "Wear your story",
  "Live your freedom",
  "Freedom has a style",
  "Style without boundaries",
  "We are more than what we wear",
];

export const COLLECTION_INTRO =
  "Discover the Cent Mira lifestyle collection, where individuality meets confidence and every piece tells a story. " +
  "Designed for those who embrace growth, ambition and the freedom to express themselves.";

export const MINDSET = "Not just what you wear, it’s a mindset of being free from limitation.";

export const FIRST_ACCESS = {
  headline: "Get first access to *the exclusive.*",
  body:
    "Discover our carefully curated collections, distinctive pieces and limited releases. " +
    "Be among the first to experience the Cent Mira lifestyle.",
};

/** Brand highlights as published by Cent Mira. */
export const STATS = [
  { value: 5, suffix: "K+", label: "Happy customers" },
  { value: 10, suffix: "K+", label: "Orders delivered" },
  { value: 100, suffix: "%", label: "Personalised care" },
  { value: 25, suffix: "+", label: "Different products" },
];

/** What people say, and what Cent Mira hears in it. */
export const VOICES = [
  { quote: "I love the quality and fitting.", meaning: "I feel confident in what I wear.", name: "Josh" },
  { quote: "I love the whole Cent Mira concept.", meaning: "I want to be part of something bigger.", name: "Saint Clover" },
  { quote: "Your brand is different.", meaning: "I see an identity, not just another clothing label.", name: "Tommy" },
];

/** The two brand colours carry names of their own. */
export const COLOURS = [
  { name: "Growth", hex: "#8A6231" },
  { name: "Earthly", hex: "#40491E" },
];

/**
 * The homepage gallery: studio, street, runway and detail, in an order that alternates
 * between them. No photograph here is used anywhere else on the homepage.
 */
export const GALLERY: { photo: BrandPhotoName; tag: string; shape: "tall" | "wide" | "square" }[] = [
  { photo: "street-crew", tag: "The crew", shape: "tall" },
  { photo: "silver-vest-profile", tag: "Studio", shape: "tall" },
  { photo: "satin-bag-in-hands", tag: "Carry it", shape: "square" },
  { photo: "runway-utility", tag: "Runway", shape: "tall" },
  { photo: "terrace-bags", tag: "Street", shape: "tall" },
  { photo: "denim-hood-back", tag: "Denim", shape: "tall" },
  { photo: "leather-patch-cherubs", tag: "The label", shape: "square" },
  { photo: "polo-knit-sunglasses", tag: "Portrait", shape: "tall" },
  { photo: "night-beanie-satin-bag", tag: "After dark", shape: "tall" },
  { photo: "studio-crouch", tag: "Studio", shape: "tall" },
  { photo: "tee-back-white", tag: "Back print", shape: "tall" },
];

/**
 * Photographs that introduce a collection, keyed by the collection's address.
 * A collection without an entry simply shows its pieces.
 */
export const LOOKBOOKS: Record<string, { title: [string, string]; note: string; photos: BrandPhotoName[] }> = {
  "free-lifestyle": {
    title: ["From the", "lookbook"],
    note: "Free Lifestyle, in front of the camera.",
    photos: ["denim-set-front", "mint-singlet-clay", "brown-denim-jacket", "denim-hood-back"],
  },
};

/**
 * Close-ups shown beneath every product. They come from across the range, not from the product
 * on the page, and the caption beside them says so.
 */
export const DETAILS: { photo: BrandPhotoName; caption: string }[] = [
  { photo: "sewing-denim", caption: "At the machine" },
  { photo: "leather-label-denim", caption: "The denim label" },
  { photo: "leather-patch-cherubs", caption: "The leather patch" },
];
