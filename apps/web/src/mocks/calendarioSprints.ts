import { hoyLocal, sumarDias } from "@/lib/sprints";

export interface SprintDeCalendarioMock {
  anio: number;
  numero: number;
  inicio: string;
  fin: string;
}

function calendarioDelAnio(anio: number): SprintDeCalendarioMock[] {
  const primerLunes = sumarDias(`${anio}-01-01`, (8 - new Date(Date.UTC(anio, 0, 1)).getUTCDay()) % 7);
  return Array.from({ length: 26 }, (_, indice) => ({
    anio,
    numero: indice + 1,
    inicio: sumarDias(primerLunes, indice * 14),
    fin: sumarDias(primerLunes, indice * 14 + 13),
  }));
}

/**
 * D225, como el catálogo de Organización: el resto del calendario del año desde el sprint en curso
 * (sprints de dos semanas, de lunes a domingo, desde el primer lunes del año). Si el año ya no
 * tiene sprints por terminar, el del año siguiente.
 */
export function calendarioVigente(hoy: string = hoyLocal()): SprintDeCalendarioMock[] {
  const anio = Number(hoy.slice(0, 4));
  const actual = calendarioDelAnio(anio).filter((sprint) => sprint.fin >= hoy);
  return actual.length > 0 ? actual : calendarioDelAnio(anio + 1).filter((sprint) => sprint.fin >= hoy);
}

/** «Sprint 2026.24 · Pagos», el mismo nombre que crea el servicio. */
export function nombreDeCalendario(sprint: Pick<SprintDeCalendarioMock, "anio" | "numero">, celula: string): string {
  return `Sprint ${sprint.anio}.${String(sprint.numero).padStart(2, "0")} · ${celula}`;
}
