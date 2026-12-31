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

export const GALLERY: { photo: BrandPhotoName; tag: string; shape: "tall" | "wide" | "square" }[] = [
  { photo: "street-crew", tag: "The crew", shape: "tall" },
  { photo: "studio-crouch", tag: "Studio", shape: "tall" },
  { photo: "bags", tag: "Carry it", shape: "square" },
  { photo: "runway-utility", tag: "Runway", shape: "tall" },
  { photo: "street-leopard", tag: "Street", shape: "tall" },
  { photo: "studio-denim-back", tag: "Denim", shape: "tall" },
  { photo: "tee-back-white", tag: "Back print", shape: "tall" },
  { photo: "street-duo", tag: "Street", shape: "tall" },
  { photo: "label-detail", tag: "The label", shape: "square" },
  { photo: "street-tiedye", tag: "Street", shape: "tall" },
  { photo: "runway-denim", tag: "Runway", shape: "tall" },
  { photo: "studio-sweats", tag: "Studio", shape: "tall" },
];
