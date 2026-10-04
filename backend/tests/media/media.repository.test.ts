import "dotenv/config";
import { Pool } from "pg";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import { env } from "../../src/config/env.js";
import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";
import {
  insertMediaAsset,
  findMediaAssetsByUserIdQuery,
  findVideoChunksByTagsQuery,
} from "../../domains/media/media.repository.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userId: string;
let createdAssetId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const user = await createUser({
    email: `media-repo-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Media Repository Test User",
  });

  userId = user.id;
});

afterAll(async () => {
  await cleanupPool.query(
    `DELETE FROM video_chunks WHERE user_id = $1`,
    [userId]
  );
  await cleanupPool.query(
    `DELETE FROM user_assets WHERE user_id = $1`,
    [userId]
  );

  if (userId) {
    await deleteUser(userId);
  }

  await cleanupPool.end();
});

describe("media.repository", () => {
  it("inserts a media asset successfully", async () => {
    const asset = await insertMediaAsset(
      userId,
      "test-clip.mp4",
      "/uploads/test-clip.mp4",
      "video/mp4",
      45
    );

    expect(asset).toHaveProperty("id");
    expect(asset.user_id).toBe(userId);
    expect(asset.file_name).toBe("test-clip.mp4");
    expect(asset.storage_path).toBe("/uploads/test-clip.mp4");
    expect(asset.file_type).toBe("video/mp4");
    expect(Number(asset.duration_seconds)).toBe(45);

    createdAssetId = asset.id;
  });

  it("retrieves media assets by user id", async () => {
    const assets = await findMediaAssetsByUserIdQuery(userId);

    expect(assets.length).toBeGreaterThanOrEqual(1);
    expect(assets[0].user_id).toBe(userId);
    expect(assets[0].file_name).toBe("test-clip.mp4");
  });

  it("returns an empty array when user has no media assets", async () => {
    const uniqueSuffix = Date.now();
    const otherUser = await createUser({
      email: `empty-media-${uniqueSuffix}@example.com`,
      passwordHash: "test-password-hash",
      name: "Empty Media User",
    });

    try {
      const assets = await findMediaAssetsByUserIdQuery(otherUser.id);
      expect(assets).toEqual([]);
    } finally {
      await deleteUser(otherUser.id);
    }
  });

  it("filters video chunks by tags using array overlap", async () => {
    await cleanupPool.query(
      `
        INSERT INTO video_chunks (
          asset_id,
          user_id,
          chunk_index,
          start_time,
          end_time,
          duration_seconds,
          theme_tags
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [
        createdAssetId,
        userId,
        0,
        0.0,
        15.0,
        15,
        ["action", "gaming"],
      ]
    );

    const chunks = await findVideoChunksByTagsQuery(userId, ["gaming"]);

    expect(chunks.length).toBeGreaterThanOrEqual(1);
    expect(chunks[0].user_id).toBe(userId);
    expect(chunks[0].theme_tags).toContain("gaming");
  });
});