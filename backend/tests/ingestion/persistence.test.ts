import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ query: vi.fn(), clientQuery: vi.fn(), release: vi.fn(), connect: vi.fn() }));
vi.mock("pg", () => ({ Pool: class { query = mocks.query; connect = mocks.connect; } }));
vi.mock("../../src/config/env.js", () => ({ env: { DATABASE_URL: "unused" } }));
import { getArticleEmbeddingState, insertArticleEmbeddings } from "../../services/ingestion/db.js";

const url = "https://example.test/a";
const inputs = [0, 1].map((chunkIndex) => ({ sourceType: "global-rag", content: `chunk ${chunkIndex}`,
  embedding: [0.1], metadata: { url, chunkIndex, chunkCount: 2, sourceTier: "high", evidenceType: "reported" } }));
beforeEach(() => {
  vi.resetAllMocks();
  mocks.query.mockResolvedValue({ rows: [], rowCount: 0 });
  mocks.clientQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  mocks.connect.mockResolvedValue({ query: mocks.clientQuery, release: mocks.release });
});

it("writes all chunks in one transaction on the same client", async () => {
  await insertArticleEmbeddings(url, inputs);
  const sql = mocks.clientQuery.mock.calls.map(([sql]) => sql);
  expect(sql[0]).toBe("BEGIN");
  expect(sql[1]).toContain("pg_advisory_xact_lock");
  expect(sql.filter((s) => s.startsWith("INSERT"))).toHaveLength(2);
  expect(sql.at(-1)).toBe("COMMIT");
  expect(mocks.query).not.toHaveBeenCalled();
  expect(mocks.release).toHaveBeenCalledOnce();
});

it("rolls back if the second insert fails and releases the client", async () => {
  let inserts = 0;
  mocks.clientQuery.mockImplementation(async (sql: string) => {
    if (sql.startsWith("INSERT") && ++inserts === 2) throw new Error("insert failed");
    return { rows: [], rowCount: 0 };
  });
  await expect(insertArticleEmbeddings(url, inputs)).rejects.toThrow("insert failed");
  expect(mocks.clientQuery).toHaveBeenLastCalledWith("ROLLBACK");
  expect(mocks.clientQuery).not.toHaveBeenCalledWith("COMMIT");
  expect(mocks.release).toHaveBeenCalledOnce();
});

it("does not overwrite existing rows under the URL lock", async () => {
  mocks.clientQuery.mockImplementation(async (sql: string) => ({ rows: [], rowCount: sql.startsWith("SELECT 1") ? 1 : 0 }));
  await expect(insertArticleEmbeddings(url, inputs)).rejects.toThrow("não sobrescrever");
  expect(mocks.clientQuery.mock.calls.some(([sql]) => sql.startsWith("INSERT"))).toBe(false);
});

it("rejects an empty batch before connecting", async () => {
  await expect(insertArticleEmbeddings(url, [])).rejects.toThrow("inválido");
  expect(mocks.connect).not.toHaveBeenCalled();
});

it.each([
  [[], "absent"],
  [[{ chunkCount: 2, chunkIndex: 0 }, { chunkCount: 2, chunkIndex: 1 }], "complete"],
  [[{ chunkCount: 2, chunkIndex: 0 }], "legacy-or-partial"],
  [[{ chunkIndex: 0 }], "legacy-or-partial"],
  [[{ chunkCount: 2, chunkIndex: 0 }, { chunkCount: 2, chunkIndex: 0 }], "legacy-or-partial"],
  [[{ chunkCount: 1, chunkIndex: -1 }], "legacy-or-partial"],
])("checks completion markers %j", async (metadata, expected) => {
  mocks.query.mockResolvedValue({ rows: (metadata as object[]).map((m) => ({ metadata: m })) });
  expect(await getArticleEmbeddingState(url)).toBe(expected);
});
