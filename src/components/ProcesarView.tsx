import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  AutoevaluacionResidente,
  EscenarioSimulacion,
  Evidencia,
  MapaEspejoItem,
  RolHablante,
  SegmentoTranscripcion,
  ValoracionResidente,
} from '../types';
import { formatearMinuto } from '../engine/debriefEngine';

export type EstadoLlamada = 'pendiente' | 'cargando' | 'completado' | 'error';

export interface ProgresoGemini {
  transcripcion: { estado: EstadoLlamada; mensaje?: string };
  evidencias: { estado: EstadoLlamada; mensaje?: string };
  espejo: { estado: EstadoLlamada; mensaje?: string };
}

interface ProcesarViewProps {
  escenario: EscenarioSimulacion;
  tieneAudio: boolean;
  transcripcion: SegmentoTranscripcion[];
  onActualizarTranscripcion: (segs: SegmentoTranscripcion[]) => void;
  evidencias: Evidencia[];
  evidenciasDescartadasCount: number;
  autoevaluacion: AutoevaluacionResidente;
  espejoMapeado: MapaEspejoItem[];
  onActualizarEspejoMapeado: (items: MapaEspejoItem[]) => void;
  progreso: ProgresoGemini;
  onEjecutarTranscripcion: () => Promise<void>;
  onEjecutarEvidencias: () => Promise<void>;
  onEjecutarMapaEspejo: () => Promise<void>;
  onContinuarRevisar: () => void;
}

