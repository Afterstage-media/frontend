const MAX_PARALLEL_PARTS = 4;
const MAX_PART_RETRIES = 3;

const hex = (bytes) => [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");

export async function sha256(blob) {
  return hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
}

export function multipartResumeKey(contentId) {
  return `afterstage:multipart:${contentId}`;
}

export function fileIdentity(file) {
  return { name: file.name, size: file.size, type: file.type, lastModified: file.lastModified };
}

export async function uploadMultipartParts({
  file,
  session,
  uploadedParts = [],
  signal,
  onProgress,
  fetchImpl = fetch,
}) {
  const confirmed = new Map(uploadedParts.map((part) => [part.partNumber, part]));
  let nextPart = 1;
  let completedBytes = [...confirmed.values()].reduce((sum, part) => sum + part.size, 0);
  onProgress?.(completedBytes, file.size);

  const worker = async () => {
    while (true) {
      if (signal?.aborted) return;
      const partNumber = nextPart++;
      if (partNumber > session.partCount) return;
      if (confirmed.has(partNumber)) continue;
      const start = (partNumber - 1) * session.partSize;
      const part = file.slice(start, Math.min(start + session.partSize, file.size));
      let lastError;
      for (let attempt = 0; attempt < MAX_PART_RETRIES; attempt += 1) {
        if (signal?.aborted) return;
        try {
          const digest = await sha256(part);
          const url = session.uploadUrlTemplate.replace("{partNumber}", String(partNumber));
          const response = await fetchImpl(url, {
            method: "PUT",
            headers: { "X-Part-Sha256": digest },
            body: part,
            signal,
          });
          if (!response.ok) throw new Error(`La parte ${partNumber} falló (${response.status}).`);
          const result = await response.json();
          confirmed.set(partNumber, { partNumber, size: part.size, etag: result.etag, sha256: digest });
          completedBytes += part.size;
          onProgress?.(completedBytes, file.size);
          lastError = undefined;
          break;
        } catch (error) {
          lastError = error;
          if (signal?.aborted) return;
        }
      }
      if (lastError) throw lastError;
    }
  };

  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL_PARTS, session.partCount) }, worker));
  if (signal?.aborted) return { paused: true, parts: [...confirmed.values()] };
  if (confirmed.size !== session.partCount) throw new Error("Faltan partes por transferir.");
  return { paused: false, parts: [...confirmed.values()].sort((a, b) => a.partNumber - b.partNumber) };
}

export { MAX_PARALLEL_PARTS, MAX_PART_RETRIES };
