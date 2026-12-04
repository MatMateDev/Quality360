import type { Logger } from '@nestjs/common';

import { diaCalendario, estadoSprintPorFechas, respaldoVigente, sprintsPorGenerar } from '../dominio/reglas/sprint.js';
import type { CatalogoRepositorio } from '../dominio/repositorios/catalogo.repositorio.js';
import type { Sprint } from '../dominio/tipos.js';

type Registro = Pick<Logger, 'log' | 'warn'>;

/**
 * D225: todos los sprints, ordenados por inicio, con el calendario completo. Una célula sin sprints
 * vigentes recibe el resto del calendario del año (`sprintsPorGenerar`). Si el alta falla, responde
 * con lo que ya existe: el alta se reintenta en la siguiente lectura.
 */
export async function sprintsAlDia(catalogos: CatalogoRepositorio, ahora: Date, registro: Registro): Promise<Sprint[]> {
  const [celulas, sprints] = await Promise.all([catalogos.listarCelulas(), catalogos.listarSprints()]);
  const hoy = diaCalendario(ahora);
  const faltantes = sprintsPorGenerar(celulas, sprints, hoy);
  if (faltantes.length === 0) return sprints;
  try {
    const creados = await catalogos.crearSprints(faltantes.map((sprint) => ({ ...sprint, estado: estadoSprintPorFechas(sprint.inicio, sprint.fin, hoy) })));
    registro.log(`Calendario de sprints: ${creados} sprint(s) nuevos para ${new Set(faltantes.map((sprint) => sprint.celulaId)).size} célula(s).`);
  } catch (error) {
    registro.warn(`No se pudo completar el calendario de sprints: ${String(error)}`);
    return sprints;
  }
  return catalogos.listarSprints();
}

/**
 * D227: el sprint de respaldo de una importación, al día. Si ya terminó, se cambia por el sprint en
 * curso de su célula (o el próximo), con el calendario completo (D225). Uno vigente se usa tal cual,
 * sin leer el catálogo.
 */
export async function respaldoAlDia(catalogos: CatalogoRepositorio, respaldo: Sprint | null, ahora: Date, registro: Registro): Promise<Sprint | null> {
  if (respaldo === null) return null;
  const hoy = diaCalendario(ahora);
  if (estadoSprintPorFechas(respaldo.inicio, respaldo.fin, hoy) !== 'CERRADO') return respaldo;
  return respaldoVigente(respaldo, await sprintsAlDia(catalogos, ahora, registro), hoy);
}
