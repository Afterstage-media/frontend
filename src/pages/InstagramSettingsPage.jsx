import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";
import { AuthGate } from "../components/AuthGate.jsx";
import { ErrorMessage, Layout } from "../components/Layout.jsx";
import { Button } from "../components/ui/Button.jsx";

const formatExpiry = (value) => {
  if (!value) return "Sin vencimiento informado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Fecha no disponible" : date.toLocaleString("es-AR");
};

function InstagramSettings() {
  const [connections, setConnections] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [removingAccountId, setRemovingAccountId] = useState("");
  const [metaAppPermissionsUrl, setMetaAppPermissionsUrl] = useState("");

  const load = () => {
    setLoading(true);
    api("/api/integrations/instagram")
      .then(({ connections: next, metaAppPermissionsUrl: permissionsUrl }) => {
        setConnections(next || []);
        setMetaAppPermissionsUrl(permissionsUrl || "");
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const removeConnection = async (accountId) => {
    if (
      !window.confirm(
        "¿Querés remover esta conexión de Instagram? Se borrará el acceso guardado en Afterstage y podrás volver a conectarla después.",
      )
    ) {
      return;
    }

    setError("");
    setRemovingAccountId(accountId);
    try {
      await api(`/api/integrations/instagram/${encodeURIComponent(accountId)}`, { method: "DELETE" });
      setConnections((current) => current.filter((connection) => connection.accountId !== accountId));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRemovingAccountId("");
    }
  };

  return (
    <Layout>
      <section className="page-intro">
        <Link className="editor-back" to="/admin">
          ← Volver a redacción
        </Link>
        <p className="eyebrow">Integraciones</p>
        <h1>Instagram conectado.</h1>
        <p>Conectá una cuenta profesional. Los tokens se canjean en el servidor y se guardan cifrados.</p>
        <div className="actions">
          <Button onClick={() => (window.location.href = "/api/integrations/instagram/connect")}>
            Conectar con Instagram ↗
          </Button>
          <Button
            variant="ghost"
            onClick={() => (window.location.href = "/api/integrations/instagram/connect-facebook")}
          >
            Conectar con Facebook para colaboraciones ↗
          </Button>
        </div>
        <p className="muted">
          Meta pedirá instagram_basic, instagram_manage_contents, pages_show_list y pages_read_engagement para descubrir
          la Page vinculada y confirmar la publicación. El consentimiento queda limitado a esta cuenta profesional y no
          cambia la conexión usada para publicar o consultar métricas.
        </p>
        {metaAppPermissionsUrl && (
          <p>
            <a href={metaAppPermissionsUrl} target="_blank" rel="noreferrer">
              Revisar permisos y acceso de la app en Meta ↗
            </a>
          </p>
        )}
      </section>
      <ErrorMessage error={error} />
      {loading ? (
        <p className="muted">Cargando conexiones…</p>
      ) : connections.length ? (
        <div className="admin-list">
          {connections.map((connection) => (
            <article className="admin-record" key={connection.accountId}>
              <div>
                <small>Cuenta profesional de Instagram</small>
                <h3>@{connection.username}</h3>
                <p>
                  Conexión:{" "}
                  {connection.apiHost === "facebook"
                    ? "Facebook Login (colaboraciones y permisos completos)"
                    : "Instagram Login"}
                  .
                </p>
                <p>Conectada el {formatExpiry(connection.connectedAt)}.</p>
                <p>Token válido hasta: {formatExpiry(connection.expiresAt)}.</p>
                <p>
                  Retiro:{" "}
                  {connection.deletionAuthorization?.configured
                    ? `autorizado por el Owner el ${formatExpiry(connection.deletionAuthorization.authorizedAt)}`
                    : "requiere consentimiento separado del Owner"}
                </p>
              </div>
              <div className="actions">
                <span>{connection.scopes?.length || 0} permisos</span>
                <Button
                  type="button"
                  disabled={removingAccountId === connection.accountId}
                  onClick={() => removeConnection(connection.accountId)}
                  variant="ghost"
                >
                  {removingAccountId === connection.accountId ? "Removiendo…" : "Remover conexión"}
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted">Todavía no hay una cuenta de Instagram conectada.</p>
      )}
    </Layout>
  );
}

export function InstagramSettingsPage() {
  return (
    <AuthGate allowedRoles={["admin", "social"]}>
      {(user) => (
        <>
          {user.roles?.includes("admin") && (
            <div className="token-gate">
              <Button
                variant="ghost"
                onClick={() => (window.location.href = "/api/integrations/instagram/connect-facebook-delete")}
              >
                Autorizar retiros con Meta ↗
              </Button>
            </div>
          )}
          <InstagramSettings />
        </>
      )}
    </AuthGate>
  );
}
