import { describe, expect, it } from "vitest";
import { estadoSprint, hoyLocal, opcionesSprintAsignables, rangoSprint, sumarDias } from "@/lib/sprints";
import { calendarioVigente, nombreDeCalendario } from "@/mocks/calendarioSprints";

const sprint = (id: string, inicio: string, fin: string) => ({ id, nombre: `Sprint ${id}`, inicio, fin });

describe("Sprints para asignar [D225]", () => {
  const hoy = "2026-11-29";
  const terminado = sprint("2026.33", "2026-11-12", "2026-11-12");
  const enCurso = sprint("2026.24", "2026-11-23", "2026-12-06");
  const proximo = sprint("2026.25", "2026-12-07", "2026-12-20");
  const ultimo = sprint("2026.26", "2026-12-21", "2027-01-03");

  it("acepta las fechas con hora que envía Organización (…T00:00:00.000Z), como en producción", () => {
    const conHora = (id: string, inicio: string, fin: string) => sprint(id, `${inicio}T00:00:00.000Z`, `${fin}T00:00:00.000Z`);
    expect(rangoSprint(conHora("a", "2026-11-23", "2026-12-06"))).toBe("23 nov – 6 dic");
    expect(rangoSprint(conHora("b", "2026-12-07", "2026-12-20"))).toBe("7 – 20 dic");
    expect(rangoSprint(conHora("c", "2026-12-21", "2027-01-03"))).toBe("21 dic – 3 ene");
    expect(rangoSprint(conHora("d", "2026-11-12", "2026-11-12"))).toBe("12 nov");
    // El día de inicio y el de fin cuentan como «en curso» aunque la fecha traiga hora.
    expect(estadoSprint(conHora("e", "2026-11-29", "2026-12-12"), hoy)).toBe("EN_CURSO");
    expect(estadoSprint(conHora("f", "2026-11-16", "2026-11-29"), hoy)).toBe("EN_CURSO");
    expect(estadoSprint(conHora("g", "2026-11-30", "2026-12-13"), hoy)).toBe("PROXIMO");
    expect(estadoSprint(conHora("h", "2026-11-02", "2026-11-28"), hoy)).toBe("TERMINADO");
    expect(opcionesSprintAsignables([conHora("2025.35", "2025-09-08", "2025-09-21"), conHora("2026.24", "2026-11-23", "2026-12-06")], "2025.35", hoy)).toEqual([
      { valor: "2026.24", etiqueta: "Sprint 2026.24 · 23 nov – 6 dic", grupo: "En curso" },
      { valor: "2025.35", etiqueta: "Sprint 2025.35 · 8 – 21 sept (terminado)", grupo: "Ya terminado" },
    ]);
    expect(JSON.stringify(opcionesSprintAsignables([conHora("x", "2026-11-23", "2026-12-06")], "", hoy))).not.toContain("NaN");
  });

  it("el estado se lee de las fechas, con el inicio y el fin incluidos", () => {
    expect(estadoSprint(enCurso, "2026-11-23")).toBe("EN_CURSO");
    expect(estadoSprint(enCurso, "2026-12-06")).toBe("EN_CURSO");
    expect(estadoSprint(enCurso, "2026-12-07")).toBe("TERMINADO");
    expect(estadoSprint(proximo, hoy)).toBe("PROXIMO");
  });

  it("el rango se escribe corto, con el mes solo al final cuando no cambia", () => {
    expect(rangoSprint(enCurso)).toBe("23 nov – 6 dic");
    expect(rangoSprint(proximo)).toBe("7 – 20 dic");
    expect(rangoSprint(ultimo)).toBe("21 dic – 3 ene");
    expect(rangoSprint(sprint("x", "2026-09-07", "2026-09-20"))).toBe("7 – 20 sept");
  });

  it("solo ofrece el en curso y los próximos, en ese orden y agrupados", () => {
    expect(opcionesSprintAsignables([ultimo, terminado, proximo, enCurso], "", hoy)).toEqual([
      { valor: "2026.24", etiqueta: "Sprint 2026.24 · 23 nov – 6 dic", grupo: "En curso" },
      { valor: "2026.25", etiqueta: "Sprint 2026.25 · 7 – 20 dic", grupo: "Próximos" },
      { valor: "2026.26", etiqueta: "Sprint 2026.26 · 21 dic – 3 ene", grupo: "Próximos" },
    ]);
  });

  it("conserva el sprint ya elegido aunque haya terminado, al final y marcado", () => {
    const opciones = opcionesSprintAsignables([terminado, enCurso], terminado.id, hoy);
    expect(opciones.at(-1)).toEqual({ valor: "2026.33", etiqueta: "Sprint 2026.33 · 12 nov (terminado)", grupo: "Ya terminado" });
    expect(opcionesSprintAsignables(undefined, "", hoy)).toEqual([]);
  });

  it("hoy y la suma de días trabajan con fechas AAAA-MM-DD", () => {
    expect(hoyLocal(new Date(2026, 10, 29, 23, 30))).toBe("2026-11-29");
    expect(sumarDias("2026-12-28", 7)).toBe("2027-01-04");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("el calendario de los mocks es el del servicio: desde el sprint en curso hasta el último del año", () => {
    const calendario = calendarioVigente(hoy);
    expect(calendario.map((s) => [nombreDeCalendario(s, "Pagos"), s.inicio, s.fin])).toEqual([
      ["Sprint 2026.24 · Pagos", "2026-11-23", "2026-12-06"],
      ["Sprint 2026.25 · Pagos", "2026-12-07", "2026-12-20"],
      ["Sprint 2026.26 · Pagos", "2026-12-21", "2027-01-03"],
    ]);
    expect(calendarioVigente("2027-01-02")[0]).toEqual({ anio: 2027, numero: 1, inicio: "2027-01-04", fin: "2027-01-17" });
  });
});
