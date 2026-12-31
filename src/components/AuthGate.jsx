import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, encryptAuthSecret } from "../services/api.js";
import { ErrorMessage, Layout } from "./Layout.jsx";
import { Button, ButtonLink } from "./ui/Button.jsx";
import { TextField } from "./ui/TextField.jsx";
import { setSessionHint } from "../services/session.js";
import { authMessagesEs } from "../i18n/es-AR.dictionary.js";

let turnstileLoadPromise;

const loadTurnstile = () => {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!turnstileLoadPromise) {
    turnstileLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.afterstageTurnstile = "true";
      script.onload = () =>
        window.turnstile ? resolve(window.turnstile) : reject(new Error("No se pudo cargar la verificación"));
      script.onerror = () => reject(new Error("No se pudo cargar la verificación"));
      document.head.appendChild(script);
    }).catch((error) => {
      turnstileLoadPromise = undefined;
      throw error;
    });
  }
  return turnstileLoadPromise;
};

function TurnstileChallenge({ siteKey, onToken, resetKey }) {
  const container = useRef(null);
  const onTokenRef = useRef(onToken);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let active = true;
    let widgetId;
    setLoadError("");
    void loadTurnstile()
      .then((turnstile) => {
        if (!active || !container.current) return;
        container.current.replaceChildren();
        widgetId = turnstile.render(container.current, {
          sitekey: siteKey,
          action: "login",
          callback: (token) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(""),
          "error-callback": () => onTokenRef.current(""),
        });
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      });
    return () => {
      active = false;
      if (widgetId !== undefined && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey, resetKey]);

  return (
    <div className="auth-captcha" aria-label="Verificación adicional de acceso">
      <p>Por seguridad, completá esta verificación para continuar.</p>
      <div ref={container} />
      {loadError && (
        <p className="error" role="alert">
          {loadError}
        </p>
      )}
    </div>
  );
}

export function LoginForm({ onReady, collaboratorOnly = false, showCollaborator = true }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [collaborator, setCollaborator] = useState(collaboratorOnly);
  const [registering, setRegistering] = useState(false);
  const [mode, setMode] = useState(() =>
    searchParams.get("reset") ? "reset" : searchParams.get("recover") ? "recover" : "login",
  );
  const [recoverySent, setRecoverySent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [captchaSiteKey, setCaptchaSiteKey] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const [resetToken] = useState(() => searchParams.get("reset") || "");
  useEffect(() => {
    if (resetToken) setSearchParams({}, { replace: true });
  }, [resetToken, setSearchParams]);
  const setAuthMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setRecoverySent(false);
    setPassword("");
    setPasswordConfirmation("");
    setCaptchaSiteKey("");
    setCaptchaToken("");
    setCaptchaResetKey((value) => value + 1);
    if (nextMode === "login") setSearchParams({});
  };

  const signIn = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (registering && password !== passwordConfirmation) throw new Error("Las contraseñas no coinciden");
      if (captchaSiteKey && !captchaToken) throw new Error("Completá la verificación adicional para continuar.");
      const encryptionKey = await api("/api/auth/public-key");
      const passwordCiphertext = await encryptAuthSecret(password, encryptionKey.publicKey);
      const result = await api(registering ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify(
          registering
            ? { email: identifier, keyId: encryptionKey.keyId, passwordCiphertext }
            : { identifier, keyId: encryptionKey.keyId, passwordCiphertext, ...(captchaToken ? { captchaToken } : {}) },
        ),
      });
      setSessionHint(true);
      window.dispatchEvent(new Event("afterstage-auth-changed"));
      onReady(result.user);
    } catch (requestError) {
      if (requestError.status === 428 && requestError.data?.captcha?.siteKey) {
        setCaptchaSiteKey(requestError.data.captcha.siteKey);
        setCaptchaToken("");
        setCaptchaResetKey((value) => value + 1);
        setError("");
        return;
      }
      if (requestError.data?.captcha?.invalid) {
        setCaptchaToken("");
        setCaptchaResetKey((value) => value + 1);
      }
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const requestRecovery = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await api("/api/auth/recover", {
        method: "POST",
        body: JSON.stringify({ email: identifier }),
      });
      if (!result.serviceReady) throw new Error(authMessagesEs.recoveryUnavailable);
      setRecoverySent(true);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (password.length < 12) throw new Error("La contraseña debe tener al menos 12 caracteres");
      if (password !== passwordConfirmation) throw new Error("Las contraseñas no coinciden");
      const encryptionKey = await api("/api/auth/public-key");
      const passwordCiphertext = await encryptAuthSecret(password, encryptionKey.publicKey);
      await api("/api/auth/reset", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, keyId: encryptionKey.keyId, passwordCiphertext }),
      });
      setSearchParams({});
      setMode("login");
      setPassword("");
      setPasswordConfirmation("");
      setRecoverySent(true);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  if (mode === "recover")
    return (
      <form className="form token-gate auth-form" onSubmit={requestRecovery}>
        <p className="eyebrow">Volver a entrar</p>
        <h1>Recuperá tu acceso.</h1>
        <p>Indicá el email de tu cuenta y te enviamos un enlace de recuperación.</p>
        <TextField
          autoComplete="email"
          label="Email"
          name="recoveryEmail"
          onChange={(event) => setIdentifier(event.target.value)}
          required
          type="email"
          value={identifier}
        />
        <p className="auth-help">
          Por seguridad, siempre mostramos el mismo mensaje aunque el email no esté registrado.
        </p>
        {recoverySent && (
          <p className="success" role="status">
            Si la cuenta existe, vas a recibir un enlace para recuperar el acceso.
          </p>
        )}
        <ErrorMessage error={error} />
        <Button className="dark" disabled={loading} type="submit">
          {loading ? "Enviando…" : "Enviar enlace"}
        </Button>
        <Button className="ghost" onClick={() => setAuthMode("login")}>
          Volver a iniciar sesión
        </Button>
      </form>
    );

  if (mode === "reset")
    return (
      <form className="form token-gate auth-form" onSubmit={resetPassword}>
        <p className="eyebrow">Nuevo acceso</p>
        <h1>Elegí una contraseña nueva.</h1>
        <p>Usá al menos 12 caracteres. La contraseña se cifra antes de enviarse.</p>
        <TextField
          autoComplete="new-password"
          label="Nueva contraseña"
          minLength={12}
          name="newPassword"
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
        <TextField
          autoComplete="new-password"
          label="Repetir contraseña"
          minLength={12}
          name="passwordConfirmation"
          onChange={(event) => setPasswordConfirmation(event.target.value)}
          required
          type="password"
          value={passwordConfirmation}
        />
        {recoverySent && (
          <p className="success" role="status">
            Contraseña actualizada. Ya podés iniciar sesión.
          </p>
        )}
        <ErrorMessage error={error} />
        <Button className="dark" disabled={loading} type="submit">
          {loading ? "Guardando…" : "Guardar contraseña"}
        </Button>
        <Button className="ghost" onClick={() => setAuthMode("login")}>
          Volver a iniciar sesión
        </Button>
      </form>
    );

  return (
    <form className="form token-gate auth-form" onSubmit={signIn}>
      <h1>
        {collaborator ? (registering ? "Registrarme como colaborador" : "Ingreso de colaborador") : "Iniciar sesión"}
      </h1>
      <p>
        {collaborator
          ? "Participá de la comunidad y enviá propuestas autenticadas."
          : "Usá tu usuario o email y contraseña del medio."}
      </p>
      <TextField
        autoComplete={collaborator ? "email" : "username"}
        label={collaborator ? "Email" : "Usuario o email"}
        name="identifier"
        onChange={(event) => setIdentifier(event.target.value)}
        required
        type={collaborator ? "email" : "text"}
        value={identifier}
      />
      <TextField
        autoComplete="current-password"
        label="Contraseña"
        name="password"
        onChange={(event) => setPassword(event.target.value)}
        required
        type="password"
        value={password}
      />
      <button className="auth-recovery-link" type="button" onClick={() => setAuthMode("recover")}>
        ¿Perdiste el acceso? Recuperá tu contraseña
      </button>
      {captchaSiteKey && (
        <TurnstileChallenge
          key={captchaResetKey}
          onToken={setCaptchaToken}
          resetKey={captchaResetKey}
          siteKey={captchaSiteKey}
        />
      )}
      {recoverySent && (
        <p className="success" role="status">
          {authMessagesEs.passwordUpdated}
        </p>
      )}
      {collaborator && registering && (
        <TextField
          autoComplete="new-password"
          label="Repetir contraseña"
          minLength={12}
          name="passwordConfirmation"
          onChange={(event) => setPasswordConfirmation(event.target.value)}
          required
          type="password"
          value={passwordConfirmation}
        />
      )}
      <Button className="dark" disabled={loading} type="submit">
        {loading ? "Procesando…" : registering ? "Crear cuenta" : "Ingresar"}
      </Button>
      {collaborator && (
        <Button className="ghost" onClick={() => setRegistering((value) => !value)}>
          {registering ? "Ya tengo una cuenta" : "Registrarme"}
        </Button>
      )}
      {!collaborator && showCollaborator && (
        <Button className="ghost" onClick={() => setCollaborator(true)}>
          Colaborador
        </Button>
      )}
      <ErrorMessage error={error} />
    </form>
  );
}

