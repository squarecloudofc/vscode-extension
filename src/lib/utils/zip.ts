import { promisify } from "node:util";
import { crc32, deflateRaw } from "node:zlib";

const deflate = promisify(deflateRaw);

/** The API takes zips of up to 100 MB. */
const MAX_BYTES = 100 * 1024 * 1024;
/** Without zip64, the entry count is a 16-bit field. */
const MAX_ENTRIES = 0xffff;
/** Bit 11: names are UTF-8. */
const FLAGS = 0x0800;
const DEFLATE = 8;
const VERSION = 20;

/**
 * A zip built on Node's zlib: deflated files only, no folder entries, the
 * way the CLI sends it. Names use forward slashes. Each file is compressed
 * as it is added, so only the compressed bytes stay in memory.
 */
export class ZipWriter {
  private readonly chunks: Buffer[] = [];
  private readonly directory: Buffer[] = [];
  private count = 0;
  private offset = 0;
  private directorySize = 0;
  private readonly time: number;
  private readonly date: number;

  constructor(now = new Date()) {
    this.time =
      (now.getHours() << 11) |
      (now.getMinutes() << 5) |
      (now.getSeconds() >> 1);
    this.date =
      (Math.max(now.getFullYear() - 1980, 0) << 9) |
      ((now.getMonth() + 1) << 5) |
      now.getDate();
  }

  /** The size of the archive `end()` would return now. */
  get size(): number {
    return this.offset + this.directorySize + 22;
  }

  /** False once the archive is more than one upload carries: check as you add. */
  get fits(): boolean {
    return this.size <= MAX_BYTES && this.count <= MAX_ENTRIES;
  }

  async file(name: string, content: Uint8Array): Promise<void> {
    const path = Buffer.from(name, "utf-8");
    const data = await deflate(content, { level: 6 });

    // Shared by the local header (from its byte 4) and the directory entry.
    const meta = Buffer.alloc(26);
    meta.writeUInt16LE(VERSION, 0);
    meta.writeUInt16LE(FLAGS, 2);
    meta.writeUInt16LE(DEFLATE, 4);
    meta.writeUInt16LE(this.time, 6);
    meta.writeUInt16LE(this.date, 8);
    meta.writeUInt32LE(crc32(content), 10);
    meta.writeUInt32LE(data.length, 14);
    meta.writeUInt32LE(content.length, 18);
    meta.writeUInt16LE(path.length, 22);

    // Comment, disk and attributes stay zero; then where the file starts.
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(this.offset, 10);
    this.directory.push(
      Buffer.from([0x50, 0x4b, 0x01, 0x02, VERSION, 0]),
      meta,
      tail,
      path,
    );
    this.directorySize += 46 + path.length;
    this.count++;

    this.chunks.push(Buffer.from([0x50, 0x4b, 0x03, 0x04]), meta, path, data);
    this.offset += 30 + path.length + data.length;
  }

  end(): Buffer {
    if (!this.fits) throw new RangeError("The zip is over its size limit.");
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(this.count, 8);
    end.writeUInt16LE(this.count, 10);
    end.writeUInt32LE(this.directorySize, 12);
    end.writeUInt32LE(this.offset, 16);
    return Buffer.concat([...this.chunks, ...this.directory, end]);
  }
}
