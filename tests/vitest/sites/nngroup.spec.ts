import { describe, test, expect } from "vitest";
import { isNNGroupArticleUrl } from "@/lib/sites/nngroup";

describe("isNNGroupArticleUrl", () => {
  test.each([
    ["https://www.nngroup.com/articles/ten-usability-heuristics/", true],
    ["https://www.nngroup.com/articles/ten-usability-heuristics", true],
    ["https://www.nngroup.com/articles/?asset=articles", false],
    ["https://www.nngroup.com/articles/?asset=articles&page=2", false],
    ["https://www.nngroup.com/articles/", false],
    ["https://www.nngroup.com/articles/author/jakob-nielsen/", false],
    ["https://www.smashingmagazine.com/articles/some-slug/", false],
  ])("isNNGroupArticleUrl(%s) -> %s", (url, expected) => {
    expect(isNNGroupArticleUrl(url)).toBe(expected);
  });
});
