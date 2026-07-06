import { Page } from "@playwright/test";
import { SiteConfig } from "./types";

export async function extractNNGroupPublicationDate(
  page: Page,
): Promise<string | undefined> {
  const raw = await page.evaluate(() => {
    const el = document.querySelector("#gaDataPubDate");
    return el?.textContent?.trim() || null;
  });

  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  return raw;
}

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

export const nngroupSiteConfig: SiteConfig = {
  name: "nngroup",
  entryUrl: "https://www.nngroup.com/articles/?asset=articles#articles",
  isArticleUrl: isNNGroupArticleUrl,
  // Broader than isArticleUrl so pagination links (e.g. ?page=2) stay
  // discoverable even though they aren't articles themselves.
  linkScope: "https://www.nngroup.com/articles/",
  removeQueryParams: false,
  extractPublicationDate: extractNNGroupPublicationDate,
};
