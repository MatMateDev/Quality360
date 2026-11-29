import { useState, type CSSProperties } from "react";
import { porcentajeDe } from "@/lib/formato";

/** Una parte del total: rol, estado… El color es un token o variable CSS, para que el tema oscuro lo cambie. */
export interface ParteDistribucion {
  clave: string;
  etiqueta: string;
  valor: number;
  color: string;
}

interface PropsDistribucion {
  /** Prefijo de los `data-testid`: `<id>-<clave>` en cada cifra, `<id>-segmento-<clave>` en cada segmento y `<id>-centro` en el centro. */
  id: string;
  /** Nombre del gráfico para lectores de pantalla («Usuarios activos por rol»). */
  titulo: string;
  partes: readonly ParteDistribucion[];
  /** Texto bajo el total en el centro de la dona («usuarios activos»). */
  unidad: string;
}

// Anillo en un viewBox de 100: radio exterior 50 e interior 33,5, el mismo hueco (67 %) que deja
// `.qe-dashboard__dona-centro`, para que la dona se vea igual que la del Dashboard QE.
const RADIO = 41.75;
const GROSOR = 16.5;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;
// Separación entre segmentos (~2 px a 170 px de ancho), con el color de la superficie.
const SEPARACION = 1.2;
const COLOR_PISTA = "var(--q360-color-borde)";

/**
 * Manejadores que resaltan una parte (D225): el puntero, un toque (que llega como puntero y foco) o el
 * foco del teclado. Al salir o perder el foco vuelve el total.
 */
function resaltar<T>(clave: T, fijar: (clave: T | null) => void) {
  return {
    onMouseEnter: () => fijar(clave),
    onMouseLeave: () => fijar(null),
    onFocus: () => fijar(clave),
    onBlur: () => fijar(null),
  };
}

/** Segmentos de la dona en orden: cada uno empieza donde termina el anterior. */
function trazarSegmentos<T extends { valor: number }>(partes: readonly T[], total: number) {
  const separacion = partes.length > 1 ? SEPARACION : 0;
  return partes.map((parte, indice) => {
    const previo = partes.slice(0, indice).reduce((suma, otra) => suma + otra.valor, 0);
    const largo = (parte.valor / total) * CIRCUNFERENCIA;
    const visible = Math.max(largo - separacion, 0.5);
    return {
      parte,
      dasharray: `${visible} ${CIRCUNFERENCIA - visible}`,
      dashoffset: -((previo / total) * CIRCUNFERENCIA + separacion / 2),
    };
  });
}

/**
 * Dona con su lista de partes (nombre, cifra, porcentaje y barra), como la del Dashboard QE.
 * Pasar el puntero por un segmento o por su fila, tocarlo o llegar a él con Tab resalta ambos y
 * muestra la cifra en el centro; la lista es la vista de tabla, así que ninguna parte se identifica
 * solo por el color.
 */
