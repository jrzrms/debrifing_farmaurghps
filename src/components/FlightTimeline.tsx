import React, { useMemo, useState } from 'react';
import { Volume2, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  EstadoHito,
  MarcadorTutor,
  ResultadoMotor,
  TipoMarcador,
} from '../types';
import { formatearMinuto } from '../engine/debriefEngine';

interface ElementoSeleccionado {
  titulo: string;
  subtitulo: string;
  detalle: string;
  t_s: number;
  esBisagra?: boolean;
}

interface FlightTimelineProps {
  resultado: ResultadoMotor;
  marcadores: MarcadorTutor[];
  tiempoActualS: number;
  tieneAudio: boolean;
  onReproducirEn: (segundo: number) => void;
}

const ESTILO_ESTADO_HITO: Record<
  EstadoHito,
  { bg: string; border: string; text: string; corto: string }
> = {
  hecho: {
    bg: 'bg-[#EBF7F8]',
    border: 'border-[#2EA1B1]',
    text: 'text-[#0E323B]',
    corto: 'hecho',
  },
  parcial: {
    bg: 'bg-[#FEFCE8]',
    border: 'border-[#CA8A04]',
    text: 'text-[#713F12]',
    corto: 'parcial',
  },
  tarde: {
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#D97706]',
    text: 'text-[#92400E]',
    corto: 'tarde',
  },
  contradice: {
    bg: 'bg-[#FEF2F2]',
    border: 'border-[#DC2626]',
    text: 'text-[#991B1B]',
    corto: 'contradice',
  },
  'no detectado': {
    bg: 'bg-[#F1F5F7]',
    border: 'border-[#94A3B8]',
    text: 'text-[#475569]',
    corto: 'no detectado',
  },
  'fuera de grabación': {
    bg: 'bg-[#F8FAFB]',
    border: 'border-dashed border-[#CBD5E1]',
    text: 'text-[#64748B]',
    corto: 'fuera grab.',
  },
};

const LABEL_MARCADOR: Record<TipoMarcador, string> = {
  bien_hecho: 'Bien hecho',
  duda: 'Duda',
  bloqueo: 'Bloqueo',
  bucle_cerrado: 'Bucle cerrado',
};

