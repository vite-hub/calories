import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-sqlite";
import { H3 } from "nitro/h3";
import { beforeEach, test, vi } from "vitest";
import database from "../server/databases/default/index.ts";

const { schema } = database;
const db = drizzle(":memory:");
for (const migration of ["20260822064325_create_meals", "20261014130745_add_meal_photo_file_id"]) {
  const file = new URL(`../server/databases/default/migrations/${migration}/migration.sql`, import.meta.url);
  db.$client.exec(readFileSync(file, "utf8"));
}

vi.doMock("vite-hub/database", async importOriginal => ({
  ...await importOriginal<typeof import("vite-hub/database")>(),
  useDatabase: () => ({ db, schema }),
}));
vi.doMock("vite-hub/blob", () => ({
  blob: {
    serve: async (_request: Request, _path: string, options: { cacheControl: string }) =>
      new Response("photo", { headers: { "cache-control": options.cacheControl } }),
  },
}));

const { default: handler } = await import("../server/api/meals/[id]/photo.get.ts");
const { meals } = await import("../server/collections/meals.ts");
const app = new H3().get("/api/meals/:id/photo", handler);

const shortCache = "public, max-age=300, must-revalidate";
const longCache = "private, max-age=86400, stale-while-revalidate=518400";

async function listedUrl() {
  const url = (await meals.page({ query: {} })).items[0]?.photoUrl;
  assert.ok(url);
  return url;
}

async function setPhotoId(photoFileId: string | null) {
  await db.update(schema.meals).set({ photoFileId }).where(eq(schema.meals.id, "tg_1"));
}

async function cacheControl(url: string) {
  return (await app.request(url)).headers.get("cache-control");
}

beforeEach(async () => {
  await db.delete(schema.meals);
  await db.insert(schema.meals).values({ id: "tg_1", photoFileId: "AQADfirst", photoPath: "meals/tg_1/original" });
});

test("the listed photo URL is kept by the browser and by no shared cache", async () => {
  assert.equal(await cacheControl(await listedUrl()), longCache);
});

test("a new photo at the same path gets a new URL, and the old one is no longer kept", async () => {
  const before = await listedUrl();
  await setPhotoId("AQADsecond");

  assert.notEqual(await listedUrl(), before);
  assert.equal(await cacheControl(await listedUrl()), longCache);
  assert.equal(await cacheControl(before), shortCache);
});

test("a photo saved without a photo ID still gets a URL that changes when one arrives", async () => {
  await setPhotoId(null);
  const before = await listedUrl();
  assert.equal(await cacheControl(before), longCache);

  await setPhotoId("AQADfirst");
  assert.notEqual(await listedUrl(), before);
});

test("a URL with a wrong version or none keeps the short cache time", async () => {
  assert.equal(await cacheControl("/api/meals/tg_1/photo"), shortCache);
  assert.equal(await cacheControl("/api/meals/tg_1/photo?v=wrong"), shortCache);
});

test("the photo of a deleted meal is not served or kept", async () => {
  const url = await listedUrl();
  await db.delete(schema.meals);

  const response = await app.request(url);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("cache-control"), null);
});

test("the photo URL shows neither the stored path nor the photo ID", async () => {
  assert.match(await listedUrl(), /^\/api\/meals\/tg_1\/photo\?v=[\da-f]{16}$/);
});
