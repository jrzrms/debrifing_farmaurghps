import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Wand2,
} from 'lucide-react';
import type { GuionPEARLS } from '../types';
import { detectarTerminosProhibidos } from '../engine/debriefEngine';

interface GuionViewProps {
  guion: GuionPEARLS;
  onActualizarGuion: (g: GuionPEARLS) => void;
  cargando: boolean;
  error: string | null;
  onGenerarConGemini: () => Promise<void>;
  onRegenerarManual: () => void;
  onContinuarCierre: () => void;
}

export const GuionView: React.FC<GuionViewProps> = ({
  guion,
  onActualizarGuion,
  cargando,
  error,
  onGenerarConGemini,
  onRegenerarManual,
  onContinuarCierre,
}) => {
  const terminosProhibidos = useMemo(
    () => detectarTerminosProhibidos(JSON.stringify(guion)),
    [guion],
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#D7E5E9] pb-5">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#2EA1B1]">
            Paso 6 · Método PEARLS (~20 minutos)
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0E323B]">
            Guion del debriefing
          </h1>
          <p className="mt-2 text-sm text-[#42646D]">
            Redactado únicamente a partir de los elementos confirmados, sus citas literales y los textos clínicos del escenario. Todos los bloques son editables por el tutor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={cargando}
            onClick={onGenerarConGemini}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {cargando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Wand2 className="w-4 h-4" />
            )}
            {cargando ? 'Redactando con Gemini...' : 'Redactar guion con Gemini'}
          </button>

          <button
            type="button"
            onClick={onRegenerarManual}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#0E323B] bg-white border border-[#D7E5E9] hover:border-[#2EA1B1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Generar base manual
          </button>

          <button
            type="button"
            onClick={onContinuarCierre}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0E323B] hover:bg-[#194A56] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Ir a Cierre →
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="text-xs font-medium text-[#9A3412] bg-[#FFF4EC] border border-[#F26B1D]/40 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error} Puedes editar directamente la base manual generada abajo.</span>
          <button
            type="button"
            onClick={onGenerarConGemini}
            className="font-semibold underline cursor-pointer"
          >
            Reintentar con Gemini
          </button>
        </div>
      )}

      {/* Comprobación de lenguaje formativo (sin notas ni juicios sobre la persona) */}
      <div className="bg-white border border-[#D7E5E9] rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        {terminosProhibidos.length === 0 ? (
          <span className="inline-flex items-center gap-2 text-[#0E323B] font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#2EA1B1]" />
            Sin términos de juicio personal ni calificaciones detectados en el guion.
          </span>
        ) : (
          <span className="inline-flex items-center gap-2 text-[#9A3412] font-semibold">
            <AlertTriangle className="w-4 h-4 text-[#F26B1D]" />
            Revisa estos términos no recomendados en lenguaje formativo: {terminosProhibidos.join(', ')}
          </span>
        )}
        <span className="font-mono text-[#42646D] tabular-nums">
          Duración orientativa: 2 + 3 + 12 + 3 = 20 min
        </span>
      </div>

      <div className="space-y-6">
        {/* 1. Reacciones (2 min) */}
        <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-[#0E323B]">
              1. Reacciones
            </h2>
            <span className="font-mono text-xs text-[#42646D] tabular-nums">
              2 min
            </span>
          </div>
          <p className="text-xs text-[#42646D]">
            Pregunta abierta inicial para que el residente exprese cómo se sintió.
          </p>
          <textarea
            rows={2}
            aria-label="Sección Reacciones"
            value={guion.reacciones}
            onChange={(e) =>
              onActualizarGuion({ ...guion, reacciones: e.target.value })
            }
            className="w-full px-3.5 py-2.5 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
          />
        </section>

        {/* 2. Descripción (3 min) */}
        <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-[#0E323B]">
              2. Descripción
            </h2>
            <span className="font-mono text-xs text-[#42646D] tabular-nums">
              3 min
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="pearls-desc-residente"
                className="block text-xs font-semibold text-[#0E323B]"
              >
                Pregunta para que el residente resuma el caso
              </label>
              <textarea
                id="pearls-desc-residente"
                rows={3}
                value={guion.descripcion.pregunta_residente}
                onChange={(e) =>
                  onActualizarGuion({
                    ...guion,
                    descripcion: {
                      ...guion.descripcion,
                      pregunta_residente: e.target.value,
                    },
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="pearls-desc-tutor"
                className="block text-xs font-semibold text-[#0E323B]"
              >
                Resumen neutro de apoyo para el tutor (3 líneas)
              </label>
              <textarea
                id="pearls-desc-tutor"
                rows={3}
                value={guion.descripcion.resumen_neutro_tutor}
                onChange={(e) =>
                  onActualizarGuion({
                    ...guion,
                    descripcion: {
                      ...guion.descripcion,
                      resumen_neutro_tutor: e.target.value,
                    },
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
              />
            </div>
          </div>
        </section>

        {/* 3. Análisis (12 min) */}
        <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-6">
          <div className="flex items-baseline justify-between gap-2 border-b border-[#E8F0F2] pb-3">
            <h2 className="text-base font-bold text-[#0E323B]">
              3. Análisis (fortaleza, bisagras advocacy-inquiry, puntos ciegos y autocrítica)
            </h2>
            <span className="font-mono text-xs text-[#42646D] tabular-nums">
              12 min
            </span>
          </div>

          {/* Fortaleza */}
          <div className="space-y-1.5">
            <label
              htmlFor="pearls-fortaleza"
              className="block text-xs font-semibold text-[#2EA1B1]"
            >
              Inicio por la fortaleza
            </label>
            <textarea
              id="pearls-fortaleza"
              rows={3}
              value={guion.analisis.fortaleza_texto}
              onChange={(e) =>
                onActualizarGuion({
                  ...guion,
                  analisis: {
                    ...guion.analisis,
                    fortaleza_texto: e.target.value,
                  },
                })
              }
              className="w-full px-3.5 py-2.5 text-sm bg-[#EBF7F8]/60 border border-[#2EA1B1]/35 rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
            />
          </div>

          {/* Bisagras advocacy-inquiry */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-[#F26B1D]">
              Momentos bisagra en formato advocacy-inquiry ({guion.analisis.bisagras_advocacy_inquiry.length})
            </h3>
            {guion.analisis.bisagras_advocacy_inquiry.map((bis, idx) => (
              <div
                key={`${bis.ref}-${idx}`}
                className="p-4 rounded-lg border border-[#F26B1D]/35 bg-[#FFF4EC]/40 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#F26B1D] tabular-nums">
                  <span>{bis.ref}</span>
                  <span aria-hidden="true">·</span>
                  <span>min {bis.minuto_label}</span>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#0E323B]">
                    Observación («Vi que en el minuto…»)
                    <textarea
                      rows={2}
                      value={bis.vi_que}
                      onChange={(e) => {
                        const copia = [...guion.analisis.bisagras_advocacy_inquiry];
                        copia[idx] = { ...copia[idx], vi_que: e.target.value };
                        onActualizarGuion({
                          ...guion,
                          analisis: {
                            ...guion.analisis,
                            bisagras_advocacy_inquiry: copia,
                          },
                        });
                      }}
                      className="mt-1 w-full px-3 py-2 text-sm font-normal bg-white border border-[#D7E5E9] rounded-lg"
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#0E323B]">
                    Punto de vista clínico del JSON («Me preocupó porque…»)
                    <textarea
                      rows={2}
                      value={bis.me_preocupo_porque}
                      onChange={(e) => {
                        const copia = [...guion.analisis.bisagras_advocacy_inquiry];
                        copia[idx] = {
                          ...copia[idx],
                          me_preocupo_porque: e.target.value,
                        };
                        onActualizarGuion({
                          ...guion,
                          analisis: {
                            ...guion.analisis,
                            bisagras_advocacy_inquiry: copia,
                          },
                        });
                      }}
                      className="mt-1 w-full px-3 py-2 text-sm font-normal bg-white border border-[#D7E5E9] rounded-lg"
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#0E323B]">
                    Indagación («¿Qué tenías en mente en ese momento?»)
                    <input
                      type="text"
                      value={bis.pregunta_indagacion}
                      onChange={(e) => {
                        const copia = [...guion.analisis.bisagras_advocacy_inquiry];
                        copia[idx] = {
                          ...copia[idx],
                          pregunta_indagacion: e.target.value,
                        };
                        onActualizarGuion({
                          ...guion,
                          analisis: {
                            ...guion.analisis,
                            bisagras_advocacy_inquiry: copia,
                          },
                        });
                      }}
                      className="mt-1 w-full px-3 py-2 text-sm font-normal bg-white border border-[#D7E5E9] rounded-lg"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          {/* Puntos ciegos */}
          {guion.analisis.preguntas_puntos_ciegos.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-[#0E323B]">
                Preguntas sobre puntos ciegos
              </h3>
              {guion.analisis.preguntas_puntos_ciegos.map((pc, idx) => (
                <div key={`${pc.ref}-${idx}`} className="space-y-1">
                  <label className="block text-xs font-mono font-semibold text-[#42646D]">
                    Punto ciego {pc.ref}
                  </label>
                  <textarea
                    rows={2}
                    value={pc.pregunta}
                    onChange={(e) => {
                      const copia = [...guion.analisis.preguntas_puntos_ciegos];
                      copia[idx] = { ...copia[idx], pregunta: e.target.value };
                      onActualizarGuion({
                        ...guion,
                        analisis: {
                          ...guion.analisis,
                          preguntas_puntos_ciegos: copia,
                        },
                      });
                    }}
                    className="w-full px-3 py-2 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg focus:bg-white"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Autocrítica de más */}
          {guion.analisis.reconocimiento_autocritica && (
            <div className="space-y-1.5">
              <label
                htmlFor="pearls-autocritica"
                className="block text-xs font-bold text-[#0E323B]"
              >
                Reconocimiento ante autocrítica de más
              </label>
              <textarea
                id="pearls-autocritica"
                rows={2}
                value={guion.analisis.reconocimiento_autocritica}
                onChange={(e) =>
                  onActualizarGuion({
                    ...guion,
                    analisis: {
                      ...guion.analisis,
                      reconocimiento_autocritica: e.target.value,
                    },
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg focus:bg-white"
              />
            </div>
          )}
        </section>

        {/* 4. Aplicación (3 min) */}
        <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-[#0E323B]">
              4. Aplicación a la guardia real
            </h2>
            <span className="font-mono text-xs text-[#42646D] tabular-nums">
              3 min
            </span>
          </div>

          <div className="space-y-3">
            {[0, 1].map((idx) => (
              <div key={idx} className="space-y-1">
                <label className="block text-xs font-semibold text-[#42646D]">
                  Pregunta de transferencia {idx + 1}
                </label>
                <textarea
                  rows={2}
                  value={guion.aplicacion[idx] ?? ''}
                  onChange={(e) => {
                    const next: [string, string] = [
                      guion.aplicacion[0] ?? '',
                      guion.aplicacion[1] ?? '',
                    ];
                    next[idx] = e.target.value;
                    onActualizarGuion({ ...guion, aplicacion: next });
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg focus:bg-white"
                />
              </div>
            ))}
          </div>
        </section>

        {/* 5. Mensajes para llevarse */}
        <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#0E323B]">
              5. Mensajes para llevarse (2–3 frases del JSON clínico)
            </h2>
            <p className="text-xs text-[#42646D] mt-0.5">
              Cada mensaje procede de un campo texto, explicacion o motivo del escenario sin contenido clínico inventado.
            </p>
          </div>

          <div className="space-y-3">
            {guion.mensajes_clave.map((msg, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-[#42646D]">
                  <span className="font-semibold text-[#2EA1B1]">
                    Origen JSON: {msg.origen_ref} · {msg.origen_campo}
                  </span>
                </div>
                <textarea
                  rows={2}
                  aria-label={`Mensaje para llevarse ${idx + 1}`}
                  value={msg.frase}
                  onChange={(e) => {
                    const copia = [...guion.mensajes_clave];
                    copia[idx] = { ...copia[idx], frase: e.target.value };
                    onActualizarGuion({ ...guion, mensajes_clave: copia });
                  }}
                  className="w-full px-3.5 py-2 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg focus:bg-white"
                />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
