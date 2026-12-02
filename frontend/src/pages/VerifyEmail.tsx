import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { authService } from "../services/authService";
import { useAuth } from "../context/AuthContext";
import { apiErrorMessage } from "../services/api";

type Status = "loading" | "ok" | "error" | "idle";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const nav = useNavigate();
  const { verifyAccount } = useAuth();
  const [status, setStatus] = useState<Status>(token ? "loading" : "idle");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus("idle");
      setMessage("No hay token en el enlace. Usa el enlace completo del correo o solicita uno nuevo.");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        // verifyAccount con email vacío: el backend acepta solo token
        const result = await verifyAccount("", token);
        if (cancelled) return;
        if (result.ok) {
          setStatus("ok");
          setMessage(result.message || "Cuenta verificada. Ya puedes entrar.");
          setTimeout(() => nav("/inicio", { replace: true }), 1500);
        } else {
          setStatus("error");
          setMessage(result.message || "No se pudo verificar el enlace.");
        }
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setMessage(apiErrorMessage(err, "Error al verificar el correo."));
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const resend = async () => {
    if (!email.trim()) {
      setMessage("Escribe el correo con el que te registraste.");
      return;
    }
    setResending(true);
    try {
      const r = await authService.resendVerification(email.trim());
      setMessage(r.message);
      setStatus(r.ok ? "idle" : "error");
    } catch (err) {
      setMessage(apiErrorMessage(err, "No se pudo reenviar el correo."));
      setStatus("error");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="verify-page">
      <div className="verify-card">
        <div className="verify-status">
          {status === "loading" && <i className="ti ti-loader" />}
          {status === "ok" && <i className="ti ti-circle-check" style={{ color: "var(--em-500)" }} />}
          {status === "error" && <i className="ti ti-circle-x" style={{ color: "var(--red)" }} />}
          {status === "idle" && <i className="ti ti-mail" />}
        </div>
        <h1>
          {status === "loading" && "Verificando correo…"}
          {status === "ok" && "¡Correo verificado!"}
          {status === "error" && "No se pudo verificar"}
          {status === "idle" && "Verificación de correo"}
        </h1>
        <p>{message}</p>

        {(status === "error" || status === "idle") && (
          <div style={{ textAlign: "left", marginTop: 16 }}>
            <label className="field" style={{ display: "block", marginBottom: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Reenviar verificación</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                style={{ width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 10, border: "1.5px solid var(--line)" }}
              />
            </label>
            <button type="button" className="btn btn-primary" onClick={resend} disabled={resending} style={{ width: "100%" }}>
              {resending ? "Enviando…" : "Reenviar enlace"}
            </button>
          </div>
        )}

        <p style={{ marginTop: 20, fontSize: 13 }}>
          <Link to="/acceso">Volver al acceso</Link>
        </p>
      </div>
    </div>
  );
}
