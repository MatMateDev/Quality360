import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  calendarioSprints,
  diaCalendario,
  estadoSprintPorFechas,
  nombreSprintDeCalendario,
  respaldoVigente,
  sprintsPorGenerar,
} from '../../src/dominio/reglas/sprint.js';

const dia = (fecha: Date) => fecha.toISOString().slice(0, 10);

describe('dominio/reglas/sprint', () => {
  const inicio = new Date('2026-03-02');
  const fin = new Date('2026-03-15');

  it('PLANIFICADO antes del inicio', () => {
    assert.equal(estadoSprintPorFechas(inicio, fin, new Date('2026-03-01T23:00:00Z')), 'PLANIFICADO');
  });

  it('EN_CURSO desde el inicio hasta el fin, ambos incluidos', () => {
    assert.equal(estadoSprintPorFechas(inicio, fin, new Date('2026-03-02T00:00:00Z')), 'EN_CURSO');
    assert.equal(estadoSprintPorFechas(inicio, fin, new Date('2026-03-15T23:59:59Z')), 'EN_CURSO');
  });

  it('CERRADO después del fin', () => {
    assert.equal(estadoSprintPorFechas(inicio, fin, new Date('2026-03-16T00:00:00Z')), 'CERRADO');
  });
});

describe('dominio/reglas/sprint · calendario del año (D225)', () => {
  it('2026: 26 sprints de lunes a domingo desde el primer lunes (5 de enero), sin huecos', () => {
    const calendario = calendarioSprints(2026);
    assert.equal(calendario.length, 26);
    assert.equal(dia(calendario[0]!.inicio), '2026-01-05');
    assert.equal(dia(calendario[0]!.fin), '2026-01-18');
    assert.equal(dia(calendario[23]!.inicio), '2026-11-23');
    assert.equal(dia(calendario[23]!.fin), '2026-12-06');
    assert.equal(dia(calendario[25]!.fin), '2027-01-03');
    for (const [indice, sprint] of calendario.entries()) {
      assert.equal(sprint.numero, indice + 1);
      assert.equal(sprint.inicio.getUTCDay(), 1, 'empieza el lunes');
      assert.equal(sprint.fin.getUTCDay(), 0, 'termina el domingo');
      if (indice > 0) assert.equal(sprint.inicio.getTime() - calendario[indice - 1]!.fin.getTime(), 86_400_000, 'sigue al anterior');
    }
  });

  it('el primer lunes se calcula para cualquier año (2024 empieza en lunes; 2027, el 4 de enero)', () => {
    assert.equal(dia(calendarioSprints(2024)[0]!.inicio), '2024-01-01');
    assert.equal(dia(calendarioSprints(2027)[0]!.inicio), '2027-01-04');
  });

  it('el nombre lleva año, número con dos cifras y célula, sin pasar de 100 caracteres', () => {
    assert.equal(nombreSprintDeCalendario({ anio: 2026, numero: 4 }, ' Pagos '), 'Sprint 2026.04 · Pagos');
    assert.equal(nombreSprintDeCalendario({ anio: 2026, numero: 24 }, 'x'.repeat(120)).length, 100);
  });

  it('el día de calendario es el de Chile: el domingo 6 de diciembre a las 22:00 sigue siendo domingo', () => {
    assert.equal(dia(diaCalendario(new Date('2026-12-07T01:00:00Z'))), '2026-12-06');
    assert.equal(dia(diaCalendario(new Date('2026-12-07T04:00:00Z'))), '2026-12-07');
  });

  const pagos = { id: 'c-pagos', nombre: 'Pagos' };
  const clientes = { id: 'c-clientes', nombre: 'Clientes' };

  it('a una célula sin sprints vigentes le crea el resto del año, desde el sprint en curso', () => {
    const nuevos = sprintsPorGenerar([pagos], [{ nombre: 'Sprint 2026.33', fin: new Date('2026-11-12'), celulaId: pagos.id }], new Date('2026-11-29'));
    assert.deepEqual(
      nuevos.map((s) => [s.nombre, dia(s.inicio), dia(s.fin)]),
      [
        ['Sprint 2026.24 · Pagos', '2026-11-23', '2026-12-06'],
        ['Sprint 2026.25 · Pagos', '2026-12-07', '2026-12-20'],
        ['Sprint 2026.26 · Pagos', '2026-12-21', '2027-01-03'],
      ],
    );
    assert.ok(nuevos.every((s) => s.celulaId === pagos.id));
  });

  it('una célula con un sprint vigente (propio o del calendario) no recibe nada', () => {
    const sprints = [
      { nombre: 'Sprint propio', fin: new Date('2026-11-29'), celulaId: pagos.id },
      { nombre: 'Sprint 2025.35', fin: new Date('2025-09-21'), celulaId: clientes.id },
    ];
    const nuevos = sprintsPorGenerar([pagos, clientes], sprints, new Date('2026-11-29'));
    assert.deepEqual([...new Set(nuevos.map((s) => s.celulaId))], [clientes.id]);
  });

  it('el 1 de enero, antes del primer lunes, toma el calendario completo del año nuevo', () => {
    const nuevos = sprintsPorGenerar([pagos], [], new Date('2027-01-02'));
    assert.equal(nuevos.length, 26);
    assert.equal(nuevos[0]?.nombre, 'Sprint 2027.01 · Pagos');
  });

  it('en la semana sin sprint al cierre de un año usa el calendario del año siguiente', () => {
    // 2024 termina su sprint 26 el domingo 29 de diciembre; 2025 empieza el lunes 6 de enero.
    const nuevos = sprintsPorGenerar([pagos], [], new Date('2024-12-30'));
    assert.equal(nuevos[0]?.nombre, 'Sprint 2025.01 · Pagos');
    assert.equal(dia(nuevos[0]!.inicio), '2025-01-06');
  });

  it('no repite un nombre que ya existe, sin distinguir mayúsculas', () => {
    const nuevos = sprintsPorGenerar([pagos], [{ nombre: 'sprint 2026.25 · pagos', fin: new Date('2026-01-01'), celulaId: 'otra' }], new Date('2026-11-29'));
    assert.deepEqual(
      nuevos.map((s) => s.nombre),
      ['Sprint 2026.24 · Pagos', 'Sprint 2026.26 · Pagos'],
    );
  });
});

