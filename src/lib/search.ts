// Lowercases and strips accents so "Café" matches "cafe". Used for both the
// indexed text (server) and the query (client), so they always agree.
export function normalizeForSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}
