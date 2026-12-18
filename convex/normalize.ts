/**
 * Normalize a URL for duplicate detection: lowercase host, strip "www.",
 * drop tracking params and fragment, remove trailing slash.
 * Returns null when the input is not a valid http(s) URL.
 */
export function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.protocol = "https:";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    url.hash = "";
    const tracking = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "source"];
    for (const key of tracking) url.searchParams.delete(key);
    url.searchParams.sort();
    let path = url.pathname.replace(/\/+$/, "");
    if (path === "") path = "/";
    const query = url.searchParams.toString();
    return `https://${url.hostname}${path}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}
