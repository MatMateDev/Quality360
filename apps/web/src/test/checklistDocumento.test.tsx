import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { env } from "@/lib/env";
import { ID } from "@/mocks/data";
import { server } from "@/mocks/server";
import type { ChecklistHdu, ClaveEntregable, Entregable, EstadoEntregable } from "@/types/dominio";
import { abrirComo } from "./renderApp";

const ANALISTA = "jonathan.choque@quality360.local";
const URL_DOCUMENTO = "https://docs.ejemplo.cl/plan-y-resultados";

const NOMBRES: Record<ClaveEntregable, string> = {
  PLAN_PRUEBAS: "Plan de pruebas",
  DASHBOARD: "Dashboard",
  CASOS_PRUEBA: "Casos de prueba",
  APROBACION_CASOS: "Aprobación de casos de prueba",
  EJECUCION: "Ejecución",
  EVIDENCIAS: "Evidencias",
  DEFECTOS: "Defectos gestionados",
  APROBACION_UAT: "Aprobación UAT",
  CERTIFICADO: "Certificado",
  CIERRE_PRUEBAS: "Cierre de pruebas",
};

type Marca = { clave: string; cuerpo: Record<string, unknown> };

/** Checklist del analista asignado servido por Certificaciones, con un POST «marcar» que registra el cuerpo. */
function simularChecklist(iniciales: Partial<Record<ClaveEntregable, EstadoEntregable>>, respuestaMarcar?: () => Response) {
  const estados = new Map(Object.entries(iniciales) as [ClaveEntregable, EstadoEntregable][]);
  const marcas: Marca[] = [];
  const entregable = (clave: ClaveEntregable, orden: number): Entregable => ({
    clave,
    orden,
    nombre: NOMBRES[clave],
    estado: estados.get(clave) ?? "PENDIENTE",
    evidencia: estados.has(clave) ? { tipo: "ENLACE", url: URL_DOCUMENTO } : null,
    completado: null,
    aprobado: null,
    observacion: null,
  });
  server.use(
    http.get(`${env.gatewayUrl}/v1/hdu/:id/entregables`, ({ params }) => {
      const checklist: ChecklistHdu = {
        hduId: String(params.id),
        resumen: { hduId: String(params.id), totalEntregables: 10, completados: 0, porcentajeCumplimiento: 0, completo: false },
        entregables: (Object.keys(NOMBRES) as ClaveEntregable[]).map((clave, indice) => entregable(clave, indice + 1)),
        permisos: { puedeMarcar: true, puedeAprobar: false, puedeGenerarCertificado: false },
        certificado: null,
        certificacion: { habilitada: false, motivo: null, faltantes: [] },
      };
      return HttpResponse.json(checklist);
    }),
    http.post(`${env.gatewayUrl}/v1/hdu/:id/entregables/:clave/marcar`, async ({ params, request }) => {
      const cuerpo = (await request.json()) as Record<string, unknown>;
      marcas.push({ clave: String(params.clave), cuerpo });
      if (respuestaMarcar) return respuestaMarcar();
      const claves = [params.clave, ...((cuerpo.clavesAdicionales as string[] | undefined) ?? [])] as ClaveEntregable[];
      for (const clave of claves) estados.set(clave, "POR_APROBAR");
      const principal = params.clave as ClaveEntregable;
      return HttpResponse.json(entregable(principal, (Object.keys(NOMBRES) as ClaveEntregable[]).indexOf(principal) + 1));
    }),
  );
  return marcas;
}

async function abrirMarcar(clave: ClaveEntregable) {
  const user = userEvent.setup();
  await abrirComo(ANALISTA, `/hdu/${ID.hdu1}`);
  await user.click(await screen.findByTestId(`boton-marcar-${clave}`));
  return user;
}

