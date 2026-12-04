/** Reglas del sprint (modelo de datos: Sprint.estado). Sin dependencias de Nest ni Prisma. */
export type EstadoSprint = 'PLANIFICADO' | 'EN_CURSO' | 'CERRADO';

const dia = (fecha: Date): string => fecha.toISOString().slice(0, 10);

/** Estado según las fechas, comparando días en UTC: antes del inicio, entre ambas o después del fin. */
export function estadoSprintPorFechas(inicio: Date, fin: Date, hoy: Date): EstadoSprint {
  if (dia(fin) < dia(hoy)) return 'CERRADO';
  if (dia(inicio) > dia(hoy)) return 'PLANIFICADO';
  return 'EN_CURSO';
}

// ------------------------------------------------------------- calendario (D225)

/** Cadencia del calendario que Quality360 genera para cada célula: sprints de dos semanas, de lunes a domingo. */
export const DIAS_POR_SPRINT = 14;
export const SPRINTS_POR_ANIO = 26;
export const ZONA_HORARIA = 'America/Santiago';
const DIA_MS = 86_400_000;
const LARGO_NOMBRE = 100;

export interface SprintDeCalendario {
  readonly anio: number;
  readonly numero: number;
  readonly inicio: Date;
  readonly fin: Date;
}

export interface SprintPorCrear {
  readonly nombre: string;
  readonly inicio: Date;
  readonly fin: Date;
  readonly celulaId: string;
}

/** Día de calendario de `instante` en Chile, a medianoche UTC: así se guardan y comparan las columnas `date`. */
export function diaCalendario(instante: Date, zona: string = ZONA_HORARIA): Date {
  const texto = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instante);
  return new Date(`${texto}T00:00:00Z`);
}

/** Los 26 sprints de `anio`: dos semanas cada uno, de lunes a domingo, desde el primer lunes del año. */
export function calendarioSprints(anio: number): SprintDeCalendario[] {
  const primero = new Date(Date.UTC(anio, 0, 1));
  const lunes = primero.getTime() + ((8 - primero.getUTCDay()) % 7) * DIA_MS;
  return Array.from({ length: SPRINTS_POR_ANIO }, (_, indice) => {
    const inicio = new Date(lunes + indice * DIAS_POR_SPRINT * DIA_MS);
    return { anio, numero: indice + 1, inicio, fin: new Date(inicio.getTime() + (DIAS_POR_SPRINT - 1) * DIA_MS) };
  });
}

/** «Sprint 2026.24 · Pagos». El nombre es único en toda la plataforma (modelo de datos), por eso lleva la célula. */
export function nombreSprintDeCalendario(sprint: Pick<SprintDeCalendario, 'anio' | 'numero'>, celula: string): string {
  const prefijo = `Sprint ${sprint.anio}.${String(sprint.numero).padStart(2, '0')} · `;
  return `${prefijo}${celula.trim().slice(0, LARGO_NOMBRE - prefijo.length)}`;
}

/** Sprints del calendario de `anio` que no han terminado `hoy`. */
function vigentesDelAnio(anio: number, hoy: Date): SprintDeCalendario[] {
  return calendarioSprints(anio).filter((sprint) => dia(sprint.fin) >= dia(hoy));
}

/**
 * D225: sprints que faltan para que cada célula tenga dónde asignar HDU. A una célula sin sprints
 * vigentes (en curso o por venir) se le crea el resto del calendario del año en curso: desde el
 * sprint en curso hasta el último, sin los que ya terminaron. Si el año ya no tiene sprints por
 * terminar (la semana entre el último y el primer lunes del año siguiente), se usa el calendario
 * del año siguiente. Una célula con sprints vigentes, propios o del calendario, no recibe nada.
 * `hoy` es un día de calendario (ver `diaCalendario`).
 */
export function sprintsPorGenerar(
  celulas: readonly { readonly id: string; readonly nombre: string }[],
  sprints: readonly { readonly nombre: string; readonly fin: Date; readonly celulaId: string }[],
  hoy: Date,
): SprintPorCrear[] {
  const conVigentes = new Set(sprints.filter((sprint) => dia(sprint.fin) >= dia(hoy)).map((sprint) => sprint.celulaId));
  const nombres = new Set(sprints.map((sprint) => sprint.nombre.toLowerCase()));
  const anio = hoy.getUTCFullYear();
  const actual = vigentesDelAnio(anio, hoy);
  const calendario = actual.length > 0 ? actual : vigentesDelAnio(anio + 1, hoy);

  return celulas
    .filter((celula) => !conVigentes.has(celula.id))
    .flatMap((celula) =>
      calendario.map((sprint) => ({ nombre: nombreSprintDeCalendario(sprint, celula.nombre), inicio: sprint.inicio, fin: sprint.fin, celulaId: celula.id })),
    )
    .filter((sprint) => !nombres.has(sprint.nombre.toLowerCase()));
}

// ------------------------------------------------------------- respaldo de la importación (D227)

/**
 * D227: el sprint de respaldo no envejece. Mientras no termina, se usa tal cual. Si ya terminó `hoy`,
 * se usa el sprint en curso de su célula (el que empezó más tarde, si hay más de uno) y, sin uno en
 * curso, el próximo en empezar. Si la célula no tiene ninguno vigente, queda el respaldo.
 * `hoy` es un día de calendario (ver `diaCalendario`).
 */
export function respaldoVigente<T extends { readonly inicio: Date; readonly fin: Date; readonly celulaId: string }>(
  respaldo: T,
  sprints: readonly T[],
  hoy: Date,
): T {
  if (dia(respaldo.fin) >= dia(hoy)) return respaldo;
  const vigentes = sprints.filter((sprint) => sprint.celulaId === respaldo.celulaId && dia(sprint.fin) >= dia(hoy));
  const enCurso = vigentes.filter((sprint) => dia(sprint.inicio) <= dia(hoy));
  if (enCurso.length > 0) return enCurso.reduce((elegido, sprint) => (dia(sprint.inicio) > dia(elegido.inicio) ? sprint : elegido));
  if (vigentes.length > 0) return vigentes.reduce((elegido, sprint) => (dia(sprint.inicio) < dia(elegido.inicio) ? sprint : elegido));
  return respaldo;
}