export function DistribucionDona({ id, titulo, partes, unidad }: PropsDistribucion) {
  const [activa, setActiva] = useState<string | null>(null);
  const total = partes.reduce((suma, parte) => suma + parte.valor, 0);
  const parteActiva = partes.find((parte) => parte.clave === activa && parte.valor > 0);
  const segmentos = trazarSegmentos(
    partes.filter((parte) => parte.valor > 0),
    total,
  );

  const resumen = partes.map((parte) => `${parte.etiqueta} ${parte.valor} (${porcentajeDe(parte.valor, total)} %)`).join(", ");

  return (
    <div className="qe-dashboard__distribucion">
      <div className={`qe-dashboard__dona dash-dona${parteActiva ? " dash-dona--resaltada" : ""}`}>
        <svg className="dash-dona__svg" viewBox="0 0 100 100" role="group" aria-label={`${titulo}: ${resumen}`}>
          <g transform="rotate(-90 50 50)">
            {segmentos.map(({ parte, dasharray, dashoffset }) => (
              <circle
                key={parte.clave}
                className={`dash-dona__segmento${parte.clave === activa ? " dash-dona__segmento--activo" : ""}`}
                data-testid={`${id}-segmento-${parte.clave}`}
                cx="50"
                cy="50"
                r={RADIO}
                fill="none"
                stroke={parte.color}
                strokeWidth={GROSOR}
                strokeDasharray={dasharray}
                strokeDashoffset={dashoffset}
                tabIndex={0}
                aria-label={`${parte.etiqueta}: ${parte.valor} (${porcentajeDe(parte.valor, total)} %)`}
                {...resaltar(parte.clave, setActiva)}
              />
            ))}
          </g>
        </svg>
        <div className="qe-dashboard__dona-centro" aria-hidden="true" data-testid={`${id}-centro`}>
          <strong>{parteActiva ? parteActiva.valor : total}</strong>
          <span>{parteActiva ? `${parteActiva.etiqueta} · ${porcentajeDe(parteActiva.valor, total)}%` : unidad}</span>
        </div>
      </div>

      <ul className="qe-dashboard__estados dash-leyenda" aria-label={titulo}>
        {partes.map((parte) => {
          const porcentaje = porcentajeDe(parte.valor, total);
          return (
            <li
              key={parte.clave}
              className={`qe-dashboard__estado${parte.clave === activa ? " dash-leyenda__fila--activa" : ""}`}
              style={{ "--qe-barra-color": parte.color } as CSSProperties}
              onMouseEnter={() => setActiva(parte.clave)}
              onMouseLeave={() => setActiva(null)}
            >
              <div className="qe-dashboard__estado-cabecera">
                <span>
                  <span className="dash-leyenda__muestra" style={{ background: parte.color }} aria-hidden="true" />
                  {parte.etiqueta}
                </span>
                <strong data-testid={`${id}-${parte.clave}`}>
                  {parte.valor} ({porcentaje}%)
                </strong>
              </div>
              <progress value={parte.valor} max={total} aria-label={`${titulo}: ${parte.etiqueta}`} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Lo logrado o lo que falta de un anillo. */
export interface ParteAnillo {
  /** Nombre corto para el centro y los lectores de pantalla («Con QE vigente»). */
  etiqueta: string;
  valor: number;
  /** Frase de la fila de detalle, después de la cifra («analistas con QE vigente»). */
  detalle: string;
}

type ClaveAnillo = "logrado" | "resto";

interface PropsAnillo {
  /** `data-testid` del anillo; la cifra del centro queda en `<testId>-valor` y cada segmento en `<testId>-<logrado|resto>`. */
  testId: string;
  /** Porcentaje de lo logrado, ya redondeado; lo que falta es el complemento a 100. */
  porcentaje: number;
  /** Texto bajo el porcentaje («Cobertura»). */
  etiqueta: string;
  /** Nombre completo para lectores de pantalla («Cobertura de supervisión»). */
  descripcion: string;
  color: string;
  /** Título del detalle («Cobertura de supervisión») y nota bajo las cifras. */
  titulo: string;
  nota: string;
  logrado: ParteAnillo;
  resto: ParteAnillo;
}

/**
 * Una proporción sobre su total (la «Tasa de cierre» del Dashboard QE) con su detalle al lado.
 * D225: lo logrado y lo que falta son dos segmentos que responden como los de la dona: el puntero,
 * un toque o Tab sobre un segmento, o el puntero sobre su fila de detalle, lo resaltan y muestran
 * su cifra y su porcentaje en el centro.
 */
export function AnilloConDetalle({ testId, porcentaje, etiqueta, descripcion, color, titulo, nota, logrado, resto }: PropsAnillo) {
  const [activa, setActiva] = useState<ClaveAnillo | null>(null);
  const acotado = Math.min(Math.max(porcentaje, 0), 100);
  const partes = [
    { clave: "logrado" as const, ...logrado, porcentaje: acotado, color },
    { clave: "resto" as const, ...resto, porcentaje: 100 - acotado, color: COLOR_PISTA },
  ];
  const total = logrado.valor + resto.valor;
  const conValor = partes.filter((parte) => parte.valor > 0);
  const segmentos = total > 0 ? trazarSegmentos(conValor, total) : [];
  const parteActiva = conValor.find((parte) => parte.clave === activa);

  return (
    <div className="qe-dashboard__cierre">
      <div className={`qe-dashboard__dona qe-dashboard__dona--cierre dash-dona${parteActiva ? " dash-dona--resaltada" : ""}`} data-testid={testId}>
        <svg className="dash-dona__svg" viewBox="0 0 100 100" role="group" aria-label={`${descripcion}: ${porcentaje} %`}>
          {segmentos.length === 0 ? <circle cx="50" cy="50" r={RADIO} fill="none" stroke={COLOR_PISTA} strokeWidth={GROSOR} /> : null}
          <g transform="rotate(-90 50 50)">
            {segmentos.map(({ parte, dasharray, dashoffset }) => (
              <circle
                key={parte.clave}
                className={`dash-dona__segmento${parte.clave === activa ? " dash-dona__segmento--activo" : ""}`}
                data-testid={`${testId}-${parte.clave}`}
                cx="50"
                cy="50"
                r={RADIO}
                fill="none"
                stroke={parte.color}
                strokeWidth={GROSOR}
                strokeDasharray={dasharray}
                strokeDashoffset={dashoffset}
                tabIndex={0}
                aria-label={`${parte.etiqueta}: ${parte.valor} (${parte.porcentaje} %)`}
                {...resaltar(parte.clave, setActiva)}
              />
            ))}
          </g>
        </svg>
        <div className="qe-dashboard__dona-centro" aria-hidden="true">
          <strong data-testid={`${testId}-valor`}>{parteActiva ? parteActiva.valor : `${porcentaje}%`}</strong>
          <span>{parteActiva ? `${parteActiva.etiqueta} · ${parteActiva.porcentaje}%` : etiqueta}</span>
        </div>
      </div>
      <div className="qe-dashboard__cierre-detalle">
        <h3>{titulo}</h3>
        {partes.map((parte) => (
          <p
            key={parte.clave}
            className={`dash-cierre__fila${parte.clave === activa ? " dash-cierre__fila--activa" : ""}`}
            data-testid={`${testId}-detalle-${parte.clave}`}
            onMouseEnter={() => setActiva(parte.clave)}
            onMouseLeave={() => setActiva(null)}
          >
            <span className="dash-cierre__muestra" style={{ background: parte.color }} aria-hidden="true" />
            <strong>{parte.valor}</strong> {parte.detalle}
          </p>
        ))}
        <span>{nota}</span>
      </div>
    </div>
  );
}