describe("Checklist · un documento con varios pasos (D226)", () => {
  it("ofrece los seis pasos de documento, deja fijo el propio y marca todos los elegidos con la misma evidencia", async () => {
    const marcas = simularChecklist({ DASHBOARD: "POR_APROBAR", EVIDENCIAS: "APROBADO" });
    const user = await abrirMarcar("PLAN_PRUEBAS");

    const pasos = await screen.findByTestId("pasos-documento");
    expect(within(pasos).getByText("Pasos que contiene el documento")).toBeInTheDocument();
    expect(within(pasos).getAllByRole("checkbox").map((casilla) => casilla.closest("label")?.textContent)).toEqual([
      "Plan de pruebas (este paso)",
      "Dashboard (ya marcado)",
      "Casos de prueba",
      "Ejecución",
      "Evidencias (aprobado)",
      "Defectos gestionados",
    ]);
    const propio = within(pasos).getByRole("checkbox", { name: "Plan de pruebas (este paso)" });
    expect(propio).toBeChecked();
    expect(propio).toBeDisabled();
    expect(within(pasos).getByRole("checkbox", { name: "Dashboard (ya marcado)" })).toBeDisabled();
    expect(within(pasos).getByRole("checkbox", { name: "Dashboard (ya marcado)" })).not.toBeChecked();
    expect(within(pasos).getByRole("checkbox", { name: "Evidencias (aprobado)" })).toBeDisabled();

    await user.click(within(pasos).getByRole("checkbox", { name: "Defectos gestionados" }));
    await user.click(within(pasos).getByRole("checkbox", { name: "Ejecución" }));
    await user.click(within(pasos).getByRole("checkbox", { name: "Casos de prueba" }));
    await user.click(within(pasos).getByRole("checkbox", { name: "Casos de prueba" }));
    await user.type(screen.getByLabelText("Enlace a la evidencia"), URL_DOCUMENTO);
    await user.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(await screen.findByTestId("exito-checklist")).toHaveTextContent(
      "El documento quedó cargado en 3 pasos: Plan de pruebas, Ejecución y Defectos gestionados. Todos quedan por aprobar.",
    );
    // Una sola llamada, con los pasos en el orden del checklist.
    expect(marcas).toEqual([
      { clave: "PLAN_PRUEBAS", cuerpo: { evidencia: { tipo: "ENLACE", url: URL_DOCUMENTO }, clavesAdicionales: ["EJECUCION", "DEFECTOS"] } },
    ]);
    await waitFor(() => expect(screen.getByTestId("estado-EJECUCION")).toHaveTextContent("Por aprobar"));
    expect(screen.getByTestId("estado-PLAN_PRUEBAS")).toHaveTextContent("Por aprobar");
    expect(screen.getByTestId("estado-DEFECTOS")).toHaveTextContent("Por aprobar");
    expect(screen.getByTestId("estado-CASOS_PRUEBA")).toHaveTextContent("Pendiente");
  });

  it("si solo trae su propio paso, el cuerpo queda como antes y no hay aviso de varios pasos", async () => {
    const marcas = simularChecklist({});
    const user = await abrirMarcar("EJECUCION");
    expect(await screen.findByTestId("pasos-documento")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Enlace a la evidencia"), URL_DOCUMENTO);
    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(marcas).toHaveLength(1));
    expect(marcas[0]).toEqual({ clave: "EJECUCION", cuerpo: { evidencia: { tipo: "ENLACE", url: URL_DOCUMENTO } } });
    await waitFor(() => expect(screen.getByTestId("estado-EJECUCION")).toHaveTextContent("Por aprobar"));
    expect(screen.queryByTestId("exito-checklist")).not.toBeInTheDocument();
  });

  it("las aprobaciones, el certificado y el cierre no ofrecen la lista de pasos", async () => {
    simularChecklist({});
    await abrirMarcar("APROBACION_UAT");
    expect(await screen.findByLabelText("Enlace a la evidencia")).toBeInTheDocument();
    expect(screen.queryByTestId("pasos-documento")).not.toBeInTheDocument();
  });

  it("si el servicio rechaza porque un paso ya se marcó, la ventana sigue abierta con el motivo", async () => {
    const mensaje = "«Ejecución» ya está marcado: quítalo de los pasos del documento.";
    simularChecklist({}, () =>
      HttpResponse.json(
        { codigo: "ENTREGABLE_YA_REGISTRADO", mensaje, traceId: "t", detalles: [{ campo: "EJECUCION", codigo: "NO_PERMITIDO", mensaje }] },
        { status: 409 },
      ),
    );
    const user = await abrirMarcar("DASHBOARD");
    await user.click(within(await screen.findByTestId("pasos-documento")).getByRole("checkbox", { name: "Ejecución" }));
    await user.type(screen.getByLabelText("Enlace a la evidencia"), URL_DOCUMENTO);
    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByTestId("error-dialogo-checklist")).toHaveTextContent(mensaje);
    expect(screen.getByTestId("pasos-documento")).toBeInTheDocument();
    expect(screen.queryByTestId("exito-checklist")).not.toBeInTheDocument();
  });
});