describe('dominio/reglas/sprint · respaldo que no envejece (D227)', () => {
  const sprint = (id: string, inicio: string, fin: string, celulaId = 'clientes') => ({ id, inicio: new Date(inicio), fin: new Date(fin), celulaId });
  const s24 = sprint('2026.24', '2026-11-23', '2026-12-06');
  const s25 = sprint('2026.25', '2026-12-07', '2026-12-20');
  const s26 = sprint('2026.26', '2026-12-21', '2027-01-03');
  const deOtraCelula = sprint('pagos.25', '2026-12-07', '2026-12-20', 'pagos');

  it('un respaldo que no ha terminado se usa tal cual, también su último día', () => {
    assert.equal(respaldoVigente(s24, [s24, s25, s26], new Date('2026-11-30')).id, '2026.24');
    assert.equal(respaldoVigente(s24, [s24, s25, s26], new Date('2026-12-06')).id, '2026.24');
    assert.equal(respaldoVigente(s25, [s24, s25, s26], new Date('2026-11-30')).id, '2026.25', 'uno próximo también sirve');
  });

  it('uno terminado se cambia por el sprint en curso de su misma célula', () => {
    assert.equal(respaldoVigente(s24, [deOtraCelula, s24, s25, s26], new Date('2026-12-07')).id, '2026.25');
    assert.equal(respaldoVigente(s24, [s24, s25, s26], new Date('2026-12-25')).id, '2026.26');
  });

  it('con dos en curso elige el que empezó más tarde; sin uno en curso, el próximo', () => {
    const largo = sprint('largo', '2026-11-01', '2026-12-31');
    assert.equal(respaldoVigente(s24, [largo, s25, s26], new Date('2026-12-08')).id, '2026.25');
    assert.equal(respaldoVigente(s24, [s24, s26], new Date('2026-12-10')).id, '2026.26');
  });

  it('si su célula no tiene ningún sprint vigente, queda el respaldo', () => {
    assert.equal(respaldoVigente(s24, [s24, deOtraCelula], new Date('2026-12-08')).id, '2026.24');
  });
});
