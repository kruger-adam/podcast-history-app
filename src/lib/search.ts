// Lowercases, strips accents ("Café" → "cafe"), straightens curly quotes
// (so "didn't" matches "didn’t") and turns any whitespace into a space.
// Works one character at a time, so it can also be applied per character
// when mapping matches back to positions in the page text.
export function normalizeForSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s/g, " ")
    .toLowerCase();
}

// normalizeForSearch plus collapsed runs of spaces, for whole strings: the
// indexed text (server) and the query (client), so they always agree.
export function normalizeText(s: string): string {
  return normalizeForSearch(s).replace(/ +/g, " ").trim();
}
