import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api.js";
import { setSessionHint } from "../services/session.js";
import { ErrorMessage, Layout } from "../components/Layout.jsx";
import { Button } from "../components/ui/Button.jsx";
import "../styles/pages/security-sessions.css";

const formatDate = (value) => {
  if (!value) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
};

export function SecuritySessionsPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api("/api/auth/sessions");
      setSessions(result.sessions || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const revoke = async (session) => {
    const label = session.deviceLabel || "este dispositivo";
    if (!window.confirm(`¿Cerrar la sesión de ${label}?`)) return;
    setRevoking(session.id);
    setError("");
    setNotice("");
    try {
      await api(`/api/auth/sessions/${encodeURIComponent(session.id)}`, { method: "DELETE" });
      if (session.current) {
        setSessionHint(false);
        window.dispatchEvent(new Event("afterstage-auth-changed"));
        navigate("/", { replace: true });
        return;
      }
      setSessions((current) => current.filter((item) => item.id !== session.id));
      setNotice(`Sesión de ${label} cerrada.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRevoking("");
    }
  };

  return (
    <Layout>
      <section className="security-sessions-page">
        <header className="security-sessions-heading">
          <div>
            <p className="eyebrow">Cuenta / seguridad</p>
            <h1>Sesiones activas.</h1>
            <p>Revisá los navegadores conectados a tu cuenta y cerrá cualquier sesión que ya no uses.</p>
          </div>
          <div className="security-sessions-count" aria-label={`${sessions.length} sesiones activas`}>
            <strong>{sessions.length}</strong>
            <span>sesiones</span>
          </div>
        </header>

        <section aria-labelledby="security-sessions-title" className="security-sessions-list">
          <div className="security-sessions-list-heading">
            <div>
              <p className="eyebrow">Dispositivos</p>
              <h2 id="security-sessions-title">Accesos de navegador</h2>
            </div>
            <Button onClick={load} variant="ghost" type="button">
              Actualizar
            </Button>
          </div>
          <ErrorMessage error={error} />
          {notice && (
            <p className="security-sessions-notice" role="status">
              {notice}
            </p>
          )}
          {loading ? (
            <p className="security-sessions-empty" role="status">
              Cargando sesiones…
            </p>
          ) : sessions.length ? (
            <div className="security-sessions-cards">
              {sessions.map((session) => (
                <article className="security-session-card" key={session.id}>
                  <div className="security-session-card-copy">
                    <div className="security-session-card-title">
                      <h3>{session.deviceLabel || "Navegador web"}</h3>
                      {session.current && <span className="security-session-current">Este dispositivo</span>}
                    </div>
                    <p>Creada {formatDate(session.createdAt)}</p>
                    <p>Renovada {formatDate(session.lastRefreshedAt)}</p>
                    <p>Vence {formatDate(session.expiresAt)}</p>
                  </div>
                  <Button
                    className="security-session-revoke"
                    disabled={revoking === session.id}
                    onClick={() => revoke(session)}
                    type="button"
                    variant="ghost"
                  >
                    {revoking === session.id ? "Cerrando…" : "Cerrar sesión"}
                  </Button>
                </article>
              ))}
            </div>
          ) : (
            <p className="security-sessions-empty">No hay otras sesiones activas para mostrar.</p>
          )}
        </section>
      </section>
    </Layout>
  );
}
