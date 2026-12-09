import { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { ErrorMessage, Layout } from "../components/Layout.jsx";
import { Button } from "../components/ui/Button.jsx";
import { FormField } from "../components/ui/FormField.jsx";
import { TextField } from "../components/ui/TextField.jsx";
import "../styles/pages/bug-reports.css";

const freshForm = () => ({ type: "BUG", title: "", description: "", steps: "", affectedPath: "" });
const labels = { OPEN: "Abierto", RESOLVED: "Resuelto" };

export function BugReportsPage() {
  const [form, setForm] = useState(freshForm);
  const [reports, setReports] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = async () => {
    const result = await api("/api/bug-reports?status=ALL&limit=20");
    setReports(result.reports ?? []);
  };

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { report } = await api("/api/bug-reports", {
        method: "POST",
        body: JSON.stringify({
          type: form.type,
          title: form.title,
          description: form.description,
          steps: form.steps,
          ...(form.affectedPath.trim() ? { pageUrl: form.affectedPath.trim() } : {}),
        }),
      });
      setForm(freshForm());
      setMessage(
        report?.id ? `Reporte recibido. Referencia: ${report.id}` : "Reporte recibido y asociado a tu cuenta.",
      );
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout>
      <main className="bug-reports-page">
        <header className="page-intro">
          <p className="eyebrow">Ayudanos a mejorar</p>
          <h1>Reportar un problema.</h1>
          <p>Contanos qué pasó. Los reportes quedan privados y asociados a tu cuenta de AfterStage.</p>
        </header>
        <div className="bug-reports-grid">
          <form className="bug-report-form" onSubmit={submit}>
            <FormField htmlFor="bug-report-type" label="Tipo de reporte">
              <select
                id="bug-report-type"
                value={form.type}
                onChange={(event) => setForm({ ...form, type: event.target.value })}
              >
                <option value="BUG">Error o comportamiento inesperado</option>
                <option value="MISSING_FEATURE">Función que falta</option>
              </select>
            </FormField>
            <TextField
              label="Título"
              name="bug-report-title"
              maxLength={160}
              minLength={4}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Por ejemplo: No se guarda el borrador"
              required
              value={form.title}
            />
            <FormField htmlFor="bug-report-description" label="Qué pasó">
              <textarea
                id="bug-report-description"
                maxLength={4000}
                minLength={10}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="¿Qué intentabas hacer y qué ocurrió?"
                required
                rows={5}
                value={form.description}
              />
            </FormField>
            <FormField htmlFor="bug-report-steps" label="Pasos para reproducir" optional>
              <textarea
                id="bug-report-steps"
                maxLength={3000}
                onChange={(event) => setForm({ ...form, steps: event.target.value })}
                placeholder={"1. Abrí…\n2. Elegí…\n3. Presioná…"}
                rows={4}
                value={form.steps}
              />
            </FormField>
            <TextField
              label="Ruta afectada (opcional)"
              name="bug-report-path"
              maxLength={240}
              onChange={(event) => setForm({ ...form, affectedPath: event.target.value })}
              placeholder="/admin/redes"
              value={form.affectedPath}
            />
            <p className="muted">
              No adjuntamos capturas ni datos del dispositivo automáticamente. Evitá incluir contraseñas o información
              privada.
            </p>
            <ErrorMessage error={error} />
            {message && (
              <p aria-live="polite" className="success" role="status">
                {message}
              </p>
            )}
            <Button className="dark" disabled={busy} type="submit">
              {busy ? "Enviando…" : "Enviar reporte"}
            </Button>
          </form>
          <section aria-labelledby="bug-reports-list-title" className="bug-reports-list">
            <div className="bug-reports-list-header">
              <p className="eyebrow">Seguimiento</p>
              <h2 id="bug-reports-list-title">Tus reportes recientes</h2>
            </div>
            {reports.length ? (
              <ul>
                {reports.map((report) => (
                  <li key={report.id}>
                    <div>
                      <span className={`bug-report-status is-${report.status.toLowerCase()}`}>
                        {labels[report.status] ?? report.status}
                      </span>
                      <span className="bug-report-type">{report.type === "MISSING_FEATURE" ? "Función" : "Error"}</span>
                    </div>
                    <strong>{report.title}</strong>
                    <p>{report.description}</p>
                    <time dateTime={report.createdAt}>
                      {new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" }).format(new Date(report.createdAt))}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Todavía no hay reportes en tu cuenta.</p>
            )}
          </section>
        </div>
      </main>
    </Layout>
  );
}
