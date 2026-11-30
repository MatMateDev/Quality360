import type { Sprint } from "@/types/dominio";

/**
 * Lo que se necesita de un sprint para ofrecerlo. El contrato da las fechas como `AAAA-MM-DD`, pero
 * Organización las envía con hora (`AAAA-MM-DDT00:00:00.000Z`): siempre se usa solo el día (`soloDia`).
 */
type SprintConFechas = Pick<Sprint, "id" | "nombre" | "inicio" | "fin">;

export type EstadoSprintVista = "EN_CURSO" | "PROXIMO" | "TERMINADO";

export interface OpcionSprint {
  valor: string;
  etiqueta: string;
  /** Grupo del selector (`<optgroup>`): «En curso», «Próximos» o «Ya terminado». */
  grupo: string;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const ORDEN: readonly EstadoSprintVista[] = ["EN_CURSO", "PROXIMO", "TERMINADO"];
const GRUPOS: Readonly<Record<EstadoSprintVista, string>> = { EN_CURSO: "En curso", PROXIMO: "Próximos", TERMINADO: "Ya terminado" };

/** Hoy en el navegador como `AAAA-MM-DD`, para comparar con las fechas de los sprints. */
export function hoyLocal(ahora: Date = new Date()): string {
  const mes = String(ahora.getMonth() + 1).padStart(2, "0");
  const dia = String(ahora.getDate()).padStart(2, "0");
  return `${ahora.getFullYear()}-${mes}-${dia}`;
}

/** `AAAA-MM-DD` desplazado `dias` días (sin horas de por medio, así el cambio de horario no lo mueve). */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
}

/** `AAAA-MM-DD` de una fecha que puede traer hora. */
function soloDia(fecha: string): string {
  return fecha.slice(0, 10);
}

/** En curso desde el inicio hasta el fin (ambos incluidos); próximo antes; terminado después. */
export function estadoSprint(sprint: Pick<Sprint, "inicio" | "fin">, hoy: string = hoyLocal()): EstadoSprintVista {
  if (soloDia(sprint.fin) < hoy) return "TERMINADO";
  return soloDia(sprint.inicio) > hoy ? "PROXIMO" : "EN_CURSO";
}

function diaYMes(fecha: string): string {
  const [, mes, dia] = soloDia(fecha).split("-").map(Number);
  return `${dia} ${MESES[(mes ?? 1) - 1]}`;
}

/** «23 nov – 6 dic»; dentro de un mismo mes, «7 – 20 dic»; de un solo día, «12 nov». */
export function rangoSprint(sprint: Pick<Sprint, "inicio" | "fin">): string {
  const inicio = soloDia(sprint.inicio);
  const fin = soloDia(sprint.fin);
  if (inicio === fin) return diaYMes(inicio);
  if (inicio.slice(0, 7) === fin.slice(0, 7)) return `${Number(inicio.slice(8, 10))} – ${diaYMes(fin)}`;
  return `${diaYMes(inicio)} – ${diaYMes(fin)}`;
}

/**
 * D225: al asignar solo se ofrecen el sprint en curso y los próximos, con sus fechas. El que ya está
 * elegido se conserva aunque haya terminado (marcado así) para no perder el valor actual.
 */
export function opcionesSprintAsignables(items: readonly SprintConFechas[] | undefined, seleccionadoId = "", hoy: string = hoyLocal()): OpcionSprint[] {
  return (items ?? [])
    .map((sprint) => ({ sprint, estado: estadoSprint(sprint, hoy) }))
    .filter(({ sprint, estado }) => estado !== "TERMINADO" || sprint.id === seleccionadoId)
    .sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado) || a.sprint.inicio.localeCompare(b.sprint.inicio))
    .map(({ sprint, estado }) => ({
      valor: sprint.id,
      etiqueta: `${sprint.nombre} · ${rangoSprint(sprint)}${estado === "TERMINADO" ? " (terminado)" : ""}`,
      grupo: GRUPOS[estado],
    }));
}
