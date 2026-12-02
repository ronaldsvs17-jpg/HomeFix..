/** Llamadas al backend para ofertas de trabajo (turnos) y postulaciones. */
import { api } from "./api";

export interface TurnoPayload {
  id_postulacion_turno: number;
  estado_postulacion: "PENDIENTE" | "ACEPTADA" | "RECHAZADA";
  fecha_inicio_postulacion: string;
  fecha_cierre_postulacion: string;
  fecha_contratacion: string;
  hora_inicio: string;
  hora_fin: string;
  tipo_labor: string;
  especificacion_labor: string | null;
  valor_servicio_hora: string;
  id_usuario: number;
  id_empresa: number;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface PostulacionRecibidaPayload {
  id_postulado: number;
  estado_postulacion: "PENDIENTE" | "ACEPTADA" | "RECHAZADA";
  fecha_postulacion: string;
  id_postulacion_turno: number;
  nombre_trabajador: string;
  tipo_labor: string;
  fecha_contratacion: string;
  hora_inicio: string;
  hora_fin: string;
  valor_servicio_hora: string;
  fecha_creacion: string;
}

export interface TurnoCreatePayload {
  fecha_inicio_postulacion: string;
  fecha_cierre_postulacion: string;
  fecha_contratacion: string;
  hora_inicio: string;
  hora_fin: string;
  tipo_labor: string;
  especificacion_labor: string;
  valor_servicio_hora: number;
  id_empresa: number;
}

export interface PostuladoPayload {
  id_postulado: number;
  estado_postulacion: "PENDIENTE" | "ACEPTADA" | "RECHAZADA";
  fecha_postulacion: string;
  id_postulacion_turno: number;
  id_usuario: number;
  fecha_creacion: string;
}

export const jobsService = {
  async listTurnos(): Promise<TurnoPayload[]> {
    const { data } = await api.get<TurnoPayload[]>("/postulaciones/turnos", { params: { limit: 200 } });
    return data;
  },

  async listPostulacionesRecibidas(): Promise<PostulacionRecibidaPayload[]> {
    const { data } = await api.get<PostulacionRecibidaPayload[]>("/postulaciones/recibidas");
    return data;
  },

  async createTurno(payload: TurnoCreatePayload): Promise<TurnoPayload> {
    const { data } = await api.post<TurnoPayload>("/postulaciones/turnos", payload);
    return data;
  },

  async postularse(idPostulacionTurno: number): Promise<PostuladoPayload> {
    const { data } = await api.post<PostuladoPayload>("/postulaciones/postularse", {
      id_postulacion_turno: idPostulacionTurno,
    });
    return data;
  },

  async listMisPostulaciones(): Promise<PostuladoPayload[]> {
    const { data } = await api.get<PostuladoPayload[]>("/postulaciones/mis-postulaciones");
    return data;
  },

  async getEmpresaDeUsuario(idUsuario: string): Promise<{ id_empresa: number }> {
    const { data } = await api.get<{ id_empresa: number }>(`/empresas/usuario/${idUsuario}`);
    return data;
  },
};
