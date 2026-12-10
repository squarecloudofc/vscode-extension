import assert from "node:assert/strict";
import { test } from "node:test";

import {
  crumbs,
  downloadsPercent,
  folderName,
  objectName,
  uploadName,
  uploadPrefix,
  usageCeiling,
} from "../src/webview/lib/blob.ts";

test("object and folder names as people read them", () => {
  assert.equal(objectName("pub/123/docs/report.pdf"), "report.pdf");
  assert.equal(objectName("prv/123/a~e1767225600.tar.gz"), "a.tar.gz");
  assert.equal(objectName("legacy.png"), "legacy.png");
  assert.equal(folderName("docs/2026/", "docs/"), "2026");
  assert.equal(folderName("avatars/", ""), "avatars");
});

test("breadcrumbs and the prefix an upload takes", () => {
  assert.deepEqual(crumbs(""), []);
  assert.deepEqual(crumbs("docs/2026/"), [
    { name: "docs", prefix: "docs/" },
    { name: "2026", prefix: "docs/2026/" },
  ]);
  assert.equal(uploadPrefix(""), undefined);
  assert.equal(uploadPrefix("docs/2026/"), "docs/2026");
});

test("a local file's name becomes a valid object name", () => {
  assert.equal(uploadName("photo.png"), "photo");
  assert.equal(uploadName("archive.tar.gz"), "archive");
  assert.equal(uploadName("my report (final).pdf"), "my_report_final_");
  assert.equal(uploadName(".env"), "file");
  assert.equal(uploadName("README"), "README");
  assert.equal(uploadName("build-ex12.zip"), "build_ex12");
  assert.equal(uploadName(`${"a".repeat(200)}.txt`).length, 128);
});

test("the usage bar fills against the overage limit only while overage is on", () => {
  const GB = 1_000_000_000;
  const plan = { included: GB };
  assert.equal(usageCeiling({ plan }), GB);
  assert.equal(
    usageCeiling({ plan, overage: { enabled: false, limit: GB } }),
    GB,
  );
  assert.equal(
    usageCeiling({ plan, overage: { enabled: true, limit: 6 * GB } }),
    6 * GB,
  );
  // Paused for an unpaid invoice: the API brings the limit back down itself.
  assert.equal(
    usageCeiling({ plan, overage: { enabled: true, limit: GB } }),
    GB,
  );
});

test("the downloads bar fills with whichever daily limit is closer", () => {
  const limits = { limitBytes: 2_000, limitCount: 50_000 };
  // Bytes ahead, then the count ahead.
  assert.equal(downloadsPercent({ bytes: 1_000, count: 5_000, ...limits }), 50);
  assert.equal(downloadsPercent({ bytes: 100, count: 50_000, ...limits }), 100);
  // Nothing stored: no bytes limit, so the count alone.
  assert.equal(
    downloadsPercent({
      bytes: 0,
      count: 12_500,
      limitBytes: 0,
      limitCount: 50_000,
    }),
    25,
  );
  // No limit at all: no bar.
  assert.equal(
    downloadsPercent({ bytes: 5, count: 1, limitBytes: 0, limitCount: 0 }),
    undefined,
  );
});
