import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, inflateRawSync } from "node:zlib";

import { ZipWriter } from "../src/lib/utils/zip.ts";

/** Reads a zip back through its central directory, checking each CRC. */
function entries(zip: Buffer): Map<string, Buffer> {
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  assert.equal(at + zip.readUInt32LE(end + 12), end);

  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString("utf-8", at + 46, at + 46 + nameLength);
    const local = zip.readUInt32LE(at + 42);
    assert.equal(zip.readUInt32LE(local), 0x04034b50);
    // The local header repeats the directory's fields, name included.
    assert.deepEqual(
      zip.subarray(local + 4, local + 30),
      zip.subarray(at + 6, at + 32),
    );
    const data = local + 30 + nameLength;
    const content = inflateRawSync(zip.subarray(data, data + size));
    assert.equal(content.length, zip.readUInt32LE(at + 24));
    assert.equal(crc32(content), zip.readUInt32LE(at + 16));
    files.set(name, content);
    at += 46 + nameLength;
  }
  assert.equal(at, end);
  return files;
}

test("a zip reads back with the same names and bytes", async () => {
  const zip = new ZipWriter();
  const big = Buffer.alloc(200_000, "squarecloud ");
  await zip.file("squarecloud.app", Buffer.from("MAIN=index.js\n"));
  await zip.file("src/páginas/início.js", big);
  await zip.file("empty.txt", Buffer.alloc(0));

  const size = zip.size;
  const buffer = zip.end();
  assert.equal(buffer.length, size);
  assert.ok(buffer.length < big.length, "deflated");

  const files = entries(buffer);
  assert.deepEqual(
    [...files.keys()],
    ["squarecloud.app", "src/páginas/início.js", "empty.txt"],
  );
  assert.equal(files.get("squarecloud.app")?.toString(), "MAIN=index.js\n");
  assert.ok(files.get("src/páginas/início.js")?.equals(big));
});

test("a zip stops fitting past 65,535 entries", async () => {
  const zip = new ZipWriter();
  const empty = Buffer.alloc(0);
  for (let i = 0; i < 0xffff; i++) await zip.file(String(i), empty);
  assert.ok(zip.fits);
  await zip.file("one-more", empty);
  assert.ok(!zip.fits);
  assert.throws(() => zip.end(), RangeError);
});
