import assert from "node:assert/strict";
import { test } from "node:test";

import { limiter, paced, pacer } from "../src/lib/utils/pace.ts";

const busy = (e: unknown) => (e as { code?: string }).code === "KEEP_CALM";

test("writes are spaced and a busy refusal waits, then goes on", async () => {
  const waits: number[] = [];
  const sent: string[] = [];
  let refused = false;
  const result = await paced(
    ["a", "b", "c"],
    async (item) => {
      if (item === "b" && !refused) {
        refused = true;
        throw { code: "KEEP_CALM" };
      }
      sent.push(item);
    },
    {
      gapMs: 500,
      retryMs: 5000,
      busy,
      wait: async (ms) => void waits.push(ms),
    },
  );
  assert.deepEqual(result, { done: 3 });
  assert.deepEqual(sent, ["a", "b", "c"]);
  // The busy wait is there, and every later start is spaced (≈ 500 ms).
  assert.ok(waits.includes(5000));
  assert.ok(waits.filter((ms) => ms !== 5000).every((ms) => ms > 400));
});

test("any other failure stops and says how many went", async () => {
  const error = { code: "WRITE_FAILED" };
  const result = await paced(
    [1, 2, 3],
    async (n) => {
      if (n === 3) throw error;
    },
    { gapMs: 0, busy, wait: async () => undefined },
  );
  assert.deepEqual(result, { done: 2, error });
});

test("a refusal that keeps coming stops after the retries", async () => {
  let calls = 0;
  const result = await paced(
    ["x"],
    async () => {
      calls++;
      throw { code: "KEEP_CALM" };
    },
    { gapMs: 0, retries: 2, busy, wait: async () => undefined },
  );
  assert.equal(result.done, 0);
  assert.equal(calls, 3);
});

test("pacer: calls made at once go one by one, spaced, and wait out KEEP_CALM", async () => {
  const waits: number[] = [];
  const order: string[] = [];
  let running = 0;
  let refused = false;
  const run = pacer({
    gapMs: 500,
    retryMs: 5000,
    busy,
    wait: async (ms) => void waits.push(ms),
  });
  const write = (name: string) =>
    run(async () => {
      running++;
      assert.equal(running, 1, "one write at a time");
      await Promise.resolve();
      running--;
      if (name === "b" && !refused) {
        refused = true;
        throw { code: "KEEP_CALM" };
      }
      order.push(name);
      return name;
    });
  // Save All: every editor's write at the same moment.
  assert.deepEqual(await Promise.all(["a", "b", "c"].map(write)), [
    "a",
    "b",
    "c",
  ]);
  assert.deepEqual(order, ["a", "b", "c"]);
  assert.ok(waits.includes(5000));
  assert.ok(waits.filter((ms) => ms !== 5000).every((ms) => ms > 400));
});

test("pacer: a failure rejects its own call only", async () => {
  const run = pacer({ gapMs: 0, busy, wait: async () => undefined });
  const failed = run(async () => {
    throw { code: "WRITE_FAILED" };
  });
  await assert.rejects(failed, { code: "WRITE_FAILED" });
  assert.equal(await run(async () => "next"), "next");
});

test("a limiter runs at most its number at once, in order, past a failure", async () => {
  const limit = limiter(4);
  let running = 0;
  let peak = 0;
  const started: number[] = [];
  const gates: (() => void)[] = [];
  const calls = Array.from({ length: 10 }, (_, i) =>
    limit(async () => {
      started.push(i);
      peak = Math.max(peak, ++running);
      await new Promise<void>((open) => gates.push(open));
      running--;
      if (i === 1) throw new Error("refused");
      return i;
    }).catch((error: Error) => error.message),
  );
  // Each finished read frees one slot for the next in line.
  for (let i = 0; i < 10; i++) {
    await new Promise((tick) => setTimeout(tick));
    assert.equal(running, Math.min(4, 10 - i), `in flight after ${i} done`);
    gates[i]?.();
  }
  assert.deepEqual(await Promise.all(calls), [
    0,
    "refused",
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
  ]);
  assert.equal(peak, 4);
  assert.deepEqual(started, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