export function AuthGate({ allowedRoles, children }) {
  const rolesKey = allowedRoles.join(",");
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [accessDenied, setAccessDenied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api("/api/auth/session")
      .then(({ user: actor }) => {
        if (!active) return;
        setSessionHint(Boolean(actor));
        if (!actor) {
          setUser(null);
          setAccessDenied(false);
          return;
        }
        if (!(actor.roles || []).some((role) => allowedRoles.includes(role))) {
          setAccessDenied(true);
          setUser(null);
          setError("");
          return;
        }
        setUser(actor);
        setAccessDenied(false);
        setError("");
      })
      .catch((requestError) => {
        if (!active) return;
        setSessionHint(false);
        setUser(null);
        setAccessDenied(requestError.status === 403);
        setError(requestError.status === 403 ? "" : requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rolesKey]);

  if (loading)
    return (
      <Layout>
        <section className="page-intro">
          <p className="muted">Verificando permisos…</p>
        </section>
      </Layout>
    );

  if (accessDenied)
    return (
      <Layout>
        <section className="page-intro">
          <p className="eyebrow">Acceso restringido</p>
          <h1>No tenés permiso para esta sección.</h1>
          <p className="muted">Tu sesión sigue activa. Pedí el rol correspondiente o volvé al inicio.</p>
          <ButtonLink className="dark" to="/">
            Volver al inicio
          </ButtonLink>
        </section>
      </Layout>
    );

  if (!user)
    return (
      <Layout>
        <LoginForm
          onReady={(actor) => {
            if (!(actor.roles || []).some((role) => allowedRoles.includes(role))) {
              setAccessDenied(true);
              setError("");
              return;
            }
            setSessionHint(true);
            setUser(actor);
            setAccessDenied(false);
            setError("");
          }}
        />
        {error && (
          <p aria-live="polite" className="error token-gate" role="alert">
            {error}
          </p>
        )}
      </Layout>
    );

  return typeof children === "function" ? children(user) : children;
}
