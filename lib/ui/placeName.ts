/**
 * Rev.03/08: kanonik konum ve ilan adı.
 * Örnek (sistem üretimi) ilanlar "Kayseri Kayseri Merkez — 2289 parsel arsa" biçiminde; il adı tekrarlanıyor ve
 * "2289" gerçek bir parsel numarası değil (sıra numarası). Ekranda "Kayseri / Merkez · Örnek ilan #2289" gösterilir.
 * Gerçek ilanların başlığı ilan sahibinindir; yalnızca baştaki il tekrarı temizlenir.
 */
type PlaceLike = {
  title?: string | null;
  city?: string | null;
  district?: string | null;
  neighborhood?: string | null;
  is_real?: boolean | null;
};

const lc = (s: string) => s.toLocaleLowerCase("tr-TR");

/** "Kayseri Merkez" → "Merkez" (il adı başta tekrarlanıyorsa). */
export function stripCity(part: string | null | undefined, city: string | null | undefined): string {
  const p = (part ?? "").trim();
  const c = (city ?? "").trim();
  if (!p) return "";
  if (c && lc(p).startsWith(lc(c) + " ")) return p.slice(c.length).trim();
  return p;
}

/** "Kayseri / Merkez / B Mah." — boş ve tekrarlı parçalar atlanır. */
export function placeLabel(p: PlaceLike, withNeighborhood = false): string {
  const city = (p.city ?? "").trim();
  const parts = [city, stripCity(p.district, city)];
  if (withNeighborhood) parts.push(stripCity(p.neighborhood, city));
  const out: string[] = [];
  for (const x of parts) if (x && !out.some((o) => lc(o) === lc(x))) out.push(x);
  return out.join(" / ");
}

export function displayTitle(p: PlaceLike): string {
  const t = (p.title ?? "").trim();
  const city = (p.city ?? "").trim();
  const m = t.match(/^(.*?)\s+[—-]\s+(\d+)\s+parsel arsa$/i);
  if (p.is_real !== true && m) return `${placeLabel(p)} · Örnek ilan #${m[2]}`;
  if (city && lc(t).startsWith(lc(city) + " " + lc(city))) return city + t.slice(city.length * 2 + 1);
  return t || placeLabel(p) || "Arsa";
}
