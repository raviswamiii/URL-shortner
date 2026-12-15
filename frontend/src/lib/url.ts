/**
 * Returns true when `value` is an absolute http(s) URL with a dotted host name,
 * which is what a link shortener can redirect to.
 */
export function isShortenableUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  const isWebProtocol = url.protocol === "http:" || url.protocol === "https:";
  return isWebProtocol && url.hostname.includes(".");
}
