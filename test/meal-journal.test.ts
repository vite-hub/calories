import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { useCollection } from "vite-hub/source/client";
import { afterEach, beforeEach, test, vi } from "vitest";

import { useMealJournal } from "../app/composables/useMealJournal.ts";
import { groupMealsByDay } from "../app/utils/meal.ts";

const require = createRequire(import.meta.url);
const { computed, effectScope, nextTick, ref, watch } = createRequire(require.resolve("nuxt/package.json"))("vue");

const pageSize = 50;
const now = new Date(2026, 9, 7, 23);
let perDay: number;
let count: number;
let offline: boolean;
let requests: string[];
let scope: { run: <T>(run: () => T) => T; stop: () => void };

beforeEach(() => {
  perDay = 4;
  count = 333;
  offline = false;
  requests = [];
  scope = effectScope();
  for (const [name, value] of Object.entries({ computed, groupMealsByDay, useCollection, watch, window: {} })) vi.stubGlobal(name, value);
  vi.stubGlobal("fetch", async (url: string) => {
    const cursor = new URL(url, "http://localhost").searchParams.get("cursor") ?? "0";
    requests.push(cursor);
    if (offline) throw new TypeError("Failed to fetch");
    const start = Number(cursor);
    const end = Math.min(start + pageSize, count);
    return Response.json({
      items: Array.from({ length: end - start }, (_, offset) => meal(start + offset)),
      nextCursor: end < count ? String(end) : null,
    });
  });
});

afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
});

function meal(index: number) {
  const createdAt = new Date(2026, 9, 7 - Math.floor(index / perDay), 20 - (index % perDay));
  return { createdAt: createdAt.toISOString(), id: `m${index}`, items: [], totalCalories: 100, totalProtein: 10 };
}

async function open(linkedMealId?: string) {
  const journal = scope.run(() => useMealJournal(ref(linkedMealId), ref(now)));
  await settle(journal);
  return journal;
}

/** Waits until nothing loads and nothing is about to. */
async function settle(journal: ReturnType<typeof useMealJournal>) {
  await vi.waitFor(async () => {
    assert.equal(journal.loading.value, false);
    await nextTick();
    assert.equal(journal.loading.value, false);
  });
}

function mealCount(journal: ReturnType<typeof useMealJournal>) {
  return journal.days.value.reduce((sum, day) => sum + day.meals.length, 0);
}

test("the first page shows without waiting for older meals", async () => {
  const journal = await open();
  assert.deepEqual(requests, ["0"]);
  assert.equal(mealCount(journal), 50);
  assert.equal(journal.recentDays.value.length, 7);
});

test("a day split across two pages is partial until the rest arrives", async () => {
  const journal = await open();
  // 50 meals at 4 a day: the 13th day has only 2 of its 4 meals.
  assert.deepEqual(journal.days.value.filter(day => day.partial).map(day => day.meals.length), [2]);
  const splitDay = journal.days.value.at(-1)!.key;

  await journal.loadMore();
  const day = journal.days.value.find(({ key }) => key === splitDay)!;
  assert.deepEqual([day.partial, day.meals.length, day.calories], [false, 4, 400]);
});

test("the oldest day is complete once every meal is loaded", async () => {
  count = 51;
  const journal = await open();
  await journal.loadMore();
  assert.equal(journal.hasMore.value, false);
  assert.ok(journal.days.value.every(day => !day.partial));
});

test("pages load until there are seven days to jump to", async () => {
  perDay = 20;
  const journal = await open();
  assert.equal(journal.recentDays.value.length, 7);
  assert.deepEqual(requests, ["0", "50", "100"]);
});

test("a linked older meal loads pages until it is found", async () => {
  const journal = await open("m170");
  assert.deepEqual(requests, ["0", "50", "100", "150"]);
  assert.equal(journal.searching.value, false);
  assert.ok(journal.days.value.some(day => day.meals.some(({ id }) => id === "m170")));
});

test("a linked meal that does not exist stops at the end of the journal", async () => {
  const journal = await open("deleted");
  assert.equal(requests.length, 7);
  assert.equal(journal.searching.value, false);
  assert.equal(mealCount(journal), 333);
});

test("a failed page keeps the loaded meals, and retry resumes from it", async () => {
  const journal = await open();
  offline = true;
  await journal.loadMore();
  await settle(journal);
  assert.ok(journal.error.value);
  assert.equal(mealCount(journal), 50);
  assert.equal(journal.canLoadMore.value, false);

  offline = false;
  await journal.retry();
  assert.deepEqual(requests, ["0", "50", "50"]);
  assert.equal(mealCount(journal), 100);
});

test("a search that fails waits for retry, then continues", async () => {
  offline = true;
  const search = await open("m70");
  assert.deepEqual(requests, ["0"]);
  offline = false;
  await search.retry();
  await settle(search);
  assert.deepEqual(requests, ["0", "0", "50"]);
  assert.equal(mealCount(search), 100);
});
