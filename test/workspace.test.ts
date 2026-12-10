import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addDaysYmd,
  databaseReach,
  endOfLocalDay,
  isWorkspaceIcon,
  isWorkspaceName,
  sharedId,
  ymdOf,
} from "../src/webview/lib/workspace.ts";

test("a shared resource's id splits into its halves", () => {
  assert.deepEqual(sharedId("0f1e2d3c"), { id: "0f1e2d3c" });
  assert.deepEqual(sharedId("0f1e2d3c-a1b2"), {
    id: "0f1e2d3c",
    workspace: "a1b2",
  });
});

test("each role reaches what the API lets it on a shared database", () => {
  const none = { power: false, data: false, admin: false, owner: false };
  assert.deepEqual(databaseReach("view"), none);
  assert.deepEqual(databaseReach("manager"), { ...none, power: true });
  assert.deepEqual(databaseReach("maintain"), {
    ...none,
    power: true,
    data: true,
  });
  // Restore and credential resets stay with the admin.
  assert.deepEqual(databaseReach("admin"), {
    power: true,
    data: true,
    admin: true,
    owner: false,
  });
  assert.equal(databaseReach("owner").owner, true);
  // A role newer than this, or a key of Object.prototype: read only.
  assert.deepEqual(databaseReach("auditor"), none);
  assert.deepEqual(databaseReach("constructor"), none);
});

test("only icons from the API's lists pass", () => {
  assert.ok(isWorkspaceIcon({ name: "rocket", color: "teal" }));
  assert.ok(!isWorkspaceIcon({ name: "rocket", color: "black" }));
  assert.ok(!isWorkspaceIcon({ name: "anchor", color: "teal" }));
  assert.ok(!isWorkspaceIcon(null));
});

test("a member's deadline is the end of the local day picked", () => {
  const now = new Date(2026, 11, 10, 15, 0);
  assert.equal(addDaysYmd(0, now), "2026-12-10");
  assert.equal(addDaysYmd(30, now), "2027-01-09");
  const end = endOfLocalDay("2026-12-31");
  assert.ok(end);
  assert.equal(new Date(end).getHours(), 23);
  assert.equal(ymdOf(end), "2026-12-31");
  assert.equal(endOfLocalDay(""), undefined);
  assert.equal(endOfLocalDay("2026-02-31"), undefined);
  assert.equal(endOfLocalDay("tomorrow"), undefined);
});

test("a workspace's name takes accents, not punctuation", () => {
  assert.ok(isWorkspaceName("Acme team"));
  assert.ok(isWorkspaceName("Agência São_Paulo-2"));
  assert.ok(!isWorkspaceName(""));
  assert.ok(!isWorkspaceName(" - "));
  assert.ok(!isWorkspaceName("a".repeat(33)));
  assert.ok(!isWorkspaceName("team!"));
});
