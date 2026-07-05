export function isNNGroupArticleUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.hostname !== "www.nngroup.com") return false;

  const segments = parsed.pathname.split("/").filter(Boolean);
  return segments.length === 2 && segments[0] === "articles";
}
