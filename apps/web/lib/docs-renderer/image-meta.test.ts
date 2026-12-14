import assert from "node:assert/strict";
import { test } from "node:test";

import { validateDocImageBytes } from "./image-meta";

function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.byteLength, 0);
  return Buffer.concat([len, Buffer.from(type, "ascii"), Buffer.from(data), Buffer.alloc(4)]);
}

function makePng(width: number, height: number, extraChunks: Buffer[] = []): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), ...extraChunks, pngChunk("IEND", Buffer.alloc(0))]);
}

function makeJpeg(width: number, height: number): Buffer {
  const sof0 = Buffer.alloc(11);
  sof0[0] = 0xff;
  sof0[1] = 0xc0;
  sof0.writeUInt16BE(9, 2);
  sof0[4] = 8;
  sof0.writeUInt16BE(height, 5);
  sof0.writeUInt16BE(width, 7);
  sof0[9] = 1;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof0, Buffer.from([0xff, 0xd9])]);
}

function makeWebpVp8L(width: number, height: number): Buffer {
  const payload = Buffer.alloc(5);
  payload[0] = 0x2f;
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  payload.writeUInt32LE(bits >>> 0, 1);
  const riffSize = Buffer.alloc(4);
  riffSize.writeUInt32LE(4 + 8 + payload.byteLength + (payload.byteLength & 1), 0);
  const chunkSize = Buffer.alloc(4);
  chunkSize.writeUInt32LE(payload.byteLength, 0);
  return Buffer.concat([
    Buffer.from("RIFF", "ascii"),
    riffSize,
    Buffer.from("WEBP", "ascii"),
    Buffer.from("VP8L", "ascii"),
    chunkSize,
    payload,
    Buffer.from([0]),
  ]);
}

function makeWebpVp8X(width: number, height: number, animated: boolean): Buffer {
  const payload = Buffer.alloc(10);
  payload[0] = animated ? 0x02 : 0x00;
  const w = width - 1;
  const h = height - 1;
  payload[4] = w & 0xff;
  payload[5] = (w >> 8) & 0xff;
  payload[6] = (w >> 16) & 0xff;
  payload[7] = h & 0xff;
  payload[8] = (h >> 8) & 0xff;
  payload[9] = (h >> 16) & 0xff;
  const riffSize = Buffer.alloc(4);
  riffSize.writeUInt32LE(4 + 8 + payload.byteLength, 0);
  const chunkSize = Buffer.alloc(4);
  chunkSize.writeUInt32LE(payload.byteLength, 0);
  return Buffer.concat([
    Buffer.from("RIFF", "ascii"),
    riffSize,
    Buffer.from("WEBP", "ascii"),
    Buffer.from("VP8X", "ascii"),
    chunkSize,
    payload,
  ]);
}

test("validateDocImageBytes accepts static PNG, JPEG and WebP images within the pixel limit", () => {
  assert.deepEqual(validateDocImageBytes(makePng(640, 480), "png"), { format: "png", width: 640, height: 480 });
  assert.deepEqual(validateDocImageBytes(makeJpeg(1280, 720), "jpg"), { format: "jpeg", width: 1280, height: 720 });
  assert.deepEqual(validateDocImageBytes(makeJpeg(1280, 720), "jpeg"), { format: "jpeg", width: 1280, height: 720 });
  assert.deepEqual(validateDocImageBytes(makeWebpVp8L(800, 600), "webp"), { format: "webp", width: 800, height: 600 });
  assert.deepEqual(validateDocImageBytes(makeWebpVp8X(1024, 512, false), "webp"), { format: "webp", width: 1024, height: 512 });
});

test("validateDocImageBytes rejects mismatched extensions, animations, oversized images and corrupt headers", () => {
  assert.equal(validateDocImageBytes(makePng(64, 64), "jpg"), null);
  assert.equal(validateDocImageBytes(makeJpeg(64, 64), "png"), null);
  assert.equal(validateDocImageBytes(makePng(64, 64, [pngChunk("acTL", Buffer.alloc(8))]), "png"), null);
  assert.equal(validateDocImageBytes(makeWebpVp8X(64, 64, true), "webp"), null);
  assert.equal(validateDocImageBytes(makePng(5000, 4001), "png"), null);
  assert.equal(validateDocImageBytes(Buffer.from("not an image"), "png"), null);
  assert.equal(validateDocImageBytes(makePng(64, 64).subarray(0, 20), "png"), null);
});
