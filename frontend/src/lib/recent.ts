/** Recently viewed products: slugs only, kept in this browser. Product data is always fetched fresh. */
const KEY = "cm.recent";
const LIMIT = 8;

export function recentSlugs(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value.filter((item) => typeof item === "string").slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

export function rememberProduct(slug: string) {
  try {
    const next = [slug, ...recentSlugs().filter((item) => item !== slug)].slice(0, LIMIT);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: recently viewed is simply unavailable */
  }
}
