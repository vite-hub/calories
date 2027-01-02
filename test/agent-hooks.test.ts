import assert from "node:assert/strict";
import { afterAll, beforeAll, test, vi } from "vitest";

import agent from "../server/agents/calories/agent.ts";
import { photoPreview } from "../server/utils/photo-preview.ts";

const { serve, waitUntil } = vi.hoisted(() => ({ serve: vi.fn(), waitUntil: vi.fn() }));
vi.mock("cloudflare:workers", () => ({ waitUntil }));
vi.mock("vite-hub/blob", () => ({ blob: { serve } }));

const finish = agent.hooks["agent:finish"];
const fixtureEnv = {
  VITEHUB_APP_URL: "https://calories.example",
  VITEHUB_OPENROUTER_API_KEY: "test-key",
  VITEHUB_TELEGRAM_ALLOWED_USER_ID: "42",
  VITEHUB_TELEGRAM_BOT_TOKEN: "test-token",
};
const previousEnv = Object.fromEntries(Object.keys(fixtureEnv).map(key => [key, process.env[key]]));
beforeAll(() => Object.assign(process.env, fixtureEnv));
afterAll(() => {
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function replyFor(overrides: Record<string, unknown> = {}) {
  // Hooks format the reply; database verification belongs to the Agent's instructions.
  return finish({
    invocation: {},
    reply: (text: string) => text,
    text: "  Meal recorded.  ",
    toolResults: [],
    ...overrides,
  } as unknown as Parameters<typeof finish>[0]);
}

test("the Agent has an explicit invocation journal outside the Console runtime", () => {
  assert.ok(agent.invocations);
});

test("the finish hook formats the reply, configured dashboard, and invocation cost", async () => {
  assert.equal(await replyFor({ invocation: { usage: { cost: { display: "$0.002" } } } }),
    "Meal recorded.\n\nDashboard: https://calories.example/dashboard\n\n$0.002");
});

test("the finish hook does not depend on a particular SQL result shape", async () => {
  for (const output of [[{ id: "one" }, { id: "two" }], [], null]) {
    assert.equal(await replyFor({ toolResults: [{ toolName: "db_query", output }] }),
      "Meal recorded.\n\nDashboard: https://calories.example/dashboard\n\nCost unavailable");
  }
});

test("the finish hook removes message headers and reply lines the model copied", async () => {
  const text = [
    "[Tue 2026-10-13 18:27:00 +02:00 · msg 109320 · photo AQAD]",
    "↪ replying to your msg 109315 (Tue 18:07): \"Both?\"",
    "[Tue 2026-10-13 18:27:01 +02:00 · msg 109321] Saved the red lemonade.",
  ].join("\n");
  assert.equal(await replyFor({ text }),
    "Saved the red lemonade.\n\nDashboard: https://calories.example/dashboard\n\nCost unavailable");
});

test("an empty model reply does not claim that a meal was saved", async () => {
  assert.equal(await replyFor({ text: " " }),
    "No reply was returned. Check the dashboard for the result.\n\nDashboard: https://calories.example/dashboard\n\nCost unavailable");
});

test("the finish hook prepares the saved photos in the background, one at a time", async () => {
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  const started: string[] = [];
  const pending: PromiseWithResolvers<Response>[] = [];
  serve.mockImplementation((_request: Request, path: string, options: { variant: unknown }) => {
    assert.equal(options.variant, photoPreview);
    started.push(path);
    pending.push(Promise.withResolvers<Response>());
    return pending.at(-1)!.promise;
  });
  const reply = await replyFor({
    toolResults: [
      { toolName: "blob_edit", input: { operation: "put", pathname: "meals/one/original" } },
      { toolName: "blob_edit", input: { operation: "delete", pathname: "meals/old/original" } },
      { toolName: "db_exec", input: { statement: "INSERT INTO meals" } },
      { toolName: "blob_edit", input: { operation: "put", pathname: "meals/two/original" } },
    ],
  });

  assert.match(String(reply), /^Meal recorded\./);
  assert.deepEqual(started, ["meals/one/original"]);
  pending[0]!.reject(new Error("not an image"));
  await vi.waitFor(() => assert.deepEqual(started, ["meals/one/original", "meals/two/original"]));
  pending[1]!.resolve(new Response());
  await vi.waitFor(() => assert.equal(waitUntil.mock.calls.length, 1));
  await waitUntil.mock.calls[0]![0];
});

test("the error hook explains possible persistence and provides a diagnostic reference", async () => {
  const error = agent.hooks["agent:error"];
  const output = await error({
    error: new Error("test failure"),
    invocation: { traceId: "test-trace" },
    reply: (text: string) => text,
  } as unknown as Parameters<typeof error>[0]);
  assert.match(output, /may have saved the meal before the failure/);
  assert.match(output, /Dashboard: https:\/\/calories.example\/dashboard/);
  assert.match(output, /Reference: test-trace/);
});
