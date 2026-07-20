import { ArticleUrlMatcher, PublicationDateExtractor } from "@/lib/crawler";

export interface SiteConfig {
  name: string;
  entryUrl: string;
  isArticleUrl: (url: string) => boolean;
  // Filters which discovered links get enqueued at all; broader than
  // isArticleUrl since pagination/list pages must stay discoverable.
  linkScope?: ArticleUrlMatcher;
  removeQueryParams?: boolean;
  extractPublicationDate: PublicationDateExtractor;
}
