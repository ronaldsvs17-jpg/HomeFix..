import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import Layout from "../components/Layout";
import { JobCard } from "../components/JobCard";
import { Badge, EmptyState, Notice, SkeletonList, type NoticeState } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useJobs } from "../context/JobsContext";
import { STATUS_META, closingInfo, formatLong, todayStr } from "../utils/jobUi";
import { jobsService, type PostulacionRecibidaPayload } from "../services/jobsService";

const minutes = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};

type Filter = "todas" | "abiertas" | "cerradas";

/** EMPLEADOR: crear una oferta y ver las ofertas que él creó. */
export default function EmployerOffers() {
  const { user } = useAuth();
  const { jobs, createJob, loading } = useJobs();
  const [params, setParams] = useSearchParams();
  const [showForm, setShowForm] = useState(params.get("nueva") === "1");
  const [notice, setNotice] = useState<NoticeState>(null);
  const [filter, setFilter] = useState<Filter>("todas");
  const [received, setReceived] = useState<PostulacionRecibidaPayload[]>([]);
  const [receivedError, setReceivedError] = useState("");

  const loadReceived = async () => {
    try {
      setReceived(await jobsService.listPostulacionesRecibidas());
      setReceivedError("");
    } catch {
      setReceivedError("No se pudieron cargar las postulaciones. Intenta actualizar la página.");
    }
  };

  useEffect(() => { loadReceived(); }, []);
  const applicantsByJob = useMemo(() => {
    const grouped = new Map<string, PostulacionRecibidaPayload[]>();
    received.forEach(item => {
      const key = String(item.id_postulacion_turno);
      grouped.set(key, [...(grouped.get(key) || []), item]);
    });
    return grouped;
  }, [received]);

  // Permite abrir el formulario desde otros lugares con /ofertas?nueva=1
  useEffect(() => {
    if (params.get("nueva") === "1") {
      setShowForm(true);
      const next = new URLSearchParams(params);
      next.delete("nueva");
      setParams(next, { replace: true });
    }
  }, [params, setParams]);

  const mine = jobs
    .filter(j => j.idUsuario === user?.id)
    .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion));
  const open = mine.filter(j => j.estadoTurno === "publicada");
  const closed = mine.filter(j => j.estadoTurno !== "publicada");
  const visible = filter === "abiertas" ? open : filter === "cerradas" ? closed : mine;

  const fail = (text: string) => setNotice({ tone: "error", text });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const fechaTurno = String(f.get("fechaTurno"));
    const fechaCierre = String(f.get("fechaCierre"));
    const horaInicio = String(f.get("horaInicio"));
    const horaFin = String(f.get("horaFin"));
    const valor = Number(f.get("valorServicioHora"));
    const descripcion = String(f.get("especificacionLabor")).trim();
    const hoy = todayStr();

    if (!Number.isFinite(valor) || valor < 10000 || valor > 1000000) return fail("El valor por hora debe estar entre $10.000 y $1.000.000 COP.");
    if (descripcion.length < 20 || descripcion.length > 1000) return fail("La descripción debe tener entre 20 y 1.000 caracteres.");
    if (fechaTurno < hoy) return fail("La fecha del turno no puede ser anterior a hoy.");
    if (fechaCierre < hoy || fechaCierre > fechaTurno) return fail("La fecha límite debe ser hoy o una fecha anterior o igual al turno.");
    if (horaFin <= horaInicio) return fail("La hora de finalización debe ser posterior a la hora de inicio.");
    if (minutes(horaFin) - minutes(horaInicio) > 12 * 60) return fail("El turno no puede superar 12 horas.");

    const result = await createJob({
      fechaPostulacion: hoy,
      fechaCierre,
      fechaTurno,
      horaInicio,
      horaFin,
      tipoLabor: String(f.get("tipoLabor")),
      especificacionLabor: descripcion,
      valorServicioHora: valor,
      idUsuario: user!.id,
      idEmpresa: user!.id,
    });
    setNotice({ tone: result.ok ? "success" : "error", text: result.message });
    if (result.ok) {
      setShowForm(false);
      form.reset();
    }
  };

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1>Mis ofertas</h1>
          <p className="section-sub">Publica ofertas de trabajo y revisa las que ya creaste.</p>
        </div>
        {!showForm && (
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>
            <i className="ti ti-plus" /> Crear oferta
          </button>
        )}
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />
      {showForm && <OfferForm onSubmit={submit} onCancel={() => setShowForm(false)} />}

      {mine.length > 0 && (
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Filtrar por estado">
            <button type="button" className={filter === "todas" ? "active" : ""} onClick={() => setFilter("todas")}>
              Todas <small>{mine.length}</small>
            </button>
            <button type="button" className={filter === "abiertas" ? "active" : ""} onClick={() => setFilter("abiertas")}>
              Abiertas <small>{open.length}</small>
            </button>
            <button type="button" className={filter === "cerradas" ? "active" : ""} onClick={() => setFilter("cerradas")}>
              Cerradas <small>{closed.length}</small>
            </button>
          </div>
        </div>
      )}

      {loading && mine.length === 0 ? (
        <SkeletonList rows={3} />
      ) : mine.length === 0 ? (
        !showForm && (
          <div className="content-card">
            <EmptyState
              icon="ti-clipboard-plus"
              title="Aún no has publicado ofertas"
              text="Describe el trabajo, el horario y el pago por hora. Los trabajadores podrán postularse."
              action={
                <button className="btn btn-primary btn-sm" onClick={() => setShowForm(true)}>
                  <i className="ti ti-plus" /> Crear mi primera oferta
                </button>
              }
            />
          </div>
        )
      ) : visible.length === 0 ? (
        <div className="content-card">
          <EmptyState
            icon="ti-filter-off"
            title="No hay ofertas en este filtro"
            text="Cambia de filtro para ver el resto de tus ofertas."
            action={<button className="btn btn-outline btn-sm" onClick={() => setFilter("todas")}>Ver todas</button>}
          />
        </div>
      ) : (
        <div className="job-grid">
          {visible.map(job => {
            const status = STATUS_META[job.estadoTurno];
            const closing = closingInfo(job.fechaCierre);
            return (
              <div className="employer-job-block" key={job.id}>
                <JobCard
                  job={job}
                  subtitle={`Publicada el ${formatLong(job.fechaCreacion.slice(0, 10))}`}
                  badge={<Badge tone={status.tone}>{status.label}</Badge>}
                  actions={
                    <span className={`deadline deadline-${closing.tone}`}>
                      <i className="ti ti-hourglass" /> {closing.text}
                    </span>
                  }
                />
                <section className="applicants-panel">
                  <div className="applicants-heading">
                    <div><i className="ti ti-users" /> <strong>Personas postuladas</strong></div>
                    <span className="applicant-count">{(applicantsByJob.get(job.id) || []).length}</span>
                  </div>
                  {receivedError ? <p className="applicants-empty">{receivedError}</p> : (applicantsByJob.get(job.id) || []).length === 0 ? (
                    <p className="applicants-empty">Todavía no hay postulaciones para esta oferta.</p>
                  ) : (
                    <div className="applicant-list">
                      {(applicantsByJob.get(job.id) || []).map(person => (
                        <ApplicantRow key={person.id_postulado} person={person} onNotice={setNotice} />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            );
          })}
        </div>
      )}
    </Layout>
  );
}

function OfferForm({ onSubmit, onCancel }: { onSubmit: (e: FormEvent<HTMLFormElement>) => void; onCancel: () => void }) {
  const [fechaTurno, setFechaTurno] = useState("");
  const [chars, setChars] = useState(0);
  const hoy = todayStr();

  return (
    <form className="content-card job-form" onSubmit={onSubmit}>
      <div className="section-header">
        <h2>Nueva oferta de trabajo</h2>
        <button type="button" className="icon-btn" onClick={onCancel} aria-label="Cerrar formulario">
          <i className="ti ti-x" />
        </button>
      </div>

      <h3 className="form-section">¿Qué necesitas?</h3>
      <div className="field-row">
        <div className="field">
          <label htmlFor="tipoLabor">Tipo de labor</label>
          <select id="tipoLabor" name="tipoLabor" required defaultValue="">
            <option value="" disabled>Selecciona un oficio</option>
            <option>Plomería</option>
            <option>Electricidad</option>
            <option>Instalación de cámaras</option>
            <option>Limpieza</option>
            <option>Pintura</option>
            <option>Maestro de obra</option>
            <option>Otro</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="valorServicioHora">Pago por hora (COP)</label>
          <input id="valorServicioHora" name="valorServicioHora" type="number" min="10000" max="1000000" step="1000" placeholder="Ej. 25000" required />
        </div>
      </div>
      <div className="field">
        <label htmlFor="especificacionLabor">Describe el trabajo</label>
        <textarea
          id="especificacionLabor"
          name="especificacionLabor"
          minLength={20}
          maxLength={1000}
          onChange={e => setChars(e.target.value.length)}
          placeholder="Ej. Cambiar la llave del lavamanos y revisar una fuga en el baño principal."
          required
        />
        <small className="field-help">{chars}/1000 · mínimo 20 caracteres</small>
      </div>

      <h3 className="form-section">¿Cuándo?</h3>
      <div className="field-row">
        <div className="field">
          <label htmlFor="fechaTurno">Fecha del turno</label>
          <input id="fechaTurno" name="fechaTurno" type="date" min={hoy} value={fechaTurno} onChange={e => setFechaTurno(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="fechaCierre">Postulaciones hasta</label>
          <input id="fechaCierre" name="fechaCierre" type="date" min={hoy} max={fechaTurno || undefined} required />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="horaInicio">Hora de inicio</label>
          <input id="horaInicio" name="horaInicio" type="time" required />
        </div>
        <div className="field">
          <label htmlFor="horaFin">Hora de finalización</label>
          <input id="horaFin" name="horaFin" type="time" required />
        </div>
      </div>

      <div className="form-actions">
        <button type="button" className="btn btn-outline" onClick={onCancel}>Cancelar</button>
        <button className="btn btn-primary"><i className="ti ti-send" /> Publicar oferta</button>
      </div>
    </form>
  );
}

const NOTES_KEY = "homefix_postulacion_notes_";
const CONTRACT_KEY = "homefix_contract_status_";

type ContractStatus = "contratado" | "en_proceso" | "finalizado" | "cancelado" | "";

function ApplicantRow({
  person,
  onNotice,
}: {
  person: PostulacionRecibidaPayload;
  onNotice: (n: NoticeState) => void;
}) {
  const id = String(person.id_postulado);
  const [note, setNote] = useState(() => localStorage.getItem(NOTES_KEY + id) || "");
  const [showNote, setShowNote] = useState(false);
  const [status, setStatus] = useState<ContractStatus>(
    () => (localStorage.getItem(CONTRACT_KEY + id) as ContractStatus) || ""
  );

  const saveNote = () => {
    localStorage.setItem(NOTES_KEY + id, note.trim());
    onNotice({ tone: "success", text: "Nota guardada." });
    setShowNote(false);
  };

  const updateStatus = (s: ContractStatus) => {
    setStatus(s);
    if (s) localStorage.setItem(CONTRACT_KEY + id, s);
    else localStorage.removeItem(CONTRACT_KEY + id);
    onNotice({ tone: "info", text: s ? `Estado: ${s.replace("_", " ")}` : "Estado limpiado" });
  };

  const statusLabel: Record<string, string> = {
    contratado: "Contratado",
    en_proceso: "En proceso",
    finalizado: "Finalizado",
    cancelado: "Cancelado",
  };

  return (
    <div className="applicant-row" style={{ flexWrap: "wrap" }}>
      <div className="applicant-avatar">
        {person.nombre_trabajador
          .split(" ")
          .map(x => x[0])
          .slice(0, 2)
          .join("")
          .toUpperCase()}
      </div>
      <div className="applicant-info">
        <strong>{person.nombre_trabajador}</strong>
        <span>Se postuló el {formatLong(person.fecha_postulacion)}</span>
        {status && (
          <span className="rating-avg" style={{ fontSize: 12 }}>
            {statusLabel[status] || status}
          </span>
        )}
      </div>
      <Badge
        tone={
          person.estado_postulacion === "PENDIENTE"
            ? "soon"
            : person.estado_postulacion === "ACEPTADA"
              ? "ok"
              : "muted"
        }
      >
        {person.estado_postulacion === "PENDIENTE"
          ? "Pendiente"
          : person.estado_postulacion === "ACEPTADA"
            ? "Aceptada"
            : "Rechazada"}
      </Badge>
      <div style={{ width: "100%", display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
        <select
          value={status}
          onChange={e => updateStatus(e.target.value as ContractStatus)}
          style={{ fontSize: 12, padding: "4px 8px", borderRadius: 8 }}
          aria-label="Estado de contratación"
        >
          <option value="">Estado contratación…</option>
          <option value="contratado">Contratado</option>
          <option value="en_proceso">En proceso</option>
          <option value="finalizado">Finalizado</option>
          <option value="cancelado">Cancelado</option>
        </select>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowNote(v => !v)}>
          {showNote ? "Cerrar nota" : note ? "Ver nota" : "Nota"}
        </button>
      </div>
      {showNote && (
        <div className="notes-box" style={{ width: "100%" }}>
          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Nota interna sobre este postulado o la contratación…"
          />
          <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={saveNote}>
            Guardar nota
          </button>
        </div>
      )}
    </div>
  );
}