export const ProcesarView: React.FC<ProcesarViewProps> = ({
  escenario,
  tieneAudio,
  transcripcion,
  onActualizarTranscripcion,
  evidencias,
  evidenciasDescartadasCount,
  autoevaluacion,
  espejoMapeado,
  onActualizarEspejoMapeado,
  progreso,
  onEjecutarTranscripcion,
  onEjecutarEvidencias,
  onEjecutarMapaEspejo,
  onContinuarRevisar,
}) => {
  const [mapaNuevoRef, setMapaNuevoRef] = useState(escenario.hitos[0]?.id ?? 'H1');
  const [mapaNuevaVal, setMapaNuevaVal] = useState<ValoracionResidente>('negativa');

  const hablantesUnicos = useMemo(
    () => Array.from(new Set(transcripcion.map((s) => s.hablante))),
    [transcripcion],
  );

  const asignarRolATodos = (hablanteActual: string, nuevoRol: RolHablante) => {
    onActualizarTranscripcion(
      transcripcion.map((seg) =>
        seg.hablante === hablanteActual ? { ...seg, hablante: nuevoRol } : seg,
      ),
    );
  };

  const actualizarSegmento = (
    idx: number,
    patch: Partial<SegmentoTranscripcion>,
  ) => {
    const copia = [...transcripcion];
    copia[idx] = { ...copia[idx], ...patch };
    onActualizarTranscripcion(copia);
  };

  const anadirSegmentoManual = () => {
    const ultimoFin =
      transcripcion.length > 0
        ? transcripcion[transcripcion.length - 1].fin_s
        : 0;
    onActualizarTranscripcion([
      ...transcripcion,
      {
        id: `seg-man-${Date.now()}`,
        inicio_s: ultimoFin + 5,
        fin_s: ultimoFin + 15,
        hablante: 'Residente',
        texto: '',
      },
    ]);
  };

  const eliminarSegmento = (idx: number) => {
    onActualizarTranscripcion(transcripcion.filter((_, i) => i !== idx));
  };

  const anadirMapaEspejoManual = () => {
    const sinDuplicado = espejoMapeado.filter((m) => m.ref !== mapaNuevoRef);
    onActualizarEspejoMapeado([
      ...sinDuplicado,
      { ref: mapaNuevoRef, valoracion_residente: mapaNuevaVal },
    ]);
  };

  const todasRefsHitosTrampas = [
    ...escenario.hitos.map((h) => ({ id: h.id, label: `${h.id} · ${h.texto.slice(0, 60)}` })),
    ...escenario.trampas.map((t) => ({ id: t.id, label: `${t.id} · ${t.texto.slice(0, 60)}` })),
  ];

  const iconoEstado = (estado: EstadoLlamada) => {
    if (estado === 'cargando') {
      return <Loader2 className="w-4 h-4 text-[#2EA1B1] animate-spin shrink-0" />;
    }
    if (estado === 'completado') {
      return <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />;
    }
    if (estado === 'error') {
      return <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />;
    }
    return null;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#D7E5E9] pb-5">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#2EA1B1]">
            Paso 4 · Procesamiento estructurado con Gemini (límite 60 s por llamada)
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0E323B]">
            Transcribir, asignar roles y localizar evidencias
          </h1>
          <p className="mt-2 text-sm text-[#42646D]">
            Gemini solo transcribe, localiza citas literales y mapea el espejo del residente. Si alguna llamada falla o supera 60 s, puedes reintentarla o editar todo manualmente.
          </p>
        </div>

        <button
          type="button"
          onClick={onContinuarRevisar}
          className="px-5 py-3 text-sm font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Revisar la caja negra →
        </button>
      </div>

      {/* 1. Llamada de Transcripción + asignación de hablantes */}
      <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {iconoEstado(progreso.transcripcion.estado)}
              <h2 className="text-base font-bold text-[#0E323B]">
                1. Transcripción del audio
              </h2>
              <span className="text-xs text-[#42646D] font-mono tabular-nums">
                · {transcripcion.length} segmentos
              </span>
            </div>
            <p className="text-xs text-[#42646D]">
              Devuelve segmentos con inicio, fin, hablante genérico y texto literal para asignar roles.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!tieneAudio || progreso.transcripcion.estado === 'cargando'}
              onClick={onEjecutarTranscripcion}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {progreso.transcripcion.estado === 'error'
                ? 'Reintentar transcripción'
                : 'Procesar audio con Gemini'}
            </button>
            <button
              type="button"
              onClick={anadirSegmentoManual}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0E323B] bg-[#F6F9FA] border border-[#D7E5E9] hover:border-[#2EA1B1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Añadir línea manual
            </button>
          </div>
        </div>

        {progreso.transcripcion.mensaje && (
          <div
            role={progreso.transcripcion.estado === 'error' ? 'alert' : 'status'}
            className={`text-xs px-3.5 py-2.5 rounded-lg ${
              progreso.transcripcion.estado === 'error'
                ? 'bg-[#FFF4EC] text-[#9A3412] border border-[#F26B1D]/40'
                : 'bg-[#EBF7F8] text-[#0E323B]'
            }`}
          >
            {progreso.transcripcion.mensaje}
          </div>
        )}

        {/* Asignación de hablantes a Residente / Equipo / Tutor */}
        {hablantesUnicos.length > 0 && (
          <div className="bg-[#F6F9FA] border border-[#E2ECEF] rounded-lg p-4 space-y-3">
            <p className="text-xs font-semibold text-[#0E323B]">
              Asignar hablantes detectados a roles
            </p>
            <div className="flex flex-wrap gap-4">
              {hablantesUnicos.map((hab) => (
                <div key={hab} className="flex items-center gap-2">
                  <span className="text-xs font-mono font-medium text-[#42646D]">
                    {hab} →
                  </span>
                  <select
                    aria-label={`Rol para ${hab}`}
                    value={
                      hab === 'Residente' || hab === 'Equipo' || hab === 'Tutor'
                        ? hab
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) {
                        asignarRolATodos(hab, e.target.value as RolHablante);
                      }
                    }}
                    className="text-xs font-medium px-2.5 py-1.5 bg-white border border-[#D7E5E9] rounded-md text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1]"
                  >
                    <option value="">Seleccionar rol...</option>
                    <option value="Residente">Residente</option>
                    <option value="Equipo">Equipo</option>
                    <option value="Tutor">Tutor</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tabla editable de transcripción */}
        {transcripcion.length > 0 ? (
          <div className="overflow-x-auto border border-[#E8F0F2] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F6F9FA] text-[#42646D] border-b border-[#E8F0F2]">
                  <th className="py-2.5 px-3 font-semibold w-24">Inicio (s)</th>
                  <th className="py-2.5 px-3 font-semibold w-24">Fin (s)</th>
                  <th className="py-2.5 px-3 font-semibold w-36">Rol</th>
                  <th className="py-2.5 px-3 font-semibold">Texto literal</th>
                  <th className="py-2.5 px-3 font-semibold w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F0F2]">
                {transcripcion.map((seg, idx) => (
                  <tr key={seg.id ?? `${seg.inicio_s}-${idx}`} className="hover:bg-[#FAFCFD]">
                    <td className="py-2 px-3 align-top">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Inicio en segundos línea ${idx + 1}`}
                        value={seg.inicio_s}
                        onChange={(e) =>
                          actualizarSegmento(idx, { inicio_s: Number(e.target.value) || 0 })
                        }
                        className="w-16 font-mono tabular-nums px-2 py-1 border border-[#D7E5E9] rounded bg-white"
                      />
                      <span className="block text-[11px] font-mono text-[#42646D] mt-0.5 tabular-nums">
                        {formatearMinuto(seg.inicio_s)}
                      </span>
                    </td>
                    <td className="py-2 px-3 align-top">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Fin en segundos línea ${idx + 1}`}
                        value={seg.fin_s}
                        onChange={(e) =>
                          actualizarSegmento(idx, { fin_s: Number(e.target.value) || 0 })
                        }
                        className="w-16 font-mono tabular-nums px-2 py-1 border border-[#D7E5E9] rounded bg-white"
                      />
                    </td>
                    <td className="py-2 px-3 align-top">
                      <select
                        aria-label={`Rol línea ${idx + 1}`}
                        value={seg.hablante}
                        onChange={(e) =>
                          actualizarSegmento(idx, { hablante: e.target.value })
                        }
                        className="w-full px-2 py-1 border border-[#D7E5E9] rounded bg-white text-[#0E323B]"
                      >
                        <option value="Residente">Residente</option>
                        <option value="Equipo">Equipo</option>
                        <option value="Tutor">Tutor</option>
                        {!['Residente', 'Equipo', 'Tutor'].includes(seg.hablante) && (
                          <option value={seg.hablante}>{seg.hablante}</option>
                        )}
                      </select>
                    </td>
                    <td className="py-2 px-3 align-top">
                      <textarea
                        rows={2}
                        aria-label={`Texto línea ${idx + 1}`}
                        value={seg.texto}
                        onChange={(e) =>
                          actualizarSegmento(idx, { texto: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 border border-[#D7E5E9] rounded bg-white text-[#0E323B] leading-snug"
                      />
                    </td>
                    <td className="py-2 px-2 align-top text-right">
                      <button
                        type="button"
                        aria-label={`Eliminar línea ${idx + 1}`}
                        onClick={() => eliminarSegmento(idx)}
                        className="p-1 text-[#42646D] hover:text-[#9A3412] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-[#42646D] py-4 text-center border border-dashed border-[#D7E5E9] rounded-lg">
            Aún no hay transcripción cargada. Pulsa «Procesar audio con Gemini», pega texto en la pantalla «Grabar → Sin audio» o añade líneas manualmente.
          </p>
        )}
      </section>

      {/* 2. Llamada de Evidencias y 3. Mapa del espejo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {iconoEstado(progreso.evidencias.estado)}
                <h2 className="text-base font-bold text-[#0E323B]">
                  2. Localización de evidencias
                </h2>
              </div>
              <p className="text-xs text-[#42646D]">
                Busca citas literales (≤25 palabras) del residente para H, T y C. Cualquier cita que no conste en la transcripción se descarta automáticamente.
              </p>
            </div>
            <button
              type="button"
              disabled={
                transcripcion.length === 0 ||
                progreso.evidencias.estado === 'cargando'
              }
              onClick={onEjecutarEvidencias}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {progreso.evidencias.estado === 'error'
                ? 'Reintentar'
                : 'Localizar evidencias'}
            </button>
          </div>

          {progreso.evidencias.mensaje && (
            <div
              role={progreso.evidencias.estado === 'error' ? 'alert' : 'status'}
              className={`text-xs px-3.5 py-2.5 rounded-lg ${
                progreso.evidencias.estado === 'error'
                  ? 'bg-[#FFF4EC] text-[#9A3412] border border-[#F26B1D]/40'
                  : 'bg-[#EBF7F8] text-[#0E323B]'
              }`}
            >
              {progreso.evidencias.mensaje}
            </div>
          )}

          <div className="text-xs text-[#42646D] flex flex-wrap gap-3 pt-1 font-mono tabular-nums">
            <span>Total evidencias: {evidencias.length}</span>
            <span aria-hidden="true">·</span>
            <span>Descartadas por cita no literal: {evidenciasDescartadasCount}</span>
          </div>
          <p className="text-xs text-[#42646D]">
            También puedes añadir, confirmar, rechazar o reasignar cualquier evidencia directamente en la pantalla «Revisar la caja negra».
          </p>
        </section>

        <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {iconoEstado(progreso.espejo.estado)}
                <h2 className="text-base font-bold text-[#0E323B]">
                  3. Mapa del espejo del residente
                </h2>
              </div>
              <p className="text-xs text-[#42646D]">
                Identifica qué hitos o trampas mencionó el residente y si los valoró de forma positiva o negativa.
              </p>
            </div>
            <button
              type="button"
              disabled={
                (!autoevaluacion.que_fue_bien &&
                  !autoevaluacion.que_cambiarias &&
                  !autoevaluacion.momento_mas_dificil) ||
                progreso.espejo.estado === 'cargando'
              }
              onClick={onEjecutarMapaEspejo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {progreso.espejo.estado === 'error' ? 'Reintentar' : 'Mapear espejo'}
            </button>
          </div>

          {progreso.espejo.mensaje && (
            <div
              role={progreso.espejo.estado === 'error' ? 'alert' : 'status'}
              className={`text-xs px-3.5 py-2.5 rounded-lg ${
                progreso.espejo.estado === 'error'
                  ? 'bg-[#FFF4EC] text-[#9A3412] border border-[#F26B1D]/40'
                  : 'bg-[#EBF7F8] text-[#0E323B]'
              }`}
            >
              {progreso.espejo.mensaje}
            </div>
          )}

          {/* Edición manual del mapa del espejo */}
          <div className="space-y-2.5">
            {espejoMapeado.length === 0 ? (
              <p className="text-xs text-[#42646D]">
                Sin elementos mapeados aún. Ejecuta Gemini o añade menciones manualmente abajo.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8F0F2] border border-[#E8F0F2] rounded-lg">
                {espejoMapeado.map((item) => (
                  <li
                    key={item.ref}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-mono font-semibold text-[#0E323B]">
                      {item.ref}
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Valoración del residente para ${item.ref}`}
                        value={item.valoracion_residente}
                        onChange={(e) =>
                          onActualizarEspejoMapeado(
                            espejoMapeado.map((m) =>
                              m.ref === item.ref
                                ? {
                                    ...m,
                                    valoracion_residente: e.target
                                      .value as ValoracionResidente,
                                  }
                                : m,
                            ),
                          )
                        }
                        className="px-2 py-1 border border-[#D7E5E9] rounded bg-white text-xs"
                      >
                        <option value="positiva">Valoración positiva</option>
                        <option value="negativa">Valoración negativa</option>
                      </select>
                      <button
                        type="button"
                        aria-label={`Quitar ${item.ref} del mapa del espejo`}
                        onClick={() =>
                          onActualizarEspejoMapeado(
                            espejoMapeado.filter((m) => m.ref !== item.ref),
                          )
                        }
                        className="p-1 text-[#42646D] hover:text-[#9A3412] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <select
                aria-label="Hito o trampa para añadir al espejo"
                value={mapaNuevoRef}
                onChange={(e) => setMapaNuevoRef(e.target.value)}
                className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs border border-[#D7E5E9] rounded-md bg-white"
              >
                {todasRefsHitosTrampas.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Tipo de valoración para añadir"
                value={mapaNuevaVal}
                onChange={(e) =>
                  setMapaNuevaVal(e.target.value as ValoracionResidente)
                }
                className="px-2.5 py-1.5 text-xs border border-[#D7E5E9] rounded-md bg-white"
              >
                <option value="positiva">Positiva</option>
                <option value="negativa">Negativa</option>
              </select>
              <button
                type="button"
                onClick={anadirMapaEspejoManual}
                className="px-3 py-1.5 text-xs font-semibold text-[#0E323B] bg-[#F6F9FA] border border-[#D7E5E9] hover:border-[#2EA1B1] rounded-md cursor-pointer"
              >
                Añadir
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
