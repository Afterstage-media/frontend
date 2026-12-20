import assert from "node:assert/strict";
import { instagramPreviewAssets } from "../src/utils/instagramPreview.js";

const assets = [
  { id: "source", altText: "Original" },
  { id: "second", altText: "[Plantilla: B]" },
  { id: "first", altText: "[Plantilla: A]" },
];
assert.deepEqual(instagramPreviewAssets(null), []);
assert.deepEqual(instagramPreviewAssets({ assets }), assets);
assert.deepEqual(
  instagramPreviewAssets({ socialTemplateId: "news", assets }).map((asset) => asset.id),
  ["second", "first"],
);
console.log("Instagram preview media selection passed.");
