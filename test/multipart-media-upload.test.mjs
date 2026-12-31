import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_PARALLEL_PARTS,
  fileIdentity,
  multipartResumeKey,
  uploadMultipartParts,
} from "../src/services/multipartMediaUpload.js";

const fileOf = (bytes) => {
  const file = new Blob([Uint8Array.from(bytes)], { type: "video/mp4" });
  Object.defineProperties(file, { name: { value: "fixture.mp4" }, lastModified: { value: 1234 } });
  return file;
};

test("envía cuatro partes como máximo, reintenta solo la parte fallida y conserva progreso", async () => {
  const file = fileOf([1, 2, 3, 4, 5, 6]);
  const session = { partSize: 1, partCount: 6, uploadUrlTemplate: "https://gateway.test/parts/{partNumber}" };
  const calls = new Map();
  let active = 0;
  let peak = 0;
  const progress = [];
  const result = await uploadMultipartParts({
    file,
    session,
    fetchImpl: async (url) => {
      const part = Number(url.split("/").at(-1));
      calls.set(part, (calls.get(part) || 0) + 1);
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      if (part === 2 && calls.get(part) === 1) return new Response("retry", { status: 503 });
      return Response.json({ etag: `etag-${part}` });
    },
    onProgress: (sent) => progress.push(sent),
  });
  assert.equal(peak, MAX_PARALLEL_PARTS);
  assert.equal(calls.get(2), 2);
  assert.deepEqual([...calls.keys()].sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(result.paused, false);
  assert.equal(result.parts.length, 6);
  assert.equal(progress.at(-1), file.size);
});

test("reanuda por partes confirmadas, y conserva identidad local sin almacenar el archivo", async () => {
  const file = fileOf([1, 2, 3]);
  const calls = [];
  const result = await uploadMultipartParts({
    file,
    session: { partSize: 1, partCount: 3, uploadUrlTemplate: "https://gateway.test/{partNumber}" },
    uploadedParts: [{ partNumber: 1, size: 1, etag: "already", sha256: "fixture" }],
    fetchImpl: async (url) => {
      calls.push(url);
      return Response.json({ etag: "new" });
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(result.parts.length, 3);
  assert.equal(multipartResumeKey("content-1"), "afterstage:multipart:content-1");
  assert.deepEqual(fileIdentity(file), { name: "fixture.mp4", size: 3, type: "video/mp4", lastModified: 1234 });
});

test("pausar deja partes confirmadas para reanudación", async () => {
  const controller = new AbortController();
  const file = fileOf([1, 2, 3]);
  let started = false;
  const pending = uploadMultipartParts({
    file,
    session: { partSize: 1, partCount: 3, uploadUrlTemplate: "https://gateway.test/{partNumber}" },
    signal: controller.signal,
    fetchImpl: async (_url, { signal }) =>
      new Promise((resolve, reject) => {
        started = true;
        signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        setTimeout(() => resolve(Response.json({ etag: "ok" })), 30);
      }),
  });
  while (!started) await new Promise((resolve) => setTimeout(resolve, 1));
  controller.abort();
  const result = await pending;
  assert.equal(result.paused, true);
});

test("usa URLs S3 por parte, envía el checksum firmado y lee ETag desde CORS", async () => {
  const file = fileOf([1, 2, 3]);
  const presigns = [];
  const fetches = [];
  const result = await uploadMultipartParts({
    file,
    session: { partSize: 1, partCount: 3, partUploadMode: "presigned", uploadUrlTemplate: "" },
    getPartUploadUrl: async (partNumber, size, sha256) => {
      presigns.push({ partNumber, size, sha256 });
      return {
        url: `https://upload.example.test/bucket/object?partNumber=${partNumber}`,
        headers: { "x-amz-checksum-sha256": `checksum-${sha256}` },
      };
    },
    fetchImpl: async (url, init) => {
      fetches.push({ url, init });
      return new Response(null, {
        status: 200,
        headers: { ETag: `etag-${new URL(url).searchParams.get("partNumber")}` },
      });
    },
  });
  assert.equal(result.paused, false);
  assert.equal(result.parts.length, 3);
  assert.equal(presigns.length, 3);
  assert.equal(fetches.length, 3);
  assert.match(fetches[0].init.headers["x-amz-checksum-sha256"], /^checksum-/);
  assert.equal(result.parts[0].etag, "etag-1");
});
