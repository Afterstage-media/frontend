import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../services/api.js";
import { ErrorMessage } from "../components/Layout.jsx";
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

function PreviewArtwork({ item }) {
  const title = item.title || "Afterstage";
  const summary = item.summary || "";
  return (
    <div className="ig-preview-artwork" role="img" aria-label={`Placa editorial aproximada: ${title}`}>
      <span className="ig-preview-brand">
        AFTERSTAGE <i>●</i>
      </span>
      <span className="ig-preview-artwork-label">{item.tags?.slice(0, 2).join(" · ") || "MÚSICA / ACTUALIDAD"}</span>
      <strong>{title}</strong>
      {summary && <span className="ig-preview-artwork-summary">{summary}</span>}
      <span className="ig-preview-artwork-footer">
        AFTERSTAGE.AR <i>BUENOS AIRES</i>
      </span>
    </div>
  );
}

export function InstagramPreviewPage() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [error, setError] = useState("");
  const [activeSlide, setActiveSlide] = useState(0);
  const [notice, setNotice] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const [feedRatio, setFeedRatio] = useState(null);
  const assets = useMemo(
    () => (Array.isArray(item?.assets) ? item.assets.filter((asset) => safeMediaUrl(asset?.url)) : []),
    [item],
  );
  const slideIndex = Math.min(activeSlide, Math.max(assets.length - 1, 0));
  const isStory = item?.type === "story";
  const isCarousel = !isStory && (item?.type === "carousel" || assets.length > 1);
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

  const measureFeed = (width, height) => {
    if (!isStory && slideIndex === 0 && width > 0 && height > 0) setFeedRatio(width / height);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + window.location.pathname);
      setNotice("Enlace privado copiado. Quien lo abra necesita iniciar sesión.");
    } catch {
      setNotice("No pudimos copiarlo. Copiá la dirección desde la barra del navegador.");
    }
  };

  if (!item && !error)
    return (
      <main className="ig-preview-page">
        <p role="status">Cargando borrador…</p>
      </main>
    );

  return (
    <main className="ig-preview-page">
      <header className="ig-preview-toolbar">
        <div>
          <p className="ig-preview-eyebrow">VISTA MÓVIL · BORRADOR PRIVADO</p>
          <h1>Vista previa de Instagram</h1>
          <p className="ig-preview-subtitle">
            Usa los medios guardados en AfterStage. Instagram puede mostrar un recorte diferente.
          </p>
        </div>
        <div className="ig-preview-actions">
          <button className="ig-preview-share" onClick={copyLink} type="button">
            Copiar enlace
          </button>
          <Link className="ig-preview-back" to={`/admin/contenido/${encodeURIComponent(id)}`}>
            Volver a editar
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
            aria-label={isStory ? "Vista previa de historia de Instagram" : "Vista previa de publicación de Instagram"}
          >
            {isStory ? (
              <div className="ig-story-progress" aria-hidden="true">
                <i />
              </div>
            ) : (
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
            >
              {asset && !imageFailed ? (
                asset.mediaType === "video" ? (
                  <video
                    aria-label={asset.altText || item.title}
                    controls
                    muted
                    onError={() => setImageFailed(true)}
                    onLoadedMetadata={({ currentTarget }) =>
                      measureFeed(currentTarget.videoWidth, currentTarget.videoHeight)
                    }
                    playsInline
                    preload="metadata"
                    src={asset.url}
                  />
                ) : (
                  <img
                    alt={asset.altText || item.title || "Imagen de AfterStage"}
                    onError={() => setImageFailed(true)}
                    onLoad={({ currentTarget }) => measureFeed(currentTarget.naturalWidth, currentTarget.naturalHeight)}
                    src={asset.url}
                  />
                )
              ) : (
                <PreviewArtwork item={item} />
              )}
              {isStory && (
                <div className="ig-story-overlay">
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
              <div className="ig-slide-dots" aria-label={`Lámina ${slideIndex + 1} de ${assets.length}`}>
                {assets.map((_, index) => (
                  <i className={index === slideIndex ? "is-active" : ""} key={index} />
                ))}
              </div>
            )}

            {!isStory && (
              <div className="ig-engagement">
                <div className="ig-engagement-icons" aria-hidden="true">
                  <span>♡</span>
                  <span>◯</span>
                  <span>➤</span>
                  <span>▱</span>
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
                : "Vista aproximada: todavía no hay una placa exportada asociada al borrador."}
            </p>
          )}
        </div>
      )}
      {notice && (
        <p className="ig-preview-notice" role="status">
          {notice}
        </p>
      )}
    </main>
  );
}
