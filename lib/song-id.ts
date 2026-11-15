export function slugPart(value: string): string {
  const slug = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "item";
}

export function songSlug(artist: string, title: string): string {
  return `${slugPart(artist)}-${slugPart(title)}`.slice(0, 80);
}

export function composeArtistId(board: string, slug: string): string {
  return `${board}:${slug}`;
}

export function splitArtistId(id: string): { board: string | null; slug: string } {
  const index = id.indexOf(":");
  if (index <= 0) return { board: null, slug: id };
  return { board: id.slice(0, index), slug: id.slice(index + 1) };
}

export function isArtistId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 96) return false;
  return /^[\p{L}\p{N}_.:-]+$/u.test(trimmed);
}
