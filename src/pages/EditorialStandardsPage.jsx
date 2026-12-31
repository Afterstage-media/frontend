import { useEffect, useMemo, useState } from "react";
import { AuthGate } from "../components/AuthGate.jsx";
import { api } from "../services/api.js";

const sections = [
  ["purpose", "Propósito", "Una frase que define para qué publicamos."],
  ["accuracy", "Precisión", "Una regla por línea."],
  ["writing", "Redacción", "Una regla por línea."],
  ["images", "Imágenes", "Una regla por línea."],
  ["finalCheck", "Control final", "Una pregunta o control por línea."],
];
const clone = (value) => JSON.parse(JSON.stringify(value));
const normalize = (value) => ({
  purpose: value.purpose.trim(),
  accuracy: value.accuracy
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean),
  writing: value.writing
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean),
  images: value.images
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean),
  finalCheck: value.finalCheck
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean),
});
const toDraft = (value) =>
  Object.fromEntries(sections.map(([key]) => [key, Array.isArray(value[key]) ? value[key].join("\n") : value[key]]));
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
        ? sections.filter(([key]) => JSON.stringify(current[key]) !== JSON.stringify(record.standards[key]))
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
          {sections.map(([key, label, hint]) => (
            <label className="standards-field" key={key}>
              <span>{label}</span>
              <small>{hint}</small>
              {key === "purpose" ? (
                <textarea
                  rows="3"
                  value={draft[key]}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                />
              ) : (
                <textarea
                  rows={Math.min(10, Math.max(4, draft[key].split("\n").length + 1))}
                  value={draft[key]}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                />
              )}
            </label>
          ))}
          <div className="standards-actions">
            <button
              type="button"
              className="button dark"
              disabled={
                saving || !changed.length || !current.purpose || sections.slice(1).some(([key]) => !current[key].length)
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
                {changed.map(([key, label]) => (
                  <li key={key}>
                    <strong>{label}</strong>
                    <div className="standards-diff">
                      <div>
                        <small>Actual · revisión {record.revision}</small>
                        <pre>{previewValue(record.standards[key])}</pre>
                      </div>
                      <div>
                        <small>Propuesto · revisión {record.revision + 1}</small>
                        <pre>{previewValue(current[key])}</pre>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="standards-safety">
            Los controles de fuentes, atribución, permisos de imágenes y revisión editorial permanecen activos.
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
