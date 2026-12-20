// Match the media selection used by the Instagram publisher, preserving saved order.
export function instagramPreviewAssets(item) {
  if (!Array.isArray(item?.assets)) return [];
  return item.socialTemplateId ? item.assets.filter((asset) => asset?.altText?.startsWith("[Plantilla:")) : item.assets;
}
