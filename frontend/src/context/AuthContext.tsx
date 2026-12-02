/**
 * AuthContext conectado al backend real (FastAPI + PostgreSQL).
 *
 * Flujo de registro seguro:
 *  1. register() envía los datos al backend (/auth/request-verification).
 *     El backend genera el token, lo guarda hasheado en PostgreSQL y lo
 *     envía solo por correo. El frontend NO genera ni almacena el código.
 *  2. verifyAccount() envía email + código a /auth/verify-and-register.
 *     El backend valida, crea la cuenta y devuelve el JWT.
 *
 * Los datos del formulario se guardan temporalmente en localStorage solo
 * para poder rellenar el perfil local (extras) tras la verificación; el
 * token de seguridad nunca se guarda en el navegador.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "../types/User";
import { authService } from "../services/authService";
import { toUsuarioCreatePayload, userFromBackend } from "../services/mappers";
import { apiErrorMessage } from "../services/api";
import { loadProfileExtras, saveProfileExtras, type ProfileExtras } from "../services/profileExtras";

interface RegisterResult {
  ok: boolean;
  message: string;
}

interface VerifyResult {
  ok: boolean;
  message: string;
}

interface AuthContextType {
  user: User | null;
  register: (data: Omit<User, "id">) => Promise<RegisterResult>;
  verifyAccount: (correo: string, token: string) => Promise<VerifyResult>;
  login: (correo: string, password: string) => Promise<{ ok: boolean; message: string }>;
  logout: () => void;
  updateUser: (data: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const CURRENT_KEY = "homefix_current_user";
const PENDING_KEY = "homefix_pending_registration";

interface PendingRegistration {
  data: Omit<User, "id">;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(CURRENT_KEY) || "null");
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (user) localStorage.setItem(CURRENT_KEY, JSON.stringify(user));
    else localStorage.removeItem(CURRENT_KEY);
  }, [user]);

  // Si ya hay un token guardado de una sesion anterior, se refresca el
  // usuario contra el backend al montar la app.
  useEffect(() => {
    const token = localStorage.getItem("homefix_token");
    if (!token) return;
    authService
      .me()
      .then((backendUser) => {
        const extras = loadProfileExtras(String(backendUser.id_usuario));
        setUser(userFromBackend(backendUser, extras));
      })
      .catch(() => {
        localStorage.removeItem("homefix_token");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Paso 1: envía los datos al backend. El backend genera el código,
   * lo guarda hasheado en PostgreSQL y lo envía solo por correo.
   * El frontend NO genera ni guarda el token de seguridad.
   */
  const register = async (data: Omit<User, "id">): Promise<RegisterResult> => {
    // Guardamos solo los datos del formulario (sin token) para poder
    // completar el perfil local tras la verificación.
    const pending: PendingRegistration = { data };
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));

    try {
      const payload = toUsuarioCreatePayload(data);
      const result = await authService.requestVerification(payload);
      if (!result.ok) {
        localStorage.removeItem(PENDING_KEY);
        return {
          ok: false,
          message: result.message || "No se pudo enviar el código al correo. Intenta nuevamente.",
        };
      }
      return {
        ok: true,
        message:
          result.message ||
          "Te enviamos el código de verificación a tu correo electrónico. Revisa también spam.",
      };
    } catch (error) {
      localStorage.removeItem(PENDING_KEY);
      return {
        ok: false,
        message: apiErrorMessage(error, "No se pudo enviar el código al correo. Intenta nuevamente."),
      };
    }
  };

  /**
   * Paso 2: el backend valida el código contra PostgreSQL, crea la cuenta
   * e inicia sesión. El frontend solo reenvía email + código.
   */
  const verifyAccount = async (correo: string, token: string): Promise<VerifyResult> => {
    let pending: PendingRegistration | null = null;
    try {
      pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
    } catch {
      pending = null;
    }

    try {
      const result = await authService.verifyAndRegister((correo || "").trim(), token.trim());
      if (!result.ok || !result.access_token || !result.usuario) {
        return {
          ok: false,
          message: result.message || "No se pudo validar la cuenta.",
        };
      }

      localStorage.setItem("homefix_token", result.access_token);

      const extras: ProfileExtras = pending
        ? {
            ciudad: pending.data.ciudad,
            localidad: pending.data.localidad,
            barrio: pending.data.barrio,
            direccion: pending.data.direccion,
            especialidad: pending.data.especialidad,
            experiencia: pending.data.experiencia,
            servicio: pending.data.servicio,
            descripcion: pending.data.descripcion,
            skills: pending.data.skills,
            hojaVida: pending.data.hojaVida,
            estudios: pending.data.estudios,
            empresa: pending.data.empresa,
          }
        : loadProfileExtras(String(result.usuario.id_usuario));

      if (pending) {
        saveProfileExtras(String(result.usuario.id_usuario), extras);
      }

      setUser(userFromBackend(result.usuario, extras));
      localStorage.removeItem(PENDING_KEY);

      return { ok: true, message: result.message || "Cuenta validada correctamente." };
    } catch (error) {
      return {
        ok: false,
        message: apiErrorMessage(error, "No se pudo validar la cuenta. Intenta de nuevo."),
      };
    }
  };

  const login = async (correo: string, password: string) => {
    try {
      const { access_token } = await authService.login(correo, password);
      localStorage.setItem("homefix_token", access_token);

      const backendUser = await authService.me();
      const extras = loadProfileExtras(String(backendUser.id_usuario));
      setUser(userFromBackend(backendUser, extras));

      return { ok: true, message: "Inicio de sesión correcto." };
    } catch (error) {
      localStorage.removeItem("homefix_token");
      return { ok: false, message: apiErrorMessage(error, "Correo o contraseña incorrectos.") };
    }
  };

  const logout = () => {
    localStorage.removeItem("homefix_token");
    setUser(null);
  };

  /**
   * Los campos que el backend conoce (nombre, apellido, telefono) se
   * actualizan de verdad con PATCH /usuarios/{id}. El resto se guarda
   * en la cache local de perfil.
   */
  const updateUser = async (data: Partial<User>) => {
    if (!user) return;
    const safeData = { ...data, documento: user.documento };

    try {
      const backendUser = await authService.updateUsuario(user.id, {
        nombre: safeData.nombre,
        apellido: safeData.apellido,
        telefono: safeData.telefono,
      });
      const extras: ProfileExtras = {
        ciudad: safeData.ciudad,
        localidad: safeData.localidad,
        barrio: safeData.barrio,
        direccion: safeData.direccion,
        especialidad: safeData.especialidad,
        experiencia: safeData.experiencia,
        servicio: safeData.servicio,
        descripcion: safeData.descripcion,
        skills: safeData.skills,
        hojaVida: safeData.hojaVida,
        estudios: safeData.estudios,
        empresa: safeData.empresa,
      };
      saveProfileExtras(user.id, extras);
      setUser(userFromBackend(backendUser, { ...loadProfileExtras(user.id), ...extras }));
    } catch {
      const extras: ProfileExtras = {
        ciudad: safeData.ciudad,
        localidad: safeData.localidad,
        barrio: safeData.barrio,
        direccion: safeData.direccion,
        especialidad: safeData.especialidad,
        experiencia: safeData.experiencia,
        servicio: safeData.servicio,
        descripcion: safeData.descripcion,
        skills: safeData.skills,
        hojaVida: safeData.hojaVida,
        estudios: safeData.estudios,
        empresa: safeData.empresa,
      };
      saveProfileExtras(user.id, extras);
      setUser({ ...user, ...safeData } as User);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, register, verifyAccount, login, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
};