export const FlightTimeline: React.FC<FlightTimelineProps> = ({
  resultado,
  marcadores,
  tiempoActualS,
  tieneAudio,
  onReproducirEn,
}) => {
  const [zoom, setZoom] = useState<1 | 2 | 4>(1);
  const [seleccion, setSeleccion] = useState<ElementoSeleccionado | null>(null);

  const bisagrasRefs = useMemo(
    () => new Set(resultado.bisagras.map((b) => b.ref)),
    [resultado.bisagras],
  );

  // Rango máximo de la línea de tiempo (cubre la grabación y ventanas visibles)
  const maxTiempoS = useMemo(() => {
    const maxVentana = resultado.hitos.reduce(
      (acc, hr) => Math.max(acc, hr.hito.ventana_min[1] * 60),
      0,
    );
    return Math.max(resultado.duracion_s, maxVentana, 60);
  }, [resultado]);

  const pct = (s: number) => `${Math.max(0, Math.min(100, (s / maxTiempoS) * 100))}%`;

  const ticks = useMemo(() => {
    const step = zoom === 4 ? 30 : zoom === 2 ? 60 : maxTiempoS > 600 ? 120 : 60;
    const list: number[] = [];
    for (let t = 0; t <= maxTiempoS; t += step) {
      list.push(t);
    }
    if (list[list.length - 1] < maxTiempoS - 15) {
      list.push(maxTiempoS);
    }
    return list;
  }, [maxTiempoS, zoom]);

  const seleccionarYReproducir = (el: ElementoSeleccionado) => {
    setSeleccion(el);
    onReproducirEn(el.t_s);
  };

  const anchoCanvasPx = zoom === 1 ? '100%' : `${zoom * 100}%`;

  // Asignar carriles verticales automáticos a evidencias cercanas para evitar solapes
  const evidenciasConCarril = useMemo(() => {
    const ordenadas = [...resultado.evidencias_validas].sort((a, b) => a.t_s - b.t_s);
    const umbralPct = 5.5 / zoom;
    const ultimoPctPorCarril: number[] = [];

    return ordenadas.map((ev) => {
      const p = (ev.t_s / maxTiempoS) * 100;
      let carril = ultimoPctPorCarril.findIndex((lastP) => p - lastP >= umbralPct);
      if (carril === -1) {
        carril = ultimoPctPorCarril.length;
        ultimoPctPorCarril.push(p);
      } else {
        ultimoPctPorCarril[carril] = p;
      }
      return { ev, carril };
    });
  }, [resultado.evidencias_validas, maxTiempoS, zoom]);

  const numCarrilesEvidencias = Math.max(
    1,
    evidenciasConCarril.reduce((acc, item) => Math.max(acc, item.carril + 1), 1),
  );

  return (
    <section
      aria-label="Línea de tiempo tipo registrador de vuelo"
      className="bg-white border border-[#D7E5E9] rounded-xl overflow-hidden"
    >
      {/* Barra superior de la caja negra */}
      <div className="px-5 py-3.5 border-b border-[#D7E5E9] bg-[#F8FBFC] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0E323B]">
            Registrador de vuelo · Línea de tiempo de la simulación
          </h2>
          <p className="text-xs text-[#42646D]">
            Pulsa cualquier franja o marcador para inspeccionar su cita y reproducir el audio en ese instante.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-[#42646D] tabular-nums mr-1">
            Zoom {zoom}×
          </span>
          <div className="inline-flex items-center border border-[#D7E5E9] rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              aria-label="Reducir zoom de línea de tiempo"
              disabled={zoom === 1}
              onClick={() => setZoom(zoom === 4 ? 2 : 1)}
              className="px-2.5 py-1.5 text-[#0E323B] hover:bg-[#F1F6F8] disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            {([1, 2, 4] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`px-2.5 py-1.5 text-xs font-mono font-semibold cursor-pointer transition-colors ${
                  zoom === z
                    ? 'bg-[#2EA1B1] text-white'
                    : 'text-[#42646D] hover:bg-[#F1F6F8]'
                }`}
              >
                {z}×
              </button>
            ))}
            <button
              type="button"
              aria-label="Aumentar zoom de línea de tiempo"
              disabled={zoom === 4}
              onClick={() => setZoom(zoom === 1 ? 2 : 4)}
              className="px-2.5 py-1.5 text-[#0E323B] hover:bg-[#F1F6F8] disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Contenedor scrollable horizontal con las 5 pistas */}
      <div className="overflow-x-auto">
        <div
          style={{ width: anchoCanvasPx, minWidth: '760px' }}
          className="relative select-none"
        >
          {/* Regla temporal superior */}
          <div className="flex border-b border-[#D7E5E9] bg-[#F6F9FA]">
            <div className="w-40 shrink-0 px-4 py-2 text-[11px] font-semibold text-[#42646D] border-r border-[#D7E5E9]">
              Pista / Minuto
            </div>
            <div className="relative flex-1 h-8">
              {ticks.map((t, idx) => {
                const esPrimero = idx === 0;
                const esUltimo = t >= maxTiempoS - 1;
                const alignClass = esPrimero
                  ? 'translate-x-0 items-start'
                  : esUltimo
                    ? '-translate-x-full items-end'
                    : '-translate-x-1/2 items-center';
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onReproducirEn(t)}
                    style={{ left: pct(t) }}
                    title={`Ir al minuto ${formatearMinuto(t)}`}
                    className={`absolute top-0 bottom-0 px-1.5 flex flex-col justify-center text-[11px] font-mono tabular-nums text-[#42646D] hover:text-[#2EA1B1] cursor-pointer ${alignClass}`}
                  >
                    <span>{formatearMinuto(t)}</span>
                    <span className="w-px h-1.5 bg-[#B7CFD6]" />
                  </button>
                );
              })}
              {/* Marca de fin de grabación */}
              <div
                style={{ left: pct(resultado.duracion_s) }}
                title={`Fin de grabación (${formatearMinuto(resultado.duracion_s)})`}
                className="absolute top-0 bottom-0 w-px bg-[#0E323B]/40"
              />
            </div>
          </div>

          {/* Cuerpo de las 5 pistas con línea de reproducción (playhead) */}
          <div className="relative divide-y divide-[#E8F0F2]">
            {/* Aguja de reproducción */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-40 right-0 z-20"
            >
              <div
                style={{ left: pct(tiempoActualS) }}
                className="absolute top-0 bottom-0 w-0.5 bg-[#2EA1B1]"
              />
              {/* Zona posterior al fin de grabación */}
              {resultado.duracion_s < maxTiempoS && (
                <div
                  style={{
                    left: pct(resultado.duracion_s),
                    width: `${((maxTiempoS - resultado.duracion_s) / maxTiempoS) * 100}%`,
                  }}
                  className="absolute top-0 bottom-0 bg-[#0E323B]/[0.03] border-l border-dashed border-[#94A3B8]"
                />
              )}
            </div>

            {/* PISTA 1: Hitos esperados (franjas de ventana) */}
            <div className="flex min-h-[120px]">
              <div className="w-40 shrink-0 px-4 py-3 border-r border-[#D7E5E9] bg-[#FAFCFD]">
                <p className="text-xs font-semibold text-[#0E323B]">
                  1. Hitos esperados
                </p>
                <p className="text-[11px] text-[#42646D] mt-0.5">
                  Franjas de ventana
                </p>
              </div>
              <div className="relative flex-1 py-2.5 space-y-1.5">
                {resultado.hitos.map((hr) => {
                  const a = hr.hito.ventana_min[0] * 60;
                  const b = hr.hito.ventana_min[1] * 60;
                  const left = (a / maxTiempoS) * 100;
                  const width = Math.max(4, ((b - a) / maxTiempoS) * 100);
                  const esBisagra = bisagrasRefs.has(hr.hito.id);
                  const est = ESTILO_ESTADO_HITO[hr.estado];

                  return (
                    <div key={hr.hito.id} className="relative h-7">
                      <button
                        type="button"
                        onClick={() =>
                          seleccionarYReproducir({
                            titulo: `${hr.hito.id} · ${hr.estado}${esBisagra ? ' (Momento bisagra)' : ''}`,
                            subtitulo: `Ventana ${hr.hito.ventana_min[0]}–${hr.hito.ventana_min[1]} min · Ref ${formatearMinuto(hr.tiempo_ref_s)}`,
                            detalle: hr.evidencias[0]
                              ? `Cita: «${hr.evidencias[0].cita}» — ${hr.hito.explicacion}`
                              : `${hr.hito.texto} — ${hr.hito.explicacion}`,
                            t_s: hr.tiempo_ref_s,
                            esBisagra,
                          })
                        }
                        style={{ left: `${left}%`, width: `${width}%` }}
                        className={`absolute top-0 bottom-0 rounded-md border px-2 flex items-center justify-between gap-1 text-[11px] font-medium truncate transition-transform hover:z-10 cursor-pointer ${
                          esBisagra
                            ? 'bg-[#FFF4EC] border-[#F26B1D] text-[#0E323B] ring-1 ring-[#F26B1D]/40'
                            : `${est.bg} ${est.border} ${est.text}`
                        }`}
                      >
                        <span className="font-mono font-bold shrink-0">
                          {hr.hito.id}
                        </span>
                        <span className="truncate text-[10px]">
                          {esBisagra ? `Bisagra · ${est.corto}` : est.corto}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* PISTA 2: Evidencias detectadas (con carriles automáticos anti-solape) */}
            <div className="flex">
              <div className="w-40 shrink-0 px-4 py-3 border-r border-[#D7E5E9] bg-[#FAFCFD]">
                <p className="text-xs font-semibold text-[#0E323B]">
                  2. Evidencias
                </p>
                <p className="text-[11px] text-[#42646D] mt-0.5 tabular-nums">
                  {resultado.evidencias_validas.length} verificadas
                </p>
              </div>
              <div
                className="relative flex-1 py-2"
                style={{ minHeight: `${Math.max(56, numCarrilesEvidencias * 32 + 16)}px` }}
              >
                {evidenciasConCarril.map(({ ev, carril }, idx) => {
                  const esBisagra = bisagrasRefs.has(ev.ref);
                  return (
                    <button
                      key={ev.id ?? `${ev.ref}-${ev.t_s}-${idx}`}
                      type="button"
                      onClick={() =>
                        seleccionarYReproducir({
                          titulo: `Evidencia ${ev.ref} (${ev.tipo})`,
                          subtitulo: `Minuto ${formatearMinuto(ev.t_s)}`,
                          detalle: `«${ev.cita}»`,
                          t_s: ev.t_s,
                          esBisagra,
                        })
                      }
                      style={{
                        left: pct(ev.t_s),
                        top: `${8 + carril * 32}px`,
                      }}
                      className={`absolute -translate-x-1/2 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                        esBisagra
                          ? 'bg-[#F26B1D] text-white border-[#D4550E]'
                          : ev.tipo === 'contradice'
                            ? 'bg-[#DC2626] text-white border-[#B91C1C]'
                            : ev.tipo === 'parcial'
                              ? 'bg-[#FEF9C3] text-[#713F12] border-[#CA8A04]'
                              : 'bg-[#2EA1B1] text-white border-[#227F8C]'
                      }`}
                    >
                      {ev.ref}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* PISTA 3: Marcadores del tutor */}
            <div className="flex min-h-[56px]">
              <div className="w-40 shrink-0 px-4 py-3 border-r border-[#D7E5E9] bg-[#FAFCFD]">
                <p className="text-xs font-semibold text-[#0E323B]">
                  3. Marcadores tutor
                </p>
                <p className="text-[11px] text-[#42646D] mt-0.5 tabular-nums">
                  {marcadores.length} registrados
                </p>
              </div>
              <div className="relative flex-1 py-2">
                {marcadores.map((m, idx) => (
                  <button
                    key={m.id ?? `${m.tipo}-${m.t_s}-${idx}`}
                    type="button"
                    onClick={() =>
                      seleccionarYReproducir({
                        titulo: `Marcador del tutor · ${LABEL_MARCADOR[m.tipo]}`,
                        subtitulo: `Minuto ${formatearMinuto(m.t_s)}`,
                        detalle:
                          m.tipo === 'duda' || m.tipo === 'bloqueo'
                            ? 'Suma +2 puntos si se encuentra a ≤60 s de un candidato a momento bisagra.'
                            : m.tipo === 'bien_hecho'
                              ? 'Prioriza el hito «hecho» cercano (≤60 s) como fortaleza principal.'
                              : 'Marca de confirmación verbal en bucle cerrado.',
                        t_s: m.t_s,
                      })
                    }
                    style={{ left: pct(m.t_s) }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                      m.tipo === 'bien_hecho'
                        ? 'bg-[#EBF7F8] text-[#0E323B] border-[#2EA1B1]'
                        : m.tipo === 'duda'
                          ? 'bg-[#FEFCE8] text-[#854D0E] border-[#CA8A04]'
                          : m.tipo === 'bloqueo'
                            ? 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626]'
                            : 'bg-[#F1F5F7] text-[#0E323B] border-[#64748B]'
                    }`}
                  >
                    {LABEL_MARCADOR[m.tipo]}
                  </button>
                ))}
              </div>
            </div>

            {/* PISTA 4: Silencios tras pregunta */}
            <div className="flex min-h-[52px]">
              <div className="w-40 shrink-0 px-4 py-3 border-r border-[#D7E5E9] bg-[#FAFCFD]">
                <p className="text-xs font-semibold text-[#0E323B]">
                  4. Silencios (&gt;20 s)
                </p>
                <p className="text-[11px] text-[#42646D] mt-0.5 tabular-nums">
                  {resultado.silencios.length} detectados
                </p>
              </div>
              <div className="relative flex-1 py-2">
                {resultado.silencios.map((sil, idx) => {
                  const left = (sil.desde_s / maxTiempoS) * 100;
                  const width = Math.max(
                    3,
                    ((sil.hasta_s - sil.desde_s) / maxTiempoS) * 100,
                  );
                  const dur = Math.round(sil.hasta_s - sil.desde_s);
                  return (
                    <button
                      key={`${sil.desde_s}-${sil.hasta_s}-${idx}`}
                      type="button"
                      onClick={() =>
                        seleccionarYReproducir({
                          titulo: `Silencio tras pregunta (${dur} s)`,
                          subtitulo: `${formatearMinuto(sil.desde_s)} – ${formatearMinuto(sil.hasta_s)}`,
                          detalle: sil.pregunta_texto
                            ? `Pregunta previa del Equipo: «${sil.pregunta_texto}»`
                            : 'Intervalo superior a 20 segundos sin respuesta del residente tras pregunta del equipo.',
                          t_s: Math.max(0, sil.desde_s - 3),
                        })
                      }
                      style={{ left: `${left}%`, width: `${width}%` }}
                      className="absolute top-2 bottom-2 rounded-md bg-[#E2ECEF] border border-[#64748B] text-[#0E323B] text-[11px] font-mono font-semibold flex items-center justify-center truncate px-1 cursor-pointer hover:bg-[#D0E0E5]"
                    >
                      {dur}s
                    </button>
                  );
                })}
              </div>
            </div>

            {/* PISTA 5: Trampas */}
            <div className="flex min-h-[56px]">
              <div className="w-40 shrink-0 px-4 py-3 border-r border-[#D7E5E9] bg-[#FAFCFD]">
                <p className="text-xs font-semibold text-[#0E323B]">
                  5. Trampas
                </p>
                <p className="text-[11px] text-[#42646D] mt-0.5 tabular-nums">
                  {resultado.trampas_detectadas.length} detectadas
                </p>
              </div>
              <div className="relative flex-1 py-2">
                {resultado.trampas
                  .filter((t) => t.detectada && t.tiempo_ref_s !== null)
                  .map((tr) => {
                    const t_s = tr.tiempo_ref_s as number;
                    const esBisagra = bisagrasRefs.has(tr.trampa.id);
                    return (
                      <button
                        key={tr.trampa.id}
                        type="button"
                        onClick={() =>
                          seleccionarYReproducir({
                            titulo: `Trampa ${tr.trampa.id}${esBisagra ? ' · Momento bisagra' : ''}`,
                            subtitulo: `Minuto ${formatearMinuto(t_s)}`,
                            detalle: `${tr.trampa.texto} — Motivo: ${tr.trampa.motivo}`,
                            t_s,
                            esBisagra,
                          })
                        }
                        style={{ left: pct(t_s) }}
                        className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border whitespace-nowrap cursor-pointer ${
                          esBisagra
                            ? 'bg-[#F26B1D] text-white border-[#D4550E]'
                            : 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626]'
                        }`}
                      >
                        {tr.trampa.id} · Trampa
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Barra de inspección del elemento pulsado */}
      <div className="px-5 py-3.5 border-t border-[#D7E5E9] bg-[#F8FBFC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {seleccion ? (
          <>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`font-bold ${
                    seleccion.esBisagra ? 'text-[#F26B1D]' : 'text-[#0E323B]'
                  }`}
                >
                  {seleccion.titulo}
                </span>
                <span aria-hidden="true" className="text-[#94A3B8]">
                  ·
                </span>
                <span className="font-mono text-[#42646D] tabular-nums">
                  {seleccion.subtitulo}
                </span>
              </div>
              <p className="text-xs text-[#42646D] leading-relaxed">
                {seleccion.detalle}
              </p>
            </div>
            {tieneAudio && (
              <button
                type="button"
                onClick={() => onReproducirEn(seleccion.t_s)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0E323B] bg-white border border-[#D7E5E9] hover:border-[#2EA1B1] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#2EA1B1]" />
                Escuchar {formatearMinuto(seleccion.t_s)}
              </button>
            )}
          </>
        ) : (
          <p className="text-xs text-[#42646D]">
            Selecciona cualquier elemento en las cinco pistas para ver su cita literal y saltar al audio correspondiente.
          </p>
        )}
      </div>
    </section>
  );
};
