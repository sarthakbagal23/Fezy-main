import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32, createZip } from "./zip";

/** Reads entries back by walking the central directory, like an unzip tool. */
function readZip(zip: Uint8Array): Array<{ name: string; data: Buffer; crc: number }> {
  const buf = Buffer.from(zip);
  const end = buf.length - 22;
  expect(buf.readUInt32LE(end)).toBe(0x06054b50);

  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const entries = [];

  for (let i = 0; i < count; i += 1) {
    expect(buf.readUInt32LE(at)).toBe(0x02014b50);
    const method = buf.readUInt16LE(at + 10);
    const crc = buf.readUInt32LE(at + 16);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLength);

    expect(buf.readUInt32LE(local)).toBe(0x04034b50);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    entries.push({ name, crc, data: method === 0 ? raw : inflateRawSync(raw) });
    at += 46 + nameLength;
  }

  return entries;
}

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("createZip", () => {
  it("round-trips entries with correct names, contents and checksums", () => {
    const files = [
      { name: "slide-01.png", data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]) },
      { name: "slide-02.png", data: new TextEncoder().encode("second slide") }
    ];

    const entries = readZip(createZip(files, new Date(2026, 9, 31, 12, 0, 0)));

    expect(entries.map((e) => e.name)).toEqual(["slide-01.png", "slide-02.png"]);
    entries.forEach((entry, i) => {
      expect(new Uint8Array(entry.data)).toEqual(files[i].data);
      expect(entry.crc).toBe(crc32(files[i].data));
    });
  });

  it("produces a valid empty archive", () => {
    expect(readZip(createZip([]))).toEqual([]);
  });
});
