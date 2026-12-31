import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../services/api.js";
import { fileIdentity, multipartResumeKey, uploadMultipartParts } from "../services/multipartMediaUpload.js";
import { hasSessionHint } from "../services/session.js";
import { ErrorMessage, Layout } from "../components/Layout.jsx";
import { AuthGate, LoginForm } from "../components/AuthGate.jsx";
import { SocialComposer } from "./SocialComposer.jsx";
import "../styles/pages/instagram-preview.css";
import { Button, ButtonLink } from "../components/ui/Button.jsx";
import { StatusBadge } from "../components/ui/StatusBadge.jsx";
import {
  contentDashboardEs as dashboardText,
  instagramPreviewEs,
  instagramRepostEs,
  pressMessagesEs,
} from "../i18n/es-AR.dictionary.js";

const statuses = ["idea", "draft", "review", "approved", "scheduled", "published", "failed"];
const labels = {
  idea: "Idea",
  draft: "Borrador",
  review: "Revisión",
  approved: "Aprobado",
  scheduled: "Programado",
  published: "Publicado",
  failed: "Error",
};
const typeLabels = {
  article: "Nota",
  post: "Post",
  carousel: "Carrusel",
  reel: "Reel",
  story: "Story",
};
const mediaKitFieldLabels = {
  name: "Nombre del medio",
  tagline: "Bajada",
  mission: "Misión",
  audience: "Audiencia",
  team: "Equipo",
  services: "Servicios",
  email: "Email de contacto",
  website: "Sitio web",
  instagram: "Instagram",
};
const eventFieldLabels = {
  name: "Nombre del evento",
  artist: "Artista o banda",
  venue: "Sala o espacio",
  address: "Dirección del lugar",
  city: "Ciudad",
  genres: "Géneros (obligatorio)",
  tags: "Tags",
  dates: "Fechas del evento",
  url: "URL oficial",
};
const contactFieldLabels = {
  name: "Nombre del contacto",
  organization: "Organización",
  email: "Email",
  type: "Tipo de contacto",
};
const contactTypeLabels = {
  promoter: "Productora",
  venue: "Sala o espacio",
  label: "Sello",
  agency: "Agencia",
  press: "Prensa",
  artist: "Artista o banda",
  other: "Otro",
};
const workflowStages = [
  { key: "draft", label: "Borrador", description: "Escribí y guardá la pieza." },
  { key: "review", label: "Revisión", description: "Dejala lista para validar." },
  { key: "publish", label: "Publicación", description: "Publicá o programá los canales." },
];

const directR2Uploads = import.meta.env.VITE_R2_MEDIA_UPLOADS === "true";
const multipartMediaUploads =
  import.meta.env.VITE_MULTIPART_MEDIA_UPLOADS === "true" || import.meta.env.VITE_R2_MULTIPART_UPLOADS === "true";
const directMediaTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const directMediaMaxBytes = 5 * 1024 * 1024;

const workflowStageFor = (status) => {
  if (["review", "approved"].includes(status)) return "review";
  if (["scheduled", "publishing", "published"].includes(status)) return "publish";
  return "draft";
};

const isAutomaticSocialPublication = (item) => item.idempotencyKey?.startsWith("social-series:");
export function TokenGate({ onReady }) {
  return <LoginForm onReady={onReady} />;
}

