import { useMemo, useState } from "react";
import Layout from "../components/Layout";
import { JobCard } from "../components/JobCard";
import { Badge, EmptyState, Notice, SkeletonList, type NoticeState } from "../components/ui";
import { useJobs } from "../context/JobsContext";
import { closingInfo, isAvailable } from "../utils/jobUi";

/** TRABAJADOR: ofertas con filtros por categoría, tarifa, fecha y zona. */
export default function WorkerOffers() {
  const { jobs, appliedJobIds, discardedJobIds, applyToJob, discardJob, loading } = useJobs();
  const [notice, setNotice] = useState<NoticeState>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [labor, setLabor] = useState("Todas");
  const [minRate, setMinRate] = useState("");
  const [maxRate, setMaxRate] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [zone, setZone] = useState("");

  const available = useMemo(
    () =>
      jobs
        .filter(j => isAvailable(j, discardedJobIds))
        .sort((a, b) => a.fechaCierre.localeCompare(b.fechaCierre)),
    [jobs, discardedJobIds]
  );

  const labors = useMemo(() => {
    const counts = new Map<string, number>();
    available.forEach(j => counts.set(j.tipoLabor, (counts.get(j.tipoLabor) ?? 0) + 1));
    return [...counts.entries()];
  }, [available]);

  const q = query.trim().toLowerCase();
  const zoneQ = zone.trim().toLowerCase();
  const minR = minRate ? Number(minRate) : null;
  const maxR = maxRate ? Number(maxRate) : null;

  const visible = available.filter(j => {
    if (labor !== "Todas" && j.tipoLabor !== labor) return false;
    if (q && !`${j.tipoLabor} ${j.especificacionLabor}`.toLowerCase().includes(q)) return false;
    if (minR !== null && !Number.isNaN(minR) && j.valorServicioHora < minR) return false;
    if (maxR !== null && !Number.isNaN(maxR) && j.valorServicioHora > maxR) return false;
    if (dateFrom && j.fechaTurno < dateFrom) return false;
    if (dateTo && j.fechaTurno > dateTo) return false;
    if (zoneQ && !`${j.especificacionLabor}`.toLowerCase().includes(zoneQ)) return false;
    return true;
  });

  const apply = async (id: string) => {
    setPendingId(id);
    try {
      const r = await applyToJob(id);
      setNotice({ tone: r.ok ? "success" : "error", text: r.message });
    } finally {
      setPendingId(null);
    }
  };

  const discard = (id: string, tipo: string) => {
    discardJob(id);
    setNotice({ tone: "info", text: `Descartaste la oferta de ${tipo.toLowerCase()}. No volverás a verla.` });
  };

  const clearFilters = () => {
    setQuery("");
    setLabor("Todas");
    setMinRate("");
    setMaxRate("");
    setDateFrom("");
    setDateTo("");
    setZone("");
  };

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1>Ofertas disponibles</h1>
          <p className="section-sub">Filtra por oficio, tarifa, fecha o zona y postúlate.</p>
        </div>
        <Badge tone="ok" icon="ti-briefcase">{available.length} abiertas</Badge>
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      {available.length > 0 && (
        <>
          <div className="toolbar">
            <label className="search">
              <i className="ti ti-search" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Busca por oficio o descripción"
                aria-label="Buscar ofertas"
              />
            </label>
            <div className="chips" role="group" aria-label="Filtrar por oficio">
              <button type="button" className={`chip ${labor === "Todas" ? "active" : ""}`} onClick={() => setLabor("Todas")}>
                Todas <small>{available.length}</small>
              </button>
              {labors.map(([name, count]) => (
                <button
                  type="button"
                  key={name}
                  className={`chip ${labor === name ? "active" : ""}`}
                  onClick={() => setLabor(name)}
                >
                  {name} <small>{count}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="filters-bar">
            <div className="field">
              <label>Tarifa mín. ($/h)</label>
              <input type="number" min={0} value={minRate} onChange={e => setMinRate(e.target.value)} placeholder="0" />
            </div>
            <div className="field">
              <label>Tarifa máx. ($/h)</label>
              <input type="number" min={0} value={maxRate} onChange={e => setMaxRate(e.target.value)} placeholder="999999" />
            </div>
            <div className="field">
              <label>Turno desde</label>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
            </div>
            <div className="field">
              <label>Turno hasta</label>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
            </div>
            <div className="field">
              <label>Ubicación / zona</label>
              <input type="text" value={zone} onChange={e => setZone(e.target.value)} placeholder="Barrio o zona" />
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
              Limpiar filtros
            </button>
          </div>
        </>
      )}

      {loading && available.length === 0 ? (
        <SkeletonList rows={3} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="ti-search-off"
          title="Sin resultados"
          text={available.length === 0 ? "No hay ofertas abiertas por ahora." : "Prueba otros filtros o limpia la búsqueda."}
        />
      ) : (
        <div className="job-grid">
          {visible.map(job => {
            const applied = appliedJobIds.has(job.id);
            const close = closingInfo(job);
            return (
              <JobCard
                key={job.id}
                job={job}
                subtitle={close}
                badge={applied ? <Badge tone="ok">Postulado</Badge> : undefined}
                actions={
                  applied ? (
                    <span className="muted">Ya te postulaste</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={pendingId === job.id}
                        onClick={() => apply(job.id)}
                      >
                        {pendingId === job.id ? "Enviando…" : "Postularme"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => discard(job.id, job.tipoLabor)}
                      >
                        Descartar
                      </button>
                    </>
                  )
                }
              />
            );
          })}
        </div>
      )}
    </Layout>
  );
}
