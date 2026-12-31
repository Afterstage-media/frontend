import { useEffect, useMemo, useState } from "react";
import { AuthGate } from "../components/AuthGate.jsx";
import { api } from "../services/api.js";

const sections = [
  ["purpose", "purpose", "Propósito", "Una frase que define para qué publicamos."],
  ["accuracy", "accuracy", "Precisión", "Una regla por línea."],
  ["writing", "writing", "Redacción", "Una regla por línea."],
  ["images", "images", "Imágenes", "Una regla por línea."],
  [
    "visualPolicy.relevance",
    "visualRelevance",
    "Imagen · relevancia",
    "¿Coincide con artista, tema y propósito de la pieza?",
  ],
  [
    "visualPolicy.quality",
    "visualQuality",
    "Imagen · calidad y legibilidad",
    "Resolución, encuadre y lectura en el formato de destino.",
  ],
  [
    "visualPolicy.truth",
    "visualTruth",
    "Imagen · contexto y veracidad",
    "Identidad, fecha, lugar y acción deben estar respaldados; explicitá incertidumbre.",
  ],
  [
    "visualPolicy.provenance",
    "visualProvenance",
    "Imagen · procedencia y atribución",
    "Registrá fuente y crédito cuando corresponda; no inventes permisos ni derechos.",
  ],
  ["finalCheck", "finalCheck", "Control final", "Una pregunta o control por línea."],
];
const clone = (value) => JSON.parse(JSON.stringify(value));
const readPath = (value, path) => path.split(".").reduce((result, key) => result?.[key], value);
const parseLines = (value) =>
  value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
const normalize = (value) => {
  const visualPolicy = Object.fromEntries(
    sections
      .filter(([path]) => path.startsWith("visualPolicy."))
      .map(([path, draftKey]) => [path.split(".")[1], value[draftKey].trim()])
      .filter(([, rule]) => rule),
  );
  return {
    purpose: value.purpose.trim(),
    accuracy: parseLines(value.accuracy),
    writing: parseLines(value.writing),
    images: parseLines(value.images),
    ...(Object.keys(visualPolicy).length ? { visualPolicy } : {}),
    finalCheck: parseLines(value.finalCheck),
  };
};
const toDraft = (value) =>
  Object.fromEntries(
    sections.map(([path, draftKey]) => {
      const entry = readPath(value, path);
      return [draftKey, Array.isArray(entry) ? entry.join("\n") : (entry ?? "")];
    }),
  );
const previewValue = (value) => (Array.isArray(value) ? value.map((line) => `• ${line}`).join("\n") : value);

function StandardsEditor() {
  const [record, setRecord] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const current = useMemo(() => (draft ? normalize(draft) : null), [draft]);
  const changed = useMemo(
    () =>
      current && record
        ? sections.filter(
            ([path]) => JSON.stringify(readPath(current, path)) !== JSON.stringify(readPath(record.standards, path)),
          )
        : [],
    [current, record],
  );

  const load = async () => {
    const result = await api("/api/social-editorial-standards");
    setRecord(result);
    setDraft(toDraft(result.standards));
  };
  useEffect(() => {
    load().catch((reason) => setError(reason.message));
  }, []);

  const save = async () => {
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const result = await api("/api/social-editorial-standards", {
        method: "PUT",
        body: JSON.stringify({ standards: current, expectedRevision: record.revision }),
      });
      setRecord(result);
      setDraft(toDraft(result.standards));
      setNotice("Estándares guardados. La pauta global ahora está en uso por la generación editorial.");
    } catch (reason) {
      if (reason.status === 409)
        setError("Otra persona guardó cambios mientras editabas. Recargá la versión actual antes de volver a guardar.");
      else setError(reason.message);
    } finally {
      setSaving(false);
    }
  };
  const cancel = () => {
    setDraft(toDraft(record.standards));
    setError("");
    setNotice("Edición cancelada.");
  };

  if (!draft || !record)
    return (
      <main className="standards-page">
        <p>{error || "Cargando estándares…"}</p>
      </main>
    );
  return (
    <main className="standards-page">
      <header className="standards-heading">
        <p className="eyebrow">Configuración editorial</p>
        <h1>Estándares de publicación</h1>
        <p>
          Norma editorial global aplicada a copy, paquetes y generación automática. Las guías por tipo, el estilo visual
          y la voz del notero siguen siendo capas separadas.
        </p>
        <p className="standards-meta">
          Revisión {record.revision}
          {record.updatedAt
            ? ` · Actualizada ${new Date(record.updatedAt).toLocaleString("es-AR")}`
            : " · Defaults iniciales"}
        </p>
      </header>
      {error && (
        <div className="standards-message error" role="alert">
          {error}{" "}
          <button type="button" onClick={() => load().catch((reason) => setError(reason.message))}>
            Recargar
          </button>
        </div>
      )}
      {notice && (
        <div className="standards-message" role="status">
          {notice}
        </div>
      )}
      <div className="standards-layout">
        <section className="standards-form" aria-label="Editar estándares">
          {sections.map(([path, draftKey, label, hint]) => (
            <label className="standards-field" key={path}>
              <span>{label}</span>
              <small>{hint}</small>
              {draftKey === "purpose" || draftKey.startsWith("visual") ? (
                <textarea
                  rows={draftKey === "purpose" ? "3" : "4"}
                  value={draft[draftKey]}
                  onChange={(event) => setDraft({ ...draft, [draftKey]: event.target.value })}
                />
              ) : (
                <textarea
                  rows={Math.min(10, Math.max(4, draft[draftKey].split("\n").length + 1))}
                  value={draft[draftKey]}
                  onChange={(event) => setDraft({ ...draft, [draftKey]: event.target.value })}
                />
              )}
            </label>
          ))}
          <div className="standards-actions">
            <button
              type="button"
              className="button dark"
              disabled={
                saving ||
                !changed.length ||
                !current.purpose ||
                ["accuracy", "writing", "images", "finalCheck"].some((key) => !current[key].length)
              }
              onClick={save}
            >
              {saving ? "Guardando…" : "Guardar revisión"}
            </button>
            <button type="button" className="button" disabled={saving || !changed.length} onClick={cancel}>
              Cancelar
            </button>
          </div>
        </section>
        <aside className="standards-preview" aria-live="polite">
          <h2>Vista previa y cambios</h2>
          {!changed.length ? (
            <p>Sin cambios pendientes. Los estándares persistidos se incorporan al próximo prompt de Gemini.</p>
          ) : (
            <>
              <p>
                {changed.length} sección{changed.length === 1 ? " modificada" : "es modificadas"} · se guardará como
                revisión {record.revision + 1}
              </p>
              <ul>
                {changed.map(([path, , label]) => (
                  <li key={path}>
                    <strong>{label}</strong>
                    <div className="standards-diff">
                      <div>
                        <small>Actual · revisión {record.revision}</small>
                        <pre>{previewValue(readPath(record.standards, path)) || "(sin configurar)"}</pre>
                      </div>
                      <div>
                        <small>Propuesto · revisión {record.revision + 1}</small>
                        <pre>{previewValue(readPath(current, path)) || "(sin configurar)"}</pre>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="standards-safety">
            No se exige fuente oficial ni aprobación humana individual para recomendar una imagen. Evaluá pertinencia,
            calidad, contexto y procedencia; indicá incertidumbre y no afirmes derechos sin respaldo.
          </p>
        </aside>
      </div>
    </main>
  );
}

export function EditorialStandardsPage() {
  return (
    <AuthGate allowedRoles={["admin", "editor"]}>
      <StandardsEditor />
    </AuthGate>
  );
}
