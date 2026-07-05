// Check that the 'documents' table and 'match_documents' RPC support a publication_date column

import { describe, test, expect, afterAll } from "vitest";
import { supabase } from "@/lib/supabase";

describe("documents table publication_date schema", () => {
  const TEST_URL = `https://example.com/test-publication-date-${Date.now()}`;
  const PUBLICATION_DATE = "2024-01-15";
  const EMBEDDING = new Array(1024).fill(0.1);

  test("should store and retrieve publication_date via match_documents", async () => {
    // 1. Insert a document row with a publication_date
    const { error: insertError } = await supabase.from("documents").insert({
      url: TEST_URL,
      content: "Test content for publication_date schema check",
      title: "Publication Date Schema Test",
      description: "Test description",
      last_modified: new Date().toISOString(),
      chunk_index: 0,
      embedding: EMBEDDING,
      publication_date: PUBLICATION_DATE,
    });

    expect(insertError).toBeNull();

    // 2. Query it back via match_documents (using the same embedding for a guaranteed match)
    const { data: matches, error: matchError } = await supabase.rpc(
      "match_documents",
      {
        query_embedding: EMBEDDING,
        match_threshold: 0.5,
        match_count: 10,
      },
    );

    expect(matchError).toBeNull();
    expect(matches).toBeDefined();

    const match = matches!.find((m) => m.url === TEST_URL);
    expect(match).toBeDefined();
    expect(match!.publication_date).toBe(PUBLICATION_DATE);
  });

  afterAll(async () => {
    await supabase.from("documents").delete().eq("url", TEST_URL);
  });
});