function ContentCard({ item }) {
  const hasWebsite = item.channels?.includes("website");
  const hasInstagram = item.channels?.includes("instagram");
  const editorPath = `/admin/contenido/${item.id}`;
  const isSocialOnly = hasInstagram && !hasWebsite;
  return (
    <article className={`admin-record content-entry${isSocialOnly ? " content-entry-social" : ""}`}>
      <div className="content-entry-copy">
        <div className="content-entry-kicker">
          <span className={`status-badge status-${item.status}`}>{labels[item.status] || item.status}</span>
          <span>
            {isSocialOnly
              ? "Publicación para redes"
              : hasWebsite && hasInstagram
                ? "Nota + publicación"
                : typeLabels[item.type] || item.type}
          </span>
        </div>
        <h3>{item.title}</h3>
        {item.summary && <p>{item.summary}</p>}
      </div>
      <div className="content-entry-outputs" aria-label="Salidas de esta pieza">
        {hasWebsite && (
          <div className="content-output content-output-website">
            <div>
              <span>SITIO</span>
              <strong>Nota editorial</strong>
            </div>
            <Link className="admin-record-cta" to={editorPath}>
              Abrir nota <span aria-hidden="true">↗</span>
            </Link>
          </div>
        )}
        {hasInstagram && (
          <div className="content-output content-output-instagram">
            <div>
              <span>INSTAGRAM</span>
              <strong>{item.type === "article" ? "Publicación" : typeLabels[item.type] || "Publicación"}</strong>
            </div>
            <Link className="admin-record-cta" to={`${editorPath}?mode=instagram`}>
              Editar publicación <span aria-hidden="true">↗</span>
            </Link>
            {isSocialOnly && (
              <Link className="admin-record-cta" to={`${editorPath}?mode=workflow`}>
                Estado y publicación <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        )}
        {!hasWebsite && !hasInstagram && (
          <div className="content-output">
            <div>
              <span>CONTENIDO</span>
              <strong>{typeLabels[item.type] || item.type}</strong>
            </div>
            <Link className="admin-record-cta" to={editorPath}>
              Abrir editor <span aria-hidden="true">↗</span>
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}

function AdminDashboard({ actor }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("all");
  const [instagramMetrics, setInstagramMetrics] = useState(null);
  const [instagramGrowth, setInstagramGrowth] = useState(null);
  const [authorized, setAuthorized] = useState(() => hasSessionHint());
  const load = () => {
    setLoading(true);
    setError("");
    return api("/api/content")
      .then((nextItems) => setItems(nextItems))
      .catch((e) => {
        setError(e.message);
        if (/token|autoriz|401/i.test(e.message)) setAuthorized(false);
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    if (authorized) {
      load();
      api("/api/metrics/instagram")
        .then(setInstagramMetrics)
        .catch(() => undefined);
      api("/api/metrics/instagram/growth?days=30&limit=50")
        .then(setInstagramGrowth)
        .catch(() => undefined);
    }
  }, [authorized]);
  if (!authorized)
    return (
      <Layout>
        <TokenGate onReady={() => setAuthorized(true)} />
      </Layout>
    );
  const libraryItems = items.filter((item) => !isAutomaticSocialPublication(item));
  const visible = libraryItems.filter(
    (item) =>
      (channelFilter === "all" || item.channels?.includes(channelFilter)) &&
      (!statusFilter || item.status === statusFilter) &&
      (!query ||
        `${item.title} ${item.summary} ${(item.tags || []).join(" ")}`.toLowerCase().includes(query.toLowerCase())),
  );
  return (
    <Layout>
      <section className="admin-overview">
        <div className="admin-overview-copy">
          <div className="admin-breadcrumb">
            <span>Afterstage</span>
            <span aria-hidden="true">/</span>
            <strong>Centro de contenidos</strong>
          </div>
          <p className="eyebrow">Hoy en la redacción</p>
          <h1>
            Publicar algo que
            <br />
            <em>mueva la escena.</em>
          </h1>
          <p className="admin-overview-lede">
            Notas para leer, piezas para compartir y una agenda que no se queda quieta.
          </p>
        </div>
        <div className="admin-overview-actions">
          <span className="admin-action-label">Crear contenido</span>
          <Link className="admin-primary-action" to="/admin/nueva">
            <strong>Nueva nota</strong>
            <span>
              Historia, entrevista o crónica <b>↗</b>
            </span>
          </Link>
          <Link className="admin-secondary-action" to="/admin/redes">
            <strong>Pieza para redes</strong>
            <span>
              Reel, post o descubrimiento <b>↗</b>
            </span>
          </Link>
        </div>
      </section>
      <section className="admin-utility-nav" aria-label="Herramientas de gestión">
        <span className="admin-utility-label">Atajos</span>
        <Link to="/admin/prensa">Agenda de prensa</Link>
        <Link to="/admin/plataforma">Operaciones de plataforma</Link>
        <Link to="/directorio">Directorio</Link>
        <Link to="/admin/reemplazos">Gestionar coberturas</Link>
        {actor.roles.includes("admin") && <Link to="/admin/instagram">Cuenta de Instagram</Link>}
        {actor.roles.includes("admin") && <Link to="/admin/usuarios">Usuarios</Link>}
      </section>
      {instagramMetrics && (
        <section className="metrics-grid admin-metrics" aria-label="Métricas de Instagram">
          <article className="metric-card">
            <strong>{instagramMetrics.totals.reach}</strong>
            <span>Alcance acumulado</span>
          </article>
          <article className="metric-card">
            <strong>{instagramMetrics.totals.impressions}</strong>
            <span>Impresiones</span>
          </article>
          <article className="metric-card">
            <strong>{instagramMetrics.totals.totalInteractions}</strong>
            <span>Interacciones</span>
          </article>
          <article className="metric-card">
            <strong>{instagramMetrics.posts}</strong>
            <span>Posts medidos</span>
          </article>
        </section>
      )}
      {instagramGrowth && (
        <section className="admin-library" aria-label="Aprendizajes editoriales de Instagram">
          <div className="admin-library-heading">
            <div>
              <p className="eyebrow">Medición editorial · últimos {instagramGrowth.days} días</p>
              <h2>Qué está funcionando y qué probar.</h2>
              <p className="muted">
                Lectura al {new Date(instagramGrowth.asOf).toLocaleString("es-AR")}. Cohortes con n pequeño son señales
                para explorar, no conclusiones.
              </p>
            </div>
          </div>
          <div className="metrics-grid admin-metrics">
            {instagramGrowth.followers.changes.map((change) => (
              <article className="metric-card" key={change.window}>
                <strong>{change.net === null ? "Sin comparación" : `${change.net > 0 ? "+" : ""}${change.net}`}</strong>
                <span>Seguidores netos · {change.window}</span>
                <small>
                  {change.from
                    ? `Desde ${new Date(change.from).toLocaleString("es-AR")}`
                    : "Falta lectura base comparable"}
                </small>
              </article>
            ))}
            <article className="metric-card">
              <strong>{instagramGrowth.total}</strong>
              <span>Publicaciones medidas · muestra de la ventana</span>
            </article>
          </div>
          {instagramGrowth.editorialReview && (
            <section className="admin-library" aria-label="Cobertura de revisión editorial automática">
              <div className="admin-library-heading">
                <div>
                  <p className="eyebrow">Control editorial automático</p>
                  <h3>Revisión registrada para piezas del flujo diario.</h3>
                  <p className="muted">
                    La cobertura usa decisiones actuales ligadas a su revisión. La latencia compara la primera
                    disponibilidad de esa revisión con la hora de dictamen.
                  </p>
                </div>
              </div>
              <div className="metrics-grid admin-metrics">
                <article className="metric-card">
                  <strong>
                    {instagramGrowth.editorialReview.coveragePercent === null
                      ? "Sin muestra"
                      : `${instagramGrowth.editorialReview.coveragePercent.toFixed(1)}%`}
                  </strong>
                  <span>Cobertura actual</span>
                  <small>
                    {instagramGrowth.editorialReview.reviewed} revisadas de {instagramGrowth.editorialReview.eligible}{" "}
                    elegibles
                  </small>
                </article>
                <article className="metric-card">
                  <strong>
                    {instagramGrowth.editorialReview.medianLatencyMs === null
                      ? "Sin muestra"
                      : `${(instagramGrowth.editorialReview.medianLatencyMs / 60_000).toFixed(1)} min`}
                  </strong>
                  <span>Mediana de latencia</span>
                  <small>{instagramGrowth.editorialReview.latencySamples} revisiones con timestamps comparables</small>
                </article>
                <article className="metric-card">
                  <strong>{instagramGrowth.editorialReview.accepted}</strong>
                  <span>Dictámenes aceptados · revisión vigente</span>
                </article>
                <article className="metric-card">
                  <strong>{instagramGrowth.editorialReview.rejected}</strong>
                  <span>Dictámenes rechazados · revisión vigente</span>
                </article>
              </div>
              {instagramGrowth.editorialReview.reasons.length > 0 && (
                <ul className="admin-list" aria-label="Motivos de los últimos dictámenes">
                  {instagramGrowth.editorialReview.reasons.map((entry) => (
                    <li key={`${entry.decision}-${entry.reason}`}>
                      <strong>{entry.decision}</strong> · {entry.reason}{" "}
                      <small>
                        (n={entry.samples}; vigentes={entry.currentSamples})
                      </small>
                    </li>
                  ))}
                </ul>
              )}
              {instagramGrowth.editorialReview.cohorts.length > 0 && (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Cohorte</th>
                        <th>Elegibles</th>
                        <th>Revisadas</th>
                        <th>Cobertura</th>
                        <th>Rechazadas</th>
                        <th>Latencia mediana</th>
                      </tr>
                    </thead>
                    <tbody>
                      {instagramGrowth.editorialReview.cohorts.map((cohort, index) => (
                        <tr key={`${JSON.stringify(cohort)}-${index}`}>
                          <td>
                            {Object.entries(cohort)
                              .filter(
                                ([key]) =>
                                  ![
                                    "eligible",
                                    "reviewed",
                                    "coveragePercent",
                                    "accepted",
                                    "rejected",
                                    "latencySamples",
                                    "medianLatencyMs",
                                  ].includes(key),
                              )
                              .map(([key, value]) => `${key}: ${value}`)
                              .join(" · ")}
                          </td>
                          <td>{cohort.eligible}</td>
                          <td>{cohort.reviewed}</td>
                          <td>
                            {cohort.coveragePercent === null ? "Sin muestra" : `${cohort.coveragePercent.toFixed(1)}%`}
                          </td>
                          <td>{cohort.rejected}</td>
                          <td>
                            {cohort.medianLatencyMs === null
                              ? "Sin muestra"
                              : `${(cohort.medianLatencyMs / 60_000).toFixed(1)} min`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="muted">
                {instagramGrowth.editorialReview.historyCompleteness === "latest_decision_only"
                  ? "El registro conserva solo la última decisión por pieza. Rechazos previos, regeneraciones y correcciones no se estiman; sus conteos históricos están sin disponibilidad."
                  : "Historial completo de revisión disponible."}
              </p>
            </section>
          )}
          {instagramGrowth.cohorts?.length > 0 ? (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Cohorte</th>
                    <th>Edad</th>
                    <th>n alcance</th>
                    <th>Mediana alcance</th>
                    <th>Shares / 100</th>
                    <th>Saves / 100</th>
                  </tr>
                </thead>
                <tbody>
                  {instagramGrowth.cohorts.flatMap((cohort) =>
                    cohort.windows.map((window) => (
                      <tr key={`${JSON.stringify(cohort)}-${window.window}`}>
                        <td>
                          {Object.entries(cohort)
                            .filter(([key]) => key !== "windows")
                            .map(([key, value]) => `${key}: ${value}`)
                            .join(" · ")}
                        </td>
                        <td>{window.window}</td>
                        <td>{window.n}</td>
                        <td>{window.medianReach ?? "Sin dato"}</td>
                        <td>
                          {window.sharesPer100Reach.medianPer100Reach === null
                            ? "Sin dato"
                            : window.sharesPer100Reach.medianPer100Reach.toFixed(1)}
                        </td>
                        <td>
                          {window.savesPer100Reach.medianPer100Reach === null
                            ? "Sin dato"
                            : window.savesPer100Reach.medianPer100Reach.toFixed(1)}
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">
              Todavía no hay metadata editorial suficiente para comparar pilares, temas o ciudades.
            </p>
          )}
          <div className="admin-cards">
            {instagramGrowth.items.slice(0, 8).map((item) => (
              <article className="admin-card" key={item.id}>
                <div>
                  <p className="eyebrow">
                    {item.publicationState} · {item.format} · {item.editorial?.pillar ?? "Pilar sin etiquetar"}
                  </p>
                  <h3>{item.title}</h3>
                  <p>{item.editorial?.hypothesis || "Hipótesis pendiente de registrar."}</p>
                  {item.editorial?.experiment && (
                    <p>
                      <strong>Experimento:</strong> {item.editorial.experiment}
                    </p>
                  )}
                  <p>
                    <strong>Siguiente paso:</strong>{" "}
                    {item.editorial?.nextStep || "Registrar una hipótesis editorial y comparar en la próxima lectura."}
                  </p>
                  <small>
                    Publicada {new Date(item.publishedAt).toLocaleString("es-AR")} · última lectura{" "}
                    {item.latest?.fetchedAt ? new Date(item.latest.fetchedAt).toLocaleString("es-AR") : "sin lectura"}
                  </small>
                </div>
              </article>
            ))}
          </div>
          <p className="muted">
            Solo se muestran métricas observadas por Meta. El alcance de publicaciones no se suma como usuarios únicos;
            visitas, clics y atribución no disponibles no se estiman.
          </p>
        </section>
      )}
      <section className="admin-library">
        <div className="admin-library-heading">
          <div>
            <p className="eyebrow">Biblioteca de contenidos</p>
            <h2>Lo que está en movimiento.</h2>
          </div>
          <span>
            {visible.length} {channelFilter === "instagram" ? "publicaciones" : "piezas"}
          </span>
        </div>
        <div className="admin-library-filters" aria-label="Filtrar por destino">
          {[
            ["all", "Todo", libraryItems.length],
            ["website", "Sitio", libraryItems.filter((item) => item.channels?.includes("website")).length],
            ["instagram", "Instagram", libraryItems.filter((item) => item.channels?.includes("instagram")).length],
          ].map(([value, label, count]) => (
            <button
              aria-pressed={channelFilter === value}
              className={channelFilter === value ? "is-active" : ""}
              key={value}
              onClick={() => setChannelFilter(value)}
              type="button"
            >
              {label}
              <span>{count}</span>
            </button>
          ))}
        </div>
        <div className="admin-library-tools">
          <input
            aria-label="Buscar contenido"
            placeholder="Buscar por título o etiqueta"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="Filtrar estado" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Todos los estados</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {labels[status]}
              </option>
            ))}
          </select>
        </div>
        <ErrorMessage error={error} />
        {error && (
          <div>
            <p className="muted">{dashboardText.retryConnection}</p>
            <Button onClick={load} type="button" variant="ghost">
              {dashboardText.retry}
            </Button>
          </div>
        )}
        <div aria-live="polite" className="admin-list" role="region">
          {loading ? (
            <p role="status">{dashboardText.loading}</p>
          ) : error ? null : visible.length ? (
            visible.map((item) => <ContentCard item={item} key={item.id} />)
          ) : items.length === 0 ? (
            <div className="muted">
              <p>{dashboardText.emptyTitle}</p>
              <p>{dashboardText.emptyDescription}</p>
              <ButtonLink to="/admin/nueva">{dashboardText.createFirstContent} ↗</ButtonLink>
            </div>
          ) : (
            <div className="muted">
              <p>{dashboardText.noMatchesTitle}</p>
              <p>{dashboardText.noMatchesDescription}</p>
            </div>
          )}
        </div>
      </section>
    </Layout>
  );
}

function SocialDashboard() {
  const location = useLocation();
  return (
    <SocialComposer
      initialNotice={location.state?.notice || ""}
      initialCopy={location.state?.instagramCopy || ""}
      initialTemplateId={location.state?.templateId || ""}
    />
  );
}

export function SocialPage() {
  return <AuthGate allowedRoles={["admin", "editor"]}>{() => <SocialDashboard />}</AuthGate>;
}

export function AdminPage() {
  return <AuthGate allowedRoles={["admin", "editor"]}>{(actor) => <AdminDashboard actor={actor} />}</AuthGate>;
}

function NewContentEditor() {
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const socialMode = searchParams.get("mode") === "instagram";
  const requestedType = searchParams.get("type");
  const requestedTemplateId = searchParams.get("templateId");
  if (socialMode) return <SocialComposer initialTemplateId={requestedTemplateId || ""} />;
  const submit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const item = await api("/api/content", {
        method: "POST",
        body: JSON.stringify({
          type: data.get("type"),
          title: data.get("title"),
          summary: data.get("summary"),
          body: data.get("body"),
          instagramCopy: data.get("instagramCopy"),
          scheduledAt: data.get("scheduledAt") ? new Date(data.get("scheduledAt")).toISOString() : null,
          author: data.get("author"),
          photographer: data.get("photographer"),
          source: data.get("source"),
          tags: String(data.get("tags") || "")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          status: "draft",
          ...(requestedTemplateId ? { socialTemplateId: requestedTemplateId } : {}),
          channels: socialMode
            ? ["instagram", ...(data.get("facebook") ? ["facebook"] : [])]
            : [
                "website",
                ...(data.get("instagram") ? ["instagram"] : []),
                ...(data.get("facebook") ? ["facebook"] : []),
              ],
        }),
      });
      setStatus("Borrador creado.");
      setTimeout(() => navigate(`/admin/contenido/${item.id}`), 350);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <Layout>
      <section className="editor-page editor-page-create">
        <div className="editor-page-header">
          <div>
            <Link className="editor-back" to="/admin">
              ← Volver a redacción
            </Link>
            <div className="editor-kicker">
              <span>Redacción</span>
              <span className="status-badge status-draft">Nuevo borrador</span>
            </div>
            <h1>{socialMode ? "Nueva pieza para Instagram" : "Nueva nota"}</h1>
            <p className="editor-header-copy">
              {socialMode
                ? "Una publicación ágil para mantener la escena en movimiento."
                : "Abrí una nueva pieza editorial y dejala lista para revisar."}
            </p>
          </div>
          <div className="editor-header-meta">
            <span className="editor-meta-label">Destino</span>
            <strong>{socialMode ? "Instagram" : "Sitio web"}</strong>
            <span className="editor-meta-label">Estado</span>
            <strong>Borrador</strong>
          </div>
        </div>
        <div className="editor-layout editor-layout-create">
          <ContentForm
            onSubmit={submit}
            error={error}
            status={status}
            submitLabel="Crear borrador"
            socialMode={socialMode}
            preset={{ ...(requestedType ? { type: requestedType } : {}) }}
          />
          <NewContentGuide socialMode={socialMode} requestedType={requestedType} />
        </div>
      </section>
    </Layout>
  );
}

function NewContentGuide({ socialMode, requestedType }) {
  const formatLabels = { carousel: "Carrusel", reel: "Reel", story: "Story", post: "Post" };
  const format = formatLabels[requestedType] || (socialMode ? "Pieza social" : "Nota");
  return (
    <aside className="editor-sidebar editor-create-sidebar">
      <section className="editor-side-card editor-create-guide">
        <div className="editor-side-heading">
          <div>
            <p className="eyebrow">Ruta rápida</p>
            <h2>Armá la pieza</h2>
          </div>
          <span className="editor-card-index">01</span>
        </div>
        <ol className="create-guide-steps">
          <li>
            <strong>Definí la idea</strong>
            <span>Título, formato y etiquetas.</span>
          </li>
          <li>
            <strong>Sumá contexto</strong>
            <span>Una bajada y el material de apoyo.</span>
          </li>
          <li>
            <strong>Elegí la salida</strong>
            <span>Canales y fecha de publicación.</span>
          </li>
        </ol>
      </section>
      <section className="editor-side-card editor-create-summary">
        <p className="eyebrow">Configuración actual</p>
        <dl>
          <div>
            <dt>Formato</dt>
            <dd>{format}</dd>
          </div>
          <div>
            <dt>Destino</dt>
            <dd>{socialMode ? "Instagram" : "Sitio web"}</dd>
          </div>
          <div>
            <dt>Se guarda como</dt>
            <dd>Borrador</dd>
          </div>
        </dl>
        <p className="publish-hint">Podés completar lo esencial ahora y editar el borrador después.</p>
      </section>
    </aside>
  );
}

export function NewContentPage() {
  return (
    <AuthGate allowedRoles={["admin", "editor"]}>
      <NewContentEditor />
    </AuthGate>
  );
}

function ExistingMedia({ assets = [], onRemove, removingAssetKey }) {
  return (
    <div className="existing-media" aria-label="Medios asociados">
      <div className="existing-media-heading">
        <strong>
          {assets.length
            ? `${assets.length} medio${assets.length === 1 ? "" : "s"} asociado${assets.length === 1 ? "" : "s"}`
            : "Sin medios asociados"}
        </strong>
        {assets.length > 0 && <span>Se guardan junto con la publicación.</span>}
      </div>
      {assets.length > 0 ? (
        <div className="existing-media-list">
          {assets.map((asset, index) => {
            const label = asset.mediaType === "video" ? "Video" : "Imagen";
            const key = asset.id || `${asset.url}-${index}`;
            const isRemoving = removingAssetKey === (asset.id || asset.url);
            return (
              <figure className="existing-media-item" key={key}>
                {asset.mediaType === "video" ? (
                  <video controls preload="metadata" src={asset.url} />
                ) : (
                  <img src={asset.url} alt={asset.altText || `Medio adjunto ${index + 1}`} loading="lazy" />
                )}
                <figcaption>
                  <span>{label}</span>
                  {asset.credit && <small>Crédito: {asset.credit}</small>}
                  <a href={asset.url} target="_blank" rel="noreferrer">
                    Abrir medio ↗
                  </a>
                  {onRemove && (
                    <button
                      className="existing-media-remove"
                      disabled={isRemoving}
                      onClick={() => onRemove(asset)}
                      type="button"
                    >
                      {isRemoving ? "Quitando…" : "Quitar de la nota"}
                    </button>
                  )}
                </figcaption>
              </figure>
            );
          })}
        </div>
      ) : (
        <span className="existing-media-empty">Todavía no se adjuntó ninguna imagen o video.</span>
      )}
    </div>
  );
}

function ContentForm({
  item,
  onSubmit,
  error,
  status,
  submitLabel = "Guardar cambios",
  formRef,
  socialMode = false,
  preset = {},
}) {
  const scheduled = item?.scheduledAt ? new Date(item.scheduledAt).toISOString().slice(0, 16) : "";
  const initialType = item?.type || preset.type || (socialMode ? "post" : "article");
  const initialTitle = item?.title || preset.title || "";
  const initialSummary = item?.summary || preset.summary || "";
  const initialInstagramCopy = item?.instagramCopy || preset.instagramCopy || "";
  return (
    <form className="form editor-form" onSubmit={onSubmit} ref={formRef}>
      <section className="editor-card editor-card-main">
        <div className="editor-card-heading">
          <div>
            <p className="eyebrow">Contenido</p>
            <h2>{socialMode ? "La pieza social" : "La pieza editorial"}</h2>
          </div>
          <span className="editor-card-index">01</span>
        </div>
        <div className="editor-form-grid">
          {socialMode ? (
            <>
              <div className="field field-wide">
                <span>Publicación vinculada</span>
                <strong>{item?.title}</strong>
                {item?.channels?.includes("website") && <small>También publicada como nota en el sitio.</small>}
              </div>
              <label className="field field-wide social-copy-field">
                <span>
                  Copy de Instagram <small>Texto que acompaña la publicación</small>
                </span>
                <textarea
                  name="instagramCopy"
                  rows="10"
                  maxLength="2200"
                  defaultValue={initialInstagramCopy}
                  placeholder="Escribí el texto, el gancho y el llamado a la acción…"
                />
              </label>
            </>
          ) : (
            <>
              <label className="field field-half">
                <span>Formato</span>
                <select name="type" defaultValue={initialType}>
                  <option value="article">Nota</option>
                  <option value="post">Post</option>
                  <option value="carousel">Carrusel</option>
                  <option value="reel">Reel</option>
                  <option value="story">Story</option>
                </select>
              </label>
              <label className="field field-half">
                <span>Etiquetas</span>
                <input name="tags" defaultValue={(item?.tags || []).join(", ")} placeholder="música, under, recital" />
              </label>
              <label className="field field-wide field-title">
                <span>
                  Título <small>Obligatorio</small>
                </span>
                <input
                  name="title"
                  required
                  defaultValue={initialTitle}
                  placeholder={
                    socialMode ? "Ej: La banda de la semana · junio" : "Un título claro, directo y con ritmo"
                  }
                />
              </label>
              <label className="field field-wide">
                <span>
                  Bajada <small>Resumen visible en la portada</small>
                </span>
                <textarea
                  name="summary"
                  rows="3"
                  defaultValue={initialSummary}
                  placeholder={
                    socialMode
                      ? "Qué tiene que llevarse la persona de esta publicación."
                      : "Una frase que ubique la historia y dé ganas de seguir leyendo."
                  }
                />
              </label>
              <label className="field field-wide field-body">
                <span>
                  Cuerpo <small>Podés escribir en texto plano</small>
                </span>
                <textarea
                  name="body"
                  required={!socialMode}
                  rows="16"
                  defaultValue={item?.body || ""}
                  placeholder={
                    socialMode
                      ? "Guion, estructura, datos o notas para producir la pieza…"
                      : "Desarrollá la historia acá…"
                  }
                />
              </label>
              <label className="field field-wide social-copy-field">
                <span>
                  Copy de Instagram <small>{socialMode ? "Texto que acompaña la publicación" : "Opcional"}</small>
                </span>
                <textarea
                  name="instagramCopy"
                  rows="6"
                  maxLength="2200"
                  defaultValue={initialInstagramCopy}
                  placeholder={
                    socialMode
                      ? "Escribí el texto, el gancho y el llamado a la acción…"
                      : "Un copy específico para Instagram…"
                  }
                />
              </label>
            </>
          )}
        </div>
      </section>

      {!socialMode && (
        <section className="editor-card">
          <div className="editor-card-heading">
            <div>
              <p className="eyebrow">Distribución</p>
              <h2>Créditos</h2>
            </div>
            <span className="editor-card-index">02</span>
          </div>
          <div className="editor-form-grid">
            <label className="field field-third">
              <span>Autor</span>
              <input name="author" defaultValue={item?.author || ""} placeholder="Nombre y apellido" />
            </label>
            <label className="field field-third">
              <span>Fotógrafo</span>
              <input name="photographer" defaultValue={item?.photographer || ""} placeholder="Nombre y apellido" />
            </label>
            <label className="field field-third">
              <span>Fuente</span>
              <input name="source" defaultValue={item?.source || ""} placeholder="Link o referencia" />
            </label>
          </div>
        </section>
      )}

      <section className="editor-card editor-card-last">
        <div className="editor-card-heading">
          <div>
            <p className="eyebrow">Configuración</p>
            <h2>Salida y canales</h2>
          </div>
          <span className="editor-card-index">03</span>
        </div>
        <div className="editor-form-grid editor-form-grid-meta">
          {!socialMode && (
            <label className="field field-half">
              <span>Programar publicación</span>
              <input name="scheduledAt" type="datetime-local" defaultValue={scheduled} />
            </label>
          )}
          <fieldset className="channels-fieldset field-half">
            <legend>Canales de distribución</legend>
            {socialMode ? (
              <>
                <input type="hidden" name="instagram" value="on" />
                <label className="channel-fixed">
                  <span>●</span> Instagram <small>Canal principal</small>
                </label>
              </>
            ) : (
              <label>
                <input
                  type="checkbox"
                  name="instagram"
                  defaultChecked={item?.channels?.includes("instagram") ?? true}
                />
                Instagram
              </label>
            )}
            <label>
              <input type="checkbox" name="facebook" defaultChecked={item?.channels?.includes("facebook")} />
              Facebook
            </label>
          </fieldset>
        </div>
        <div className="editor-form-footer">
          <div>
            <ErrorMessage error={error} />
            {status && <p className="success">{status}</p>}
          </div>
          <Button variant="dark" type="submit">
            {submitLabel}
          </Button>
        </div>
      </section>
    </form>
  );
}

function EditorialWorkflow({ item, onTransition, onPublish, onRepublishInstagram, repostingInstagram, onPreview }) {
  const currentStage = workflowStageFor(item.status);
  const currentIndex = workflowStages.findIndex((stage) => stage.key === currentStage);
  const isPublished = item.status === "published";
  const canPublish = ["approved", "scheduled", "failed"].includes(item.status);

  return (
    <section className="editor-side-card editor-workflow-card">
      <div className="editor-side-heading">
        <div>
          <p className="eyebrow">Flujo editorial</p>
          <h2>Qué sigue</h2>
        </div>
        <StatusBadge tone={item.status}>{labels[item.status] || item.status}</StatusBadge>
      </div>
      <ol className="workflow-steps" aria-label="Progreso editorial">
        {workflowStages.map((stage, index) => (
          <li
            className={`${index < currentIndex ? "is-complete" : ""} ${index === currentIndex ? "is-current" : ""}`}
            key={stage.key}
          >
            <span className="workflow-step-number">{index < currentIndex ? "✓" : index + 1}</span>
            <span>
              <strong>{stage.label}</strong>
              <small>{stage.description}</small>
            </span>
          </li>
        ))}
      </ol>
      <div className="workflow-next">
        <span>Estado actual</span>
        <strong>{isPublished ? "La nota ya está publicada" : workflowStages[currentIndex]?.label}</strong>
        <p>
          {isPublished
            ? "Podés editar el contenido sin volver a recorrer el flujo."
            : "Guardá los cambios antes de avanzar al próximo paso."}
        </p>
      </div>
      <div className="workflow-actions">
        {(item.channels?.includes("instagram") || item.instagramCopy) && (
          <ButtonLink className="button-wide" to={`/preview/${encodeURIComponent(item.id)}`} variant="ghost">
            {instagramPreviewEs.review}
          </ButtonLink>
        )}
        {item.status === "idea" && (
          <Button className="button-wide" onClick={() => onTransition("draft")} variant="dark" type="button">
            Empezar borrador
          </Button>
        )}
        {item.status === "draft" && (
          <Button className="button-wide" onClick={() => onTransition("review")} variant="dark" type="button">
            Enviar a revisión
          </Button>
        )}
        {item.status === "failed" && (
          <Button className="button-wide" onClick={() => onTransition("draft")} variant="dark" type="button">
            Volver a borrador
          </Button>
        )}
        {item.status === "review" && (
          <>
            <Button className="button-wide" onClick={() => onTransition("approved")} variant="dark" type="button">
              Aprobar nota
            </Button>
            <Button className="button-wide" onClick={() => onTransition("draft")} variant="ghost" type="button">
              Volver a borrador
            </Button>
          </>
        )}
        {item.status === "approved" && item.scheduledAt && (
          <Button className="button-wide" onClick={() => onTransition("scheduled")} variant="ghost" type="button">
            Programar publicación
          </Button>
        )}
        {canPublish && (
          <Button className="button-wide" onClick={() => onPublish(false)} variant="dark" type="button">
            Publicar ahora
          </Button>
        )}
        {item.status === "publishing" && <p className="publish-hint">La publicación está en proceso.</p>}
        {isPublished && (
          <>
            <p className="publish-hint">La nota está publicada. Los cambios se guardan directamente.</p>
            <Button
              className="button-wide"
              onClick={() => {
                if (window.confirm("¿Retirar esta nota del sitio público y devolverla a borrador?")) {
                  onTransition("draft");
                }
              }}
              variant="ghost"
              type="button"
            >
              Retirar del sitio
            </Button>
            {item.channels?.includes("instagram") && (
              <Button
                className="button-wide"
                onClick={onRepublishInstagram}
                variant="ghost"
                type="button"
                disabled={repostingInstagram}
              >
                {repostingInstagram ? instagramRepostEs.pending : instagramRepostEs.action}
              </Button>
            )}
          </>
        )}
      </div>
      <details className="editor-advanced-actions">
        <summary>Acciones avanzadas</summary>
        <Button className="button-wide" onClick={onPreview} variant="ghost" type="button">
          Simular publicación
        </Button>
      </details>
    </section>
  );
}

function ContentEditorPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const [item, setItem] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [instructions, setInstructions] = useState("");
  const [files, setFiles] = useState([]);
  const [multipartProgress, setMultipartProgress] = useState(null);
  const [multipartPaused, setMultipartPaused] = useState(false);
  const multipartController = useRef(null);
  const [removingAssetKey, setRemovingAssetKey] = useState("");
  const [repostingInstagram, setRepostingInstagram] = useState(false);
  const formRef = useRef(null);
  const navigate = useNavigate();
  const load = () =>
    api(`/api/content/${id}`)
      .then(setItem)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, [id]);
  if (!item)
    return (
      <Layout>
        <section className="page-intro">
          {error ? (
            <>
              <ErrorMessage error={error} />
              <p className="muted">La publicación que buscás no está disponible o fue eliminada.</p>
              <ButtonLink to="/admin">Volver a redacción ↗</ButtonLink>
            </>
          ) : (
            <p className="muted" role="status" aria-live="polite">
              Cargando contenido…
            </p>
          )}
        </section>
      </Layout>
    );
  const requestedMode = searchParams.get("mode");
  const socialMode =
    requestedMode !== "workflow" &&
    (requestedMode === "instagram" || (item.channels?.includes("instagram") && !item.channels?.includes("website")));
  if (socialMode) return <SocialComposer publication={item} />;
  const saveCurrent = async () => {
    if (!formRef.current) return;
    const data = new FormData(formRef.current);
    if (socialMode) {
      await api(`/api/content/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          instagramCopy: data.get("instagramCopy"),
          channels: [
            ...(item.channels?.includes("website") ? ["website"] : []),
            "instagram",
            ...(data.get("facebook") ? ["facebook"] : []),
          ],
        }),
      });
      return;
    }
    await api(`/api/content/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        type: data.get("type"),
        title: data.get("title"),
        summary: data.get("summary"),
        body: data.get("body"),
        instagramCopy: data.get("instagramCopy"),
        scheduledAt: data.get("scheduledAt") ? new Date(data.get("scheduledAt")).toISOString() : null,
        author: data.get("author"),
        photographer: data.get("photographer"),
        source: data.get("source"),
        tags: String(data.get("tags") || "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
        channels: socialMode
          ? ["instagram", ...(data.get("facebook") ? ["facebook"] : [])]
          : ["website", ...(data.get("instagram") ? ["instagram"] : []), ...(data.get("facebook") ? ["facebook"] : [])],
      }),
    });
  };
  const update = async (event) => {
    event.preventDefault();
    try {
      await saveCurrent();
      setStatus("Cambios guardados.");
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const transition = async (next) => {
    try {
      await saveCurrent();
      await api(`/api/content/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setStatus(`Estado actualizado: ${labels[next]}`);
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const generate = async (kind) => {
    try {
      await api(`/api/content/${id}/generate`, {
        method: "POST",
        body: JSON.stringify({ kind, instructions }),
      });
      setStatus("Contenido generado con IA.");
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const publish = async (dryRun) => {
    try {
      await api(`/api/content/${id}/publish`, {
        method: "POST",
        body: JSON.stringify({ dryRun }),
      });
      setStatus(dryRun ? "Simulación completada." : "Publicación enviada.");
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const repostInstagram = async () => {
    if (repostingInstagram || !window.confirm(instagramRepostEs.confirm)) return;
    setRepostingInstagram(true);
    const storageKey = `afterstage:instagram-repost:${id}`;
    let idempotencyKey = window.sessionStorage.getItem(storageKey);
    if (!idempotencyKey) {
      idempotencyKey = window.crypto.randomUUID();
      window.sessionStorage.setItem(storageKey, idempotencyKey);
    }
    try {
      await api(`/api/content/${id}/repost/instagram`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({}),
      });
      window.sessionStorage.removeItem(storageKey);
      setStatus(instagramRepostEs.completed);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setRepostingInstagram(false);
    }
  };
  const upload = async () => {
    if (!files.length) return;
    try {
      const selected = [...files];
      let assets;
      if (multipartMediaUploads) {
        const uploaded = [];
        for (const file of selected) {
          if (file.size <= 5 * 1024 * 1024) {
            const form = new FormData();
            form.append("images", file);
            uploaded.push(...(await api("/api/assets", { method: "POST", body: form })));
            continue;
          }
          if (
            !file.type ||
            ![
              "image/jpeg",
              "image/png",
              "image/webp",
              "image/gif",
              "video/mp4",
              "video/quicktime",
              "video/webm",
            ].includes(file.type)
          ) {
            throw new Error(`Tipo de medio no admitido: ${file.name}`);
          }
          const key = multipartResumeKey(id);
          let entries;
          try {
            entries = JSON.parse(window.localStorage.getItem(key) || "{}");
          } catch {
            entries = {};
          }
          const identity = JSON.stringify(fileIdentity(file));
          let saved = entries[identity];
          if (!saved) {
            const idempotencyKey = window.crypto.randomUUID();
            saved = { identity: fileIdentity(file), idempotencyKey };
            entries[identity] = saved;
            window.localStorage.setItem(key, JSON.stringify(entries));
          }
          let session;
          if (saved.assetId) {
            try {
              session = await api(`/api/assets/${saved.assetId}/multipart/resume`, {
                method: "POST",
                body: JSON.stringify({}),
              });
            } catch (resumeError) {
              if (![404, 409].includes(resumeError.status)) throw resumeError;
              delete entries[identity];
              saved = { identity: fileIdentity(file), idempotencyKey: window.crypto.randomUUID() };
              entries[identity] = saved;
              window.localStorage.setItem(key, JSON.stringify(entries));
            }
          }
          if (!session) {
            session = await api("/api/assets/multipart", {
              method: "POST",
              headers: { "Idempotency-Key": saved.idempotencyKey },
              body: JSON.stringify({ contentId: id, contentType: file.type, size: file.size }),
            });
            saved.assetId = session.assetId;
            entries[identity] = saved;
            window.localStorage.setItem(key, JSON.stringify(entries));
          }
          if (session.status === "quarantined" || session.status === "clean") {
            setMultipartProgress({ name: file.name, sent: file.size, total: file.size, scanning: true });
            uploaded.push(await api(`/api/assets/${session.assetId}/multipart/complete`, { method: "POST" }));
            delete entries[identity];
            window.localStorage.setItem(key, JSON.stringify(entries));
            continue;
          }
          multipartController.current = new AbortController();
          setMultipartPaused(false);
          setMultipartProgress({ name: file.name, sent: 0, total: file.size, scanning: false });
          const transfer = await uploadMultipartParts({
            file,
            session,
            uploadedParts: session.parts || [],
            getPartUploadUrl:
              session.partUploadMode === "presigned"
                ? (partNumber, _size, sha256) =>
                    api(`/api/assets/${session.assetId}/multipart/parts/${partNumber}/url`, {
                      method: "POST",
                      body: JSON.stringify({ sha256 }),
                    })
                : undefined,
            signal: multipartController.current.signal,
            onProgress: (sent, total) => setMultipartProgress({ name: file.name, sent, total, scanning: false }),
          });
          if (transfer.paused) {
            setMultipartPaused(true);
            return;
          }
          setMultipartProgress({ name: file.name, sent: file.size, total: file.size, scanning: true });
          const cleanAsset = await api(`/api/assets/${session.assetId}/multipart/complete`, { method: "POST" });
          uploaded.push(cleanAsset);
          delete entries[identity];
          window.localStorage.setItem(key, JSON.stringify(entries));
        }
        assets = uploaded;
      } else if (directR2Uploads) {
        const invalid = selected.find(
          (file) => !directMediaTypes.has(file.type) || file.size <= 0 || file.size > directMediaMaxBytes,
        );
        if (invalid) throw new Error("Solo se aceptan fotos JPG, PNG o WEBP de hasta 5 MiB.");
        const { grants } = await api("/api/assets/grants", {
          method: "POST",
          body: JSON.stringify({
            contentId: id,
            files: selected.map((file) => ({ name: file.name, contentType: file.type, size: file.size })),
          }),
        });
        const uploaded = await Promise.all(
          grants.map(async (grant, index) => {
            const response = await fetch(grant.uploadUrl, {
              method: "PUT",
              headers: { "Content-Type": selected[index].type },
              body: selected[index],
            });
            if (!response.ok) throw new Error(`No se pudo subir ${selected[index].name}.`);
            return api(`/api/assets/${grant.assetId}/complete`, { method: "POST" });
          }),
        );
        assets = uploaded;
      } else {
        const data = new FormData();
        selected.forEach((file) => data.append("images", file));
        assets = await api("/api/assets", { method: "POST", body: data });
      }
      await api(`/api/content/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ assets: [...item.assets, ...assets] }),
      });
      setStatus(
        multipartMediaUploads
          ? "Medios escaneados y listos para la publicación."
          : directR2Uploads
            ? "Fotos subidas al almacenamiento seguro."
            : "Medios subidos.",
      );
      setFiles([]);
      setMultipartProgress(null);
      load();
    } catch (e) {
      if (e.name === "AbortError") {
        setMultipartPaused(true);
        return;
      }
      if (multipartMediaUploads && multipartProgress) {
        setMultipartPaused(true);
        setMultipartProgress((current) => (current ? { ...current, scanning: false } : current));
      }
      setError(e.message);
    }
  };
  const cancelMultipart = async () => {
    multipartController.current?.abort();
    const key = multipartResumeKey(id);
    let entries;
    try {
      entries = JSON.parse(window.localStorage.getItem(key) || "{}");
    } catch {
      entries = {};
    }
    for (const saved of Object.values(entries)) {
      if (saved.assetId)
        await api(`/api/assets/${saved.assetId}/multipart`, { method: "DELETE" }).catch(() => undefined);
    }
    window.localStorage.removeItem(key);
    setMultipartProgress(null);
    setMultipartPaused(false);
  };
  const removeAsset = async (asset) => {
    const assetKey = asset.id || asset.url;
    const message =
      asset.storage === "r2" || asset.storage === "s3"
        ? "¿Querés quitar esta foto de la nota? Se marcará para eliminación del almacenamiento después del período de gracia."
        : "¿Querés quitar este medio de la nota? El archivo no se borra del almacenamiento.";
    if (!window.confirm(message)) return;
    setRemovingAssetKey(assetKey);
    try {
      await api(`/api/content/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          assets: item.assets.filter((candidate) => (candidate.id || candidate.url) !== assetKey),
        }),
      });
      setStatus("Medio quitado de la nota.");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setRemovingAssetKey("");
    }
  };
  return (
    <Layout>
      <section className="editor-page">
        <div className="editor-page-header">
          <div>
            <button
              className="editor-back"
              onClick={() => navigate(socialMode ? "/admin/redes" : "/admin")}
              type="button"
            >
              {socialMode ? "← Volver a redes" : "← Volver a redacción"}
            </button>
            <div className="editor-kicker">
              <span>Editor</span>
              <span className={`status-badge status-${item.status}`}>{labels[item.status] || item.status}</span>
            </div>
            <h1>{socialMode ? "Editar publicación de Instagram" : "Editar nota"}</h1>
            <p className="editor-header-copy">
              {socialMode
                ? "Editá el copy de Instagram sin cambiar el formato ni el contenido de la nota vinculada."
                : "Revisá la nota, prepará sus canales y dejala lista para publicar."}
            </p>
          </div>
          <div className="editor-header-meta">
            <span className="editor-meta-label">Último cambio</span>
            <strong>{item.updatedAt ? new Date(item.updatedAt).toLocaleDateString("es-AR") : "Sin registrar"}</strong>
          </div>
        </div>
        {(item.channels?.includes("instagram") || item.instagramCopy || item.assets?.length) && (
          <div className="editor-preview-link-row">
            <Link className="button ghost" to={`/preview/${encodeURIComponent(id)}`}>
              Vista previa móvil de Instagram ↗
            </Link>
            <small>Enlace privado, solo para usuarios con sesión.</small>
          </div>
        )}
        <div className="editor-layout">
          <ContentForm
            key={item.updatedAt}
            item={item}
            onSubmit={update}
            error={error}
            status={status}
            formRef={formRef}
            socialMode={socialMode}
          />
          <aside className="editor-sidebar">
            {!socialMode && (
              <section className="editor-side-card editor-ai-card">
                <div className="editor-side-heading">
                  <div>
                    <p className="eyebrow">Asistencia</p>
                    <h2>Trabajá con IA</h2>
                  </div>
                  <span className="ai-mark">✦</span>
                </div>
                <p className="editor-side-copy">Dale una indicación breve y aplicá el resultado sobre este borrador.</p>
                <label className="sr-only" htmlFor="ai-instructions">
                  Indicaciones para la IA
                </label>
                <textarea
                  id="ai-instructions"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Ej.: hacé la bajada más directa y cercana"
                  rows="5"
                />
                <div className="editor-ai-actions">
                  <Button onClick={() => generate("full_article")} type="button">
                    Generar nota
                  </Button>
                  <Button onClick={() => generate("social_copy")} type="button">
                    Generar copys
                  </Button>
                  <Button onClick={() => generate("improve")} variant="ghost" type="button">
                    Mejorar texto
                  </Button>
                </div>
              </section>
            )}

            <section className="editor-side-card">
              <div className="editor-side-heading">
                <div>
                  <p className="eyebrow">Recursos</p>
                  <h2>Medios</h2>
                </div>
              </div>
              <ExistingMedia
                assets={item?.assets}
                onRemove={socialMode ? undefined : removeAsset}
                removingAssetKey={removingAssetKey}
              />
              {!socialMode && (
                <label className="upload upload-dropzone">
                  <span className="upload-icon">＋</span>
                  <strong>
                    {files.length
                      ? files.length +
                        " archivo" +
                        (files.length > 1 ? "s" : "") +
                        " seleccionado" +
                        (files.length > 1 ? "s" : "")
                      : directR2Uploads
                        ? "Agregar fotos"
                        : "Agregar imágenes o videos"}
                  </strong>
                  <small>
                    {multipartMediaUploads
                      ? "JPG, PNG, WEBP, GIF, MP4, MOV o WebM · hasta 200 MiB"
                      : directR2Uploads
                        ? "JPG, PNG o WEBP · máximo 5 MiB por foto"
                        : "JPG, PNG, WEBP o MP4"}
                  </small>
                  <input
                    type="file"
                    accept={
                      multipartMediaUploads
                        ? "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
                        : directR2Uploads
                          ? "image/jpeg,image/png,image/webp"
                          : "image/*,video/*"
                    }
                    multiple
                    onChange={(e) => setFiles(e.target.files)}
                  />
                </label>
              )}
              {!socialMode && (
                <Button
                  className="button-wide"
                  onClick={upload}
                  disabled={!files.length || Boolean(multipartProgress && !multipartPaused)}
                  variant="ghost"
                  type="button"
                >
                  {multipartProgress
                    ? multipartProgress.scanning
                      ? "Analizando archivo…"
                      : multipartPaused
                        ? "Reanudar carga"
                        : "Subiendo…"
                    : "Subir medios"}
                </Button>
              )}
              {multipartMediaUploads && multipartProgress && (
                <div className="multipart-upload-status" role="status" aria-live="polite">
                  <strong>{multipartProgress.name}</strong>
                  <progress max={multipartProgress.total || 1} value={multipartProgress.sent} />
                  <span>
                    {multipartProgress.scanning
                      ? "En cuarentena: esperando resultado limpio…"
                      : `${Math.round((100 * multipartProgress.sent) / (multipartProgress.total || 1))}%`}
                  </span>
                  {!multipartProgress.scanning && !multipartPaused && (
                    <Button type="button" variant="ghost" onClick={() => multipartController.current?.abort()}>
                      Pausar
                    </Button>
                  )}
                  {multipartProgress.scanning ? (
                    <span>El análisis está en curso; se mantiene en privado hasta confirmar.</span>
                  ) : (
                    <Button type="button" variant="ghost" onClick={cancelMultipart}>
                      Cancelar y borrar carga
                    </Button>
                  )}
                </div>
              )}
            </section>

            {socialMode ? (
              <section className="editor-side-card">
                <div className="editor-side-heading">
                  <div>
                    <p className="eyebrow">Instagram</p>
                    <h2>Estado de la publicación</h2>
                  </div>
                  <StatusBadge tone={item.status}>{labels[item.status] || item.status}</StatusBadge>
                </div>
                <p className="editor-side-copy">
                  {item.channels?.includes("website")
                    ? "Esta publicación comparte una nota del sitio. Los cambios de este editor se limitan al copy y los canales sociales."
                    : "Los cambios de este editor se limitan al copy y los canales sociales."}
                </p>
              </section>
            ) : (
              <EditorialWorkflow
                item={item}
                onTransition={transition}
                onPublish={publish}
                onRepublishInstagram={repostInstagram}
                repostingInstagram={repostingInstagram}
                onPreview={() => publish(true)}
              />
            )}
          </aside>
        </div>
      </section>
    </Layout>
  );
}

export function ContentPage() {
  return (
    <AuthGate allowedRoles={["admin", "editor"]}>
      <ContentEditorPage />
    </AuthGate>
  );
}

function MediaKitForm({ mediaKit, onSaved }) {
  const [value, setValue] = useState(mediaKit);
  const [status, setStatus] = useState("");
  useEffect(() => setValue(mediaKit), [mediaKit]);
  const save = async (event) => {
    event.preventDefault();
    try {
      await api("/api/press/media-kit", {
        method: "PATCH",
        body: JSON.stringify(value),
      });
      setStatus("Dossier actualizado.");
      onSaved?.();
    } catch (error) {
      setStatus(error.message);
    }
  };
  return (
    <form className="form press-dossier-form" onSubmit={save}>
      <div className="press-form-heading">
        <div>
          <p className="press-card-kicker">Identidad del medio</p>
          <h2>Dossier del medio</h2>
          <p>La información que recibe una productora cuando pide datos de Afterstage.</p>
        </div>
        <span className="press-form-index">01</span>
      </div>
      <div className="press-form-fields press-dossier-fields">
        {["name", "tagline", "mission", "audience", "team", "services", "email", "website", "instagram"].map((key) => (
          <label
            className={["mission", "audience", "team", "services"].includes(key) ? "press-field-wide" : ""}
            key={key}
          >
            {mediaKitFieldLabels[key]}
            {["mission", "audience", "team", "services"].includes(key) ? (
              <textarea
                rows="3"
                value={value[key] || ""}
                onChange={(e) => setValue({ ...value, [key]: e.target.value })}
              />
            ) : (
              <input
                type={key === "email" ? "email" : key === "website" ? "url" : "text"}
                value={value[key] || ""}
                onChange={(e) => setValue({ ...value, [key]: e.target.value })}
              />
            )}
          </label>
        ))}
      </div>
      <div className="press-form-actions">
        <Button variant="dark" type="submit">
          Guardar dossier
        </Button>
        {status && (
          <p aria-live="polite" className="success">
            {status}
          </p>
        )}
      </div>
    </form>
  );
}

function PressDashboard() {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState("");
  const [authorized, setAuthorized] = useState(() => hasSessionHint());
  const [activeSection, setActiveSection] = useState("overview");
  const [sendingAccreditationId, setSendingAccreditationId] = useState(null);
  const sendingAccreditationRef = useRef(false);
  const [event, setEvent] = useState({
    name: "",
    artist: "",
    venue: "",
    address: "",
    city: "",
    genres: "",
    tags: "",
    dates: [""],
    url: "",
  });
  const [contact, setContact] = useState({
    name: "",
    organization: "",
    email: "",
    type: "press",
  });
  const [accreditation, setAccreditation] = useState({
    eventId: "",
    contactId: "",
    subject: "Solicitud de acreditación",
    message: "",
    followUpAt: "",
  });
  const [coverage, setCoverage] = useState({
    eventId: "",
    title: "",
    url: "",
    notes: "",
  });
  const load = () =>
    api("/api/press/snapshot")
      .then(setSnapshot)
      .catch((e) => setError(e.message));
  useEffect(() => {
    if (authorized) load();
  }, [authorized]);
  const create = async (path, value, reset) => {
    try {
      const payload = { ...value };
      if (path === "/api/press/events") {
        payload.genres = String(payload.genres || "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);
        payload.tags = String(payload.tags || "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);
        payload.dates = payload.dates.filter(Boolean).map((date) => new Date(date).toISOString());
        payload.startsAt = payload.dates[0] ?? null;
        payload.endsAt = null;
      }
      payload.followUpAt = payload.followUpAt ? new Date(payload.followUpAt).toISOString() : null;
      await api(path, { method: "POST", body: JSON.stringify(payload) });
      reset();
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const send = async (id) => {
    if (sendingAccreditationRef.current) return;
    const item = snapshot?.accreditations.find((accreditationItem) => accreditationItem.id === id);
    const contact = snapshot?.contacts.find((contactItem) => contactItem.id === item?.contactId);
    const event = snapshot?.events.find((eventItem) => eventItem.id === item?.eventId);
    if (
      !window.confirm(
        pressMessagesEs.sendAccreditationConfirm({
          recipient: contact?.email || "el contacto seleccionado",
          subject: item?.subject || "la solicitud",
          event: event?.name || "el evento",
        }),
      )
    )
      return;
    sendingAccreditationRef.current = true;
    setSendingAccreditationId(id);
    const storageKey = `afterstage:accreditation-send:${id}`;
    const idempotencyKey = sessionStorage.getItem(storageKey) || globalThis.crypto.randomUUID();
    sessionStorage.setItem(storageKey, idempotencyKey);
    try {
      await api(`/api/press/accreditations/${id}/send`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ dryRun: false }),
      });
      sessionStorage.removeItem(storageKey);
      load();
    } catch (e) {
      setError(e.status === 409 ? pressMessagesEs.accreditationSendPending : e.message);
    } finally {
      sendingAccreditationRef.current = false;
      setSendingAccreditationId(null);
    }
  };
  if (!authorized)
    return (
      <Layout>
        <TokenGate onReady={() => setAuthorized(true)} />
      </Layout>
    );
  return (
    <Layout>
      <div className="press-page">
        <section className="page-intro press-hero">
          <div className="press-hero-copy">
            <p className="eyebrow">Prensa · espacio de trabajo</p>
            <h1>Centro de prensa.</h1>
            <p>Todo lo necesario para organizar eventos, contactos y coberturas, en el orden en que lo usás.</p>
          </div>
          <div className="press-hero-actions" aria-label="Acciones rápidas">
            <span>Acciones frecuentes</span>
            <Button onClick={() => setActiveSection("events")} variant="dark" type="button">
              + Nuevo evento
            </Button>
            <Button onClick={() => setActiveSection("accreditations")} variant="ghost" type="button">
              Solicitar acreditación
            </Button>
          </div>
          <ErrorMessage error={error} />
        </section>
        {snapshot && (
          <div className="press-dashboard-content" data-active-section={activeSection}>
            <div className="press-stat-grid">
              <article className="press-stat-card">
                <strong>{snapshot.events.length}</strong>
                <span>Eventos</span>
              </article>
              <article className="press-stat-card">
                <strong>{snapshot.contacts.length}</strong>
                <span>Contactos</span>
              </article>
              <article className="press-stat-card">
                <strong>{snapshot.accreditations.length}</strong>
                <span>Acreditaciones</span>
              </article>
              <article className="press-stat-card">
                <strong>{snapshot.coverages.length}</strong>
                <span>Coberturas</span>
              </article>
            </div>
            <nav aria-label="Secciones del centro de prensa" className="press-local-nav" role="tablist">
              <span>Sección</span>
              {[
                ["overview", "Resumen"],
                ["events", "Eventos"],
                ["contacts", "Contactos"],
                ["accreditations", "Acreditaciones"],
                ["coverages", "Coberturas"],
                ["dossier", "Dossier"],
                ["activity", "Actividad"],
              ].map(([key, label]) => (
                <button
                  aria-selected={activeSection === key}
                  aria-controls={`press-${key}`}
                  className={activeSection === key ? "is-active" : ""}
                  id={`press-tab-${key}`}
                  key={key}
                  onClick={() => setActiveSection(key)}
                  role="tab"
                  type="button"
                >
                  {label}
                </button>
              ))}
            </nav>
            <section
              aria-labelledby="press-tab-overview"
              className="press-overview-panel"
              data-press-section="overview"
              hidden={activeSection !== "overview"}
              id="press-overview"
              role="tabpanel"
            >
              <div>
                <p className="press-card-kicker">Panel de trabajo</p>
                <h2>¿Qué necesitás hacer?</h2>
                <p>Elegí una sección para trabajar sin recorrer formularios que no necesitás ahora.</p>
              </div>
              <div className="press-overview-actions">
                <Button onClick={() => setActiveSection("events")} variant="dark" type="button">
                  Cargar evento
                </Button>
                <Button onClick={() => setActiveSection("contacts")} variant="ghost" type="button">
                  Cargar contacto
                </Button>
                <Button onClick={() => setActiveSection("accreditations")} variant="ghost" type="button">
                  Solicitar acreditación
                </Button>
                <Button onClick={() => setActiveSection("dossier")} variant="ghost" type="button">
                  Editar dossier
                </Button>
              </div>
            </section>
            <section
              aria-labelledby="press-tab-dossier"
              className="press-dossier-section"
              data-press-section="dossier"
              hidden={activeSection !== "dossier"}
              id="press-dossier"
              role="tabpanel"
            >
              <MediaKitForm mediaKit={snapshot.mediaKit} onSaved={load} />
            </section>
            <section
              className="press-dossier-section"
              data-press-section="events"
              hidden={activeSection !== "events"}
              id="press-events"
              aria-labelledby="press-tab-events"
              role="tabpanel"
            >
              <form
                className="form press-dossier-form press-operation-form"
                id="press-event-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  create("/api/press/events", event, () =>
                    setEvent({
                      name: "",
                      artist: "",
                      venue: "",
                      address: "",
                      city: "",
                      genres: "",
                      tags: "",
                      dates: [""],
                      url: "",
                    }),
                  );
                }}
              >
                <div className="press-form-heading">
                  <div>
                    <p className="press-card-kicker">Operaciones</p>
                    <h2>Cargar evento</h2>
                    <p>Completá los datos del evento y sus fechas.</p>
                  </div>
                  <span className="press-form-index">02</span>
                </div>
                <div className="press-form-fields press-operation-fields press-event-fields">
                  {Object.entries(event).map(([key, value]) =>
                    key === "dates" ? (
                      <fieldset className="event-dates-fieldset" key={key}>
                        <legend>{eventFieldLabels[key]}</legend>
                        <p>Agregá cada fecha en la que ocurre. No tienen que ser consecutivas.</p>
                        {value.map((date, index) => (
                          <div className="event-date-row" key={`${index}-${date}`}>
                            <label>
                              <span>Fecha {index + 1}</span>
                              <input
                                required={index === 0}
                                aria-label={`Fecha del evento ${index + 1}`}
                                type="datetime-local"
                                value={date}
                                onChange={(e) =>
                                  setEvent({
                                    ...event,
                                    dates: value.map((item, itemIndex) =>
                                      itemIndex === index ? e.target.value : item,
                                    ),
                                  })
                                }
                              />
                            </label>
                            {value.length > 1 && (
                              <button
                                className="button ghost"
                                type="button"
                                onClick={() =>
                                  setEvent({ ...event, dates: value.filter((_, itemIndex) => itemIndex !== index) })
                                }
                              >
                                Quitar
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          className="button ghost"
                          type="button"
                          onClick={() => setEvent({ ...event, dates: [...value, ""] })}
                        >
                          + Agregar otra fecha
                        </button>
                      </fieldset>
                    ) : (
                      <label key={key}>
                        {eventFieldLabels[key]}
                        <input
                          required={key === "name" || key === "genres"}
                          placeholder={key === "genres" ? "rock, pop, metal" : undefined}
                          type={key === "url" ? "url" : "text"}
                          value={value}
                          onChange={(e) => setEvent({ ...event, [key]: e.target.value })}
                        />
                      </label>
                    ),
                  )}
                </div>
                <div className="press-form-actions">
                  <Button variant="dark" type="submit">
                    Guardar evento
                  </Button>
                </div>
              </form>
            </section>
            <section
              className="press-dossier-section"
              data-press-section="contacts"
              hidden={activeSection !== "contacts"}
              id="press-contacts"
              aria-labelledby="press-tab-contacts"
              role="tabpanel"
            >
              <form
                className="form press-dossier-form press-operation-form"
                id="press-contact-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  create("/api/press/contacts", contact, () =>
                    setContact({
                      name: "",
                      organization: "",
                      email: "",
                      type: "press",
                    }),
                  );
                }}
              >
                <div className="press-form-heading">
                  <div>
                    <p className="press-card-kicker">Operaciones</p>
                    <h2>Cargar contacto</h2>
                    <p>Armá y mantené actualizada tu red de prensa.</p>
                  </div>
                  <span className="press-form-index">03</span>
                </div>
                <div className="press-form-fields press-operation-fields">
                  {Object.entries(contact).map(([key, value]) => (
                    <label key={key}>
                      {contactFieldLabels[key]}
                      {key === "type" ? (
                        <select value={value} onChange={(e) => setContact({ ...contact, [key]: e.target.value })}>
                          {Object.entries(contactTypeLabels).map(([optionValue, optionLabel]) => (
                            <option key={optionValue} value={optionValue}>
                              {optionLabel}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          required={key === "name"}
                          type={key === "email" ? "email" : "text"}
                          value={value}
                          onChange={(e) => setContact({ ...contact, [key]: e.target.value })}
                        />
                      )}
                    </label>
                  ))}
                </div>
                <div className="press-form-actions">
                  <Button variant="dark" type="submit">
                    Guardar contacto
                  </Button>
                </div>
              </form>
            </section>
            <section
              className="press-dossier-section"
              data-press-section="accreditations"
              hidden={activeSection !== "accreditations"}
              id="press-accreditations"
              aria-labelledby="press-tab-accreditations"
              role="tabpanel"
            >
              <form
                className="form press-dossier-form press-operation-form"
                id="press-accreditation-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  create(
                    "/api/press/accreditations",
                    {
                      ...accreditation,
                      status: "draft",
                      sentAt: null,
                      response: "",
                      deliverables: "Nota, fotos y publicación en redes",
                    },
                    () =>
                      setAccreditation({
                        eventId: "",
                        contactId: "",
                        subject: "Solicitud de acreditación",
                        message: "",
                        followUpAt: "",
                      }),
                  );
                }}
              >
                <div className="press-form-heading">
                  <div>
                    <p className="press-card-kicker">Operaciones</p>
                    <h2>Solicitar acreditación</h2>
                    <p>Prepará una solicitud para un evento y un contacto.</p>
                  </div>
                  <span className="press-form-index">04</span>
                </div>
                <div className="press-form-fields press-operation-fields press-accreditation-fields">
                  <label>
                    Evento
                    <select
                      required
                      value={accreditation.eventId}
                      onChange={(e) =>
                        setAccreditation({
                          ...accreditation,
                          eventId: e.target.value,
                        })
                      }
                    >
                      <option value="">Elegir evento</option>
                      {snapshot.events.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Contacto
                    <select
                      required
                      value={accreditation.contactId}
                      onChange={(e) =>
                        setAccreditation({
                          ...accreditation,
                          contactId: e.target.value,
                        })
                      }
                    >
                      <option value="">Elegir contacto</option>
                      {snapshot.contacts.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Asunto
                    <input
                      required
                      value={accreditation.subject}
                      onChange={(e) =>
                        setAccreditation({
                          ...accreditation,
                          subject: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Mensaje
                    <textarea
                      required
                      rows="6"
                      value={accreditation.message}
                      onChange={(e) =>
                        setAccreditation({
                          ...accreditation,
                          message: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Seguimiento
                    <input
                      type="datetime-local"
                      value={accreditation.followUpAt}
                      onChange={(e) =>
                        setAccreditation({
                          ...accreditation,
                          followUpAt: e.target.value,
                        })
                      }
                    />
                  </label>
                </div>
                <div className="press-form-actions">
                  <Button variant="dark" type="submit">
                    Guardar solicitud
                  </Button>
                </div>
              </form>
            </section>
            <section
              className="press-dossier-section"
              data-press-section="coverages"
              hidden={activeSection !== "coverages"}
              id="press-coverages"
              aria-labelledby="press-tab-coverages"
              role="tabpanel"
            >
              <form
                className="form press-dossier-form press-operation-form"
                id="press-coverage-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  create(
                    "/api/press/coverages",
                    {
                      ...coverage,
                      publishedAt: new Date().toISOString(),
                      reach: 0,
                    },
                    () => setCoverage({ eventId: "", title: "", url: "", notes: "" }),
                  );
                }}
              >
                <div className="press-form-heading">
                  <div>
                    <p className="press-card-kicker">Operaciones</p>
                    <h2>Registrar cobertura</h2>
                    <p>Sumá el enlace y las notas de la publicación.</p>
                  </div>
                  <span className="press-form-index">05</span>
                </div>
                <div className="press-form-fields press-operation-fields press-coverage-fields">
                  <label>
                    Evento
                    <select
                      required
                      value={coverage.eventId}
                      onChange={(e) => setCoverage({ ...coverage, eventId: e.target.value })}
                    >
                      <option value="">Elegir evento</option>
                      {snapshot.events.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Título
                    <input
                      required
                      value={coverage.title}
                      onChange={(e) => setCoverage({ ...coverage, title: e.target.value })}
                    />
                  </label>
                  <label>
                    URL
                    <input
                      type="url"
                      value={coverage.url}
                      onChange={(e) => setCoverage({ ...coverage, url: e.target.value })}
                    />
                  </label>
                  <label>
                    Notas
                    <textarea
                      rows="5"
                      value={coverage.notes}
                      onChange={(e) => setCoverage({ ...coverage, notes: e.target.value })}
                    />
                  </label>
                </div>
                <div className="press-form-actions">
                  <Button variant="dark" type="submit">
                    Guardar cobertura
                  </Button>
                </div>
              </form>
            </section>
            <section
              aria-labelledby="press-tab-activity"
              className="press-records"
              data-press-section="activity"
              hidden={activeSection !== "activity"}
              id="press-activity"
              role="tabpanel"
            >
              <div className="press-section-heading">
                <div>
                  <p className="press-card-kicker">Seguimiento</p>
                  <h2>Actividad reciente</h2>
                </div>
                <p>Consultá lo que ya enviaste y registraste.</p>
              </div>
              <div className="press-records-grid">
                <div className="press-records-column">
                  <div className="press-records-heading">
                    <h3>Solicitudes enviadas</h3>
                    <span>{snapshot.accreditations.length}</span>
                  </div>
                  {snapshot.accreditations.length ? (
                    snapshot.accreditations.map((item) => (
                      <article className="press-record" key={item.id}>
                        <span>
                          {item.subject} · {item.status}
                        </span>
                        <Button
                          onClick={() => send(item.id)}
                          variant="ghost"
                          type="button"
                          disabled={sendingAccreditationId !== null}
                        >
                          {sendingAccreditationId === item.id ? pressMessagesEs.accreditationSending : "Enviar correo"}
                        </Button>
                      </article>
                    ))
                  ) : (
                    <p className="press-empty">Todavía no hay solicitudes enviadas.</p>
                  )}
                </div>
                <div className="press-records-column">
                  <div className="press-records-heading">
                    <h3>Coberturas registradas</h3>
                    <span>{snapshot.coverages.length}</span>
                  </div>
                  {snapshot.coverages.length ? (
                    snapshot.coverages.map((item) => (
                      <article className="press-record" key={item.id}>
                        <span>{item.title}</span>
                        {item.url && (
                          <a href={item.url} target="_blank" rel="noreferrer">
                            Abrir ↗
                          </a>
                        )}
                      </article>
                    ))
                  ) : (
                    <p className="press-empty">Todavía no hay coberturas registradas.</p>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </Layout>
  );
}

export function PressPage() {
  return (
    <AuthGate allowedRoles={["admin", "press"]}>
      <PressDashboard />
    </AuthGate>
  );
}
