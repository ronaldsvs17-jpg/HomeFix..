/** Llamadas al backend para autenticacion y edicion del propio perfil. */
import { api } from "./api";
import type { UsuarioCreatePayload, UsuarioResponsePayload } from "./mappers";

export interface TokenResponsePayload {
  access_token: string;
  token_type: string;
}

export interface RequestVerificationResponse {
  ok: boolean;
  message: string;
}

export interface VerifyAndRegisterResponse {
  ok: boolean;
  message: string;
  access_token?: string | null;
  usuario?: UsuarioResponsePayload | null;
}

export const authService = {
  /**
   * Solicita verificación: el backend genera el token, lo guarda hasheado
   * en PostgreSQL y lo envía solo por correo. No se devuelve el código.
   */
  async requestVerification(payload: UsuarioCreatePayload): Promise<RequestVerificationResponse> {
    const { data } = await api.post<RequestVerificationResponse>(
      "/auth/request-verification",
      payload
    );
    return data;
  },

  /**
   * Valida el token recibido por correo y crea la cuenta en el backend.
   * Devuelve el JWT si todo es correcto.
   */
  async verifyAndRegister(
    email: string,
    token: string
  ): Promise<VerifyAndRegisterResponse> {
    const body: { token: string; email?: string } = { token };
    if (email) body.email = email;
    const { data } = await api.post<VerifyAndRegisterResponse>(
      "/auth/verify-and-register",
      body
    );
    return data;
  },

  async resendVerification(email: string): Promise<RequestVerificationResponse> {
    const { data } = await api.post<RequestVerificationResponse>(
      "/auth/resend-verification",
      { email }
    );
    return data;
  },

  async register(payload: UsuarioCreatePayload): Promise<UsuarioResponsePayload> {
    const { data } = await api.post<UsuarioResponsePayload>("/auth/register", payload);
    return data;
  },

  async login(email: string, password: string): Promise<TokenResponsePayload> {
    const { data } = await api.post<TokenResponsePayload>("/auth/login", { email, password });
    return data;
  },

  async me(): Promise<UsuarioResponsePayload> {
    const { data } = await api.get<UsuarioResponsePayload>("/auth/me");
    return data;
  },

  async updateUsuario(
    idUsuario: string,
    patch: { nombre?: string; apellido?: string; telefono?: string }
  ): Promise<UsuarioResponsePayload> {
    const { data } = await api.patch<UsuarioResponsePayload>(`/usuarios/${idUsuario}`, patch);
    return data;
  },
};
