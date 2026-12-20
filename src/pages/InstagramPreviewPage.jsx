import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../services/api.js";
import { ErrorMessage } from "../components/Layout.jsx";
import { instagramPreviewEs as text } from "../i18n/es-AR.dictionary.js";
import { instagramPreviewAssets } from "../utils/instagramPreview.js";
import "../styles/pages/instagram-preview.css";

function safeMediaUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value, window.location.origin);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function InstagramIcon({ name }) {
  const paths = {
    heart: <path d="M20.8 8.6c0 4.6-8.8 10-8.8 10s-8.8-5.4-8.8-10a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z" />,
    comment: (
      <path d="M20.5 11.3a8.5 8.5 0 0 1-8.6 8.2 10 10 0 0 1-3.1-.5L4 20l1.2-4a8 8 0 0 1-1.7-4.7 8.5 8.5 0 0 1 8.5-8.2 8.5 8.5 0 0 1 8.5 8.2Z" />
    ),
    send: <path d="m21 3-7.5 18-3.6-7.7L3 9.6 21 3Zm0 0L9.9 13.3" />,
    save: <path d="M5 3.5h14v17l-7-4.6-7 4.6z" />,
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {paths[name]}
    </svg>
  );
}

export function InstagramPreviewPage() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [error, setError] = useState("");
  const [activeSlide, setActiveSlide] = useState(0);
  const [notice, setNotice] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const touchStart = useRef(null);
  const [feedRatio, setFeedRatio] = useState(null);
  const assets = useMemo(() => instagramPreviewAssets(item).filter((asset) => safeMediaUrl(asset?.url)), [item]);
  const slideIndex = Math.min(activeSlide, Math.max(assets.length - 1, 0));
  const isStory = item?.type === "story";
  const isCarousel = item?.type === "carousel" && assets.length > 1;
  const asset = assets[slideIndex];

  useEffect(() => {
    let active = true;
    setItem(null);
    setError("");
    setActiveSlide(0);
    setFeedRatio(null);
    setImageFailed(false);
    setNotice("");
    api(`/api/content/${encodeURIComponent(id)}`)
      .then((value) => active && setItem(value))
      .catch((requestError) => active && setError(requestError.message));
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    setImageFailed(false);
  }, [asset?.url]);

  const measureFirst = (width, height) => {
    if (!isStory && slideIndex === 0 && width > 0 && height > 0) {
      setFeedRatio(Math.max(0.75, Math.min(1.91, width / height)));
    }
  };

  const moveSlide = (direction) => {
    if (isCarousel) setActiveSlide((index) => Math.max(0, Math.min(assets.length - 1, index + direction)));
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + window.location.pathname);
      setNotice(text.copied);
    } catch {
      setNotice(text.copyFailed);
    }
  };

  if (!item && !error)
    return (
      <section className="ig-preview-page">
        <p role="status">{text.loading}</p>
      </section>
    );

  return (
    <section className="ig-preview-page">
      <header className="ig-preview-toolbar">
        <div>
          <p className="ig-preview-eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p className="ig-preview-subtitle">{text.description}</p>
        </div>
        <div className="ig-preview-actions">
          <button className="ig-preview-share" onClick={copyLink} type="button">
            {text.copy}
          </button>
          <Link className="ig-preview-back" to={`/admin/contenido/${encodeURIComponent(id)}`}>
            {text.back}
          </Link>
        </div>
      </header>

      {error ? (
        <section className="ig-preview-error" role="alert">
          <ErrorMessage error={error} />
          <p>Revisá que el enlace sea correcto y que tu sesión siga activa.</p>
        </section>
      ) : (
        <div className="ig-preview-stage">
          <article
            className={`ig-phone-post ${isStory ? "is-story" : ""}`}
            tabIndex={isCarousel ? 0 : undefined}
            onKeyDown={(event) => {
              if (isCarousel && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
                event.preventDefault();
                moveSlide(event.key === "ArrowRight" ? 1 : -1);
              }
            }}
            aria-label={isStory ? "Vista previa de historia de Instagram" : "Vista previa de publicación de Instagram"}
          >
            {!isStory && (
              <header className="ig-account-row">
                <span className="ig-profile-ring">
                  <b>A</b>
                </span>
                <div>
                  <strong>afterstageok</strong>
                </div>
                <span className="ig-more" aria-hidden="true">
                  •••
                </span>
              </header>
            )}

            <div
              className={`ig-media ${isStory ? "ig-media-story" : ""}`}
              style={!isStory && feedRatio ? { aspectRatio: feedRatio } : undefined}
              onTouchStart={(event) => {
                touchStart.current = event.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(event) => {
                if (touchStart.current !== null) {
                  const delta = touchStart.current - (event.changedTouches[0]?.clientX ?? touchStart.current);
                  if (Math.abs(delta) > 40) moveSlide(delta > 0 ? 1 : -1);
                }
                touchStart.current = null;
              }}
            >
              {asset && !imageFailed ? (
                asset.mediaType === "video" ? (
                  <video
                    aria-label={asset.altText || item.title}
                    controls
                    muted
                    onError={() => setImageFailed(true)}
                    onLoadedMetadata={({ currentTarget }) =>
                      measureFirst(currentTarget.videoWidth, currentTarget.videoHeight)
                    }
                    playsInline
                    preload="metadata"
                    src={asset.url}
                  />
                ) : (
                  <img
                    alt={asset.altText || item.title || "Imagen de AfterStage"}
                    onError={() => setImageFailed(true)}
                    onLoad={({ currentTarget }) =>
                      measureFirst(currentTarget.naturalWidth, currentTarget.naturalHeight)
                    }
                    src={asset.url}
                  />
                )
              ) : (
                <div className="ig-media-unavailable" role="status">
                  {text.unavailable}
                </div>
              )}
              {isStory && (
                <div className="ig-story-overlay">
                  <div className="ig-story-progress" aria-hidden="true">
                    <i />
                  </div>
                  <span className="ig-story-avatar">A</span>
                  <strong>afterstageok</strong>
                </div>
              )}
              {isCarousel && assets.length > 1 && (
                <>
                  <span className="ig-slide-count">
                    {slideIndex + 1}/{assets.length}
                  </span>
                  <button
                    aria-label="Imagen anterior"
                    className="ig-slide-arrow is-prev"
                    disabled={slideIndex === 0}
                    onClick={() => setActiveSlide((n) => Math.max(0, n - 1))}
                    type="button"
                  >
                    ‹
                  </button>
                  <button
                    aria-label="Imagen siguiente"
                    className="ig-slide-arrow is-next"
                    disabled={slideIndex >= assets.length - 1}
                    onClick={() => setActiveSlide((n) => Math.min(assets.length - 1, n + 1))}
                    type="button"
                  >
                    ›
                  </button>
                </>
              )}
            </div>

            {isCarousel && assets.length > 1 && (
              <div
                className="ig-slide-dots"
                aria-live="polite"
                aria-label={`Lámina ${slideIndex + 1} de ${assets.length}`}
              >
                {assets.map((_, index) => (
                  <i className={index === slideIndex ? "is-active" : ""} key={index} />
                ))}
              </div>
            )}

            {!isStory && (
              <div className="ig-engagement">
                <div className="ig-engagement-icons" aria-hidden="true">
                  {["heart", "comment", "send", "save"].map((name) => (
                    <InstagramIcon key={name} name={name} />
                  ))}
                </div>
                {item.instagramCopy ? (
                  <p className="ig-caption">
                    <strong>afterstageok</strong> {item.instagramCopy}
                  </p>
                ) : (
                  <p className="ig-copy-missing">Todavía no hay copy de Instagram.</p>
                )}
                {asset?.credit && <p className="ig-credit">Foto: {asset.credit}</p>}
              </div>
            )}
          </article>
          {isStory && item.instagramCopy && (
            <section className="ig-story-copy">
              <strong>{text.savedCopy}</strong>
              <p>{item.instagramCopy}</p>
              <small>{text.storyCopyHelp}</small>
            </section>
          )}
          <aside className="ig-preview-note">
            <span className={`ig-status-dot is-${item.status || "draft"}`} />
            <span>
              <strong>{item.title}</strong>
              <small>Estado: {item.status === "draft" ? "borrador" : item.status}</small>
            </span>
          </aside>
          {(!assets.length || imageFailed) && (
            <p className="ig-preview-caveat">
              {imageFailed
                ? "Vista aproximada: no se pudo cargar el medio asociado."
                : "Todavía no hay un medio exportado asociado al borrador."}
            </p>
          )}
        </div>
      )}
      {notice && (
        <p className="ig-preview-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
