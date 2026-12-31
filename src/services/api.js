import { socialSeriesMessagesEs } from "../i18n/es-AR.dictionary.js";
import { hasSessionHint } from "./session.js";

const apiErrorMessages = {
  SOCIAL_SERIES_CONFLICT: socialSeriesMessagesEs.duplicateConflict,
  media_scan_unavailable:
    "El medio quedó en cuarentena privada; el escáner no está disponible o no confirmó un resultado limpio.",
  media_rejected: "El archivo fue rechazado por el análisis de seguridad.",
};

export async function api(path, options = {}) {
  const isForm = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers = {
    Accept: "application/json",
    ...(options.body && !isForm ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "";
  const requestPath = /^https?:\/\//i.test(path) ? path : `${apiBaseUrl}${path}`;
  const fetchRequest = () =>
    fetch(requestPath, {
      ...options,
      headers,
      credentials: options.credentials ?? "same-origin",
      cache: options.cache ?? "no-store",
    });
  let response = await fetchRequest();
  let data = await response.json().catch(() => ({}));
  const isSameOriginApi = !/^https?:\/\//i.test(path) && !/^https?:\/\//i.test(apiBaseUrl);
  const hasBearer = Object.keys(headers).some((name) => name.toLowerCase() === "authorization");
  const refreshable = isSameOriginApi && !hasBearer && !path.startsWith("/api/auth/");
  if (refreshable && response.status === 401) {
    const refreshed = await fetch(`${apiBaseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { Accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    }).catch(() => undefined);
    if (refreshed?.ok || refreshed?.status === 409) {
      if (refreshed.status === 409) await new Promise((resolve) => setTimeout(resolve, 100));
      response = await fetchRequest();
      data = await response.json().catch(() => ({}));
    }
  } else if (path === "/api/auth/session" && (data.user === null || data.needsRefresh === true) && hasSessionHint()) {
    const refreshed = await fetch(`${apiBaseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { Accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    }).catch(() => undefined);
    if (refreshed?.ok || refreshed?.status === 409) {
      if (refreshed.status === 409) await new Promise((resolve) => setTimeout(resolve, 100));
      response = await fetchRequest();
      data = await response.json().catch(() => ({}));
    }
  }
  if (!response.ok) {
    const error = new Error(apiErrorMessages[data.code] || data.error || "No pudimos completar la solicitud");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

const base64UrlToBytes = (value) => {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const bytesToBase64Url = (bytes) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

export async function encryptAuthSecret(secret, publicKey) {
  const key = await globalThis.crypto.subtle.importKey(
    "spki",
    base64UrlToBytes(publicKey),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    key,
    new TextEncoder().encode(secret),
  );
  return bytesToBase64Url(new Uint8Array(ciphertext));
}
