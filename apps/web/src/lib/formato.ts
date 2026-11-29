export function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" });
}

export function formatearFechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString("es-CL");
}

/** Porcentaje entero de una parte sobre su total; 0 si no hay total. */
export function porcentajeDe(parte: number, total: number): number {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}
