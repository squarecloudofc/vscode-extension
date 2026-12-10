import assert from "node:assert/strict";
import { test } from "node:test";

import { needsCount, needsYou, PLAN_DUE_MS } from "../src/lib/needs.ts";

type State = Parameters<typeof needsYou>[0];

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 10);

const state = (
  apps: [id: string, name: string, running?: boolean][],
  favorites: string[],
  planEnds: number | null = null,
) =>
  ({
    favorited: new Set(favorites),
    applications: new Map(apps.map(([id, name]) => [id, { id, name }])),
    statuses: new Map(
      apps
        .filter(([, , running]) => running !== undefined)
        .map(([id, , running]) => [id, { id, running }]),
    ),
    user: { plan: { name: "pro-16", duration: planEnds } },
  }) as unknown as State;

test("only favorites that answered as stopped need you, by name", () => {
  const needs = needsYou(
    state(
      [
        ["a", "worker", false],
        ["b", "mailer", false],
        ["c", "site", true],
        ["d", "cron"],
        ["e", "not-a-favorite", false],
      ],
      ["a", "b", "c", "d", "gone"],
    ),
    NOW,
  );
  assert.deepEqual(needs.stopped, [
    { id: "b", name: "mailer" },
    { id: "a", name: "worker" },
  ]);
  assert.equal(needs.planDays, undefined);
  assert.equal(needsCount(needs), 2);
});

test("a plan counts once a saved card would have renewed it, and not once it has ended", () => {
  const days = (ends: number | null) =>
    needsYou(state([], [], ends), NOW).planDays;
  assert.equal(days(null), undefined);
  // Still in the days a card renews it in: an account that renews by itself.
  assert.equal(days(NOW + 5 * DAY), undefined);
  assert.equal(days(NOW + 3 * DAY), undefined);
  assert.equal(days(NOW + PLAN_DUE_MS + 1), undefined);
  assert.equal(days(NOW + PLAN_DUE_MS), 2);
  assert.equal(days(NOW + DAY + 1000), 1);
  assert.equal(days(NOW + DAY / 2), 0);
  assert.equal(days(NOW - DAY), undefined);
  assert.equal(needsCount(needsYou(state([], [], NOW + DAY), NOW)), 1);
});

test("nothing stopped and no plan near its end is a count of zero", () => {
  const needs = needsYou(state([["a", "site", true]], ["a"]), NOW);
  assert.deepEqual(needs, { stopped: [], planDays: undefined });
  assert.equal(needsCount(needs), 0);
});
