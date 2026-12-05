import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  EyeOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EscenarioSimulacion,
  Evidencia,
  MarcadorTutor,
  ResultadoMotor,
  SegmentoTranscripcion,
  TipoEvidencia,
} from '../types';
import {
  citaExisteEnTranscripcion,
  formatearMinuto,
} from '../engine/debriefEngine';
import { FlightTimeline } from './FlightTimeline';

interface RevisarViewProps {
  escenario: EscenarioSimulacion;
  transcripcion: SegmentoTranscripcion[];
  marcadores: MarcadorTutor[];
  evidencias: Evidencia[];
  onActualizarEvidencias: (evs: Evidencia[]) => void;
  resultado: ResultadoMotor;
  audioUrl: string | null;
  onBorrarAudio: () => Promise<void>;
  onContinuarGuion: () => void;
}

export const RevisarView: React.FC<RevisarViewProps> = ({
  escenario,
  transcripcion,
  marcadores,
  evidencias,
  onActualizarEvidencias,
  resultado,
  audioUrl,
  onBorrarAudio,
  onContinuarGuion,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const finRepeticionRef = useRef<number | null>(null);

  const [reproduciendo, setReproduciendo] = useState(false);
  const [tiempoActualS, setTiempoActualS] = useState(0);
  const [etiquetaRepeticion, setEtiquetaRepeticion] = useState<string | null>(null);

  // Formulario para añadir evidencia manual
  const [mostrarFormManual, setMostrarFormManual] = useState(false);
  const [nuevaRef, setNuevaRef] = useState(escenario.hitos[0]?.id ?? 'H1');
  const [nuevoTipo, setNuevoTipo] = useState<TipoEvidencia>('cumple');
  const [nuevoTiempo, setNuevoTiempo] = useState(60);
  const [nuevaCita, setNuevaCita] = useState('');
  const [errorCitaManual, setErrorCitaManual] = useState<string | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setTiempoActualS(audio.currentTime);
      if (
        finRepeticionRef.current !== null &&
        audio.currentTime >= finRepeticionRef.current
      ) {
        audio.pause();
        finRepeticionRef.current = null;
        setReproduciendo(false);
        setEtiquetaRepeticion(null);
      }
    };

    const onPlay = () => setReproduciendo(true);
    const onPause = () => setReproduciendo(false);
    const onEnded = () => {
      setReproduciendo(false);
      finRepeticionRef.current = null;
      setEtiquetaRepeticion(null);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [audioUrl]);

  const reproducirEn = (segundo: number) => {
    setTiempoActualS(segundo);
    setEtiquetaRepeticion(null);
    finRepeticionRef.current = null;
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    audio.currentTime = Math.max(0, Math.min(segundo, resultado.duracion_s));
    audio.play().catch(() => {});
  };

  const repetirJugada = (ref: string, tiempoRefS: number) => {
    const desde = Math.max(0, tiempoRefS - 10);
    const hasta = Math.min(resultado.duracion_s, tiempoRefS + 10);
    setTiempoActualS(desde);
    setEtiquetaRepeticion(
      `Repetición ${ref} · ${formatearMinuto(desde)} – ${formatearMinuto(hasta)}`,
    );
    finRepeticionRef.current = hasta;

    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    audio.currentTime = desde;
    audio.play().catch(() => {});
  };

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const actualizarEvidencia = (idx: number, patch: Partial<Evidencia>) => {
    const copia = [...evidencias];
    copia[idx] = { ...copia[idx], ...patch };
    onActualizarEvidencias(copia);
  };

  const handleAnadirEvidenciaManual = () => {
    setErrorCitaManual(null);
    if (!nuevaCita.trim()) {
      setErrorCitaManual('Escribe o pega la cita literal exacta de la transcripción.');
      return;
    }
    if (!citaExisteEnTranscripcion(nuevaCita, transcripcion)) {
      setErrorCitaManual(
        'Principio de evidencia literal: esa cita no aparece en la transcripción (se compara sin mayúsculas, acentos ni puntuación). Copia un fragmento exacto.',
      );
      return;
    }

    onActualizarEvidencias([
      ...evidencias,
      {
        id: `ev-man-${Date.now()}`,
        ref: nuevaRef,
        t_s: Math.max(0, Number(nuevoTiempo) || 0),
        tipo: nuevoTipo,
        cita: nuevaCita.trim(),
        estado_revision: 'confirmada',
        origen: 'manual',
      },
    ]);
    setNuevaCita('');
    setMostrarFormManual(false);
  };

  const todasRefs = [
    ...escenario.hitos.map((h) => h.id),
    ...escenario.trampas.map((t) => t.id),
    ...escenario.comunicacion.map((c) => c.id),
  ];

  return (
    <div className="space-y-8">
      {/* Cabecera */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#D7E5E9] pb-5">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#2EA1B1]">
            Paso 5 · Revisión determinista de la caja negra ({escenario.id})
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0E323B]">
            Revisar la caja negra
          </h1>
          <p className="mt-2 text-sm text-[#42646D]">
            Confirma, rechaza o reasigna cualquier evidencia. Todos los estados, momentos bisagra, fortaleza y puntos ciegos se recalculan al instante en el navegador.
          </p>
        </div>

        <button
          type="button"
          onClick={onContinuarGuion}
          className="px-5 py-3 text-sm font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Preparar guion PEARLS →
        </button>
      </div>

      {/* Barra de audio integrada con la caja negra */}
      <section className="bg-white border border-[#D7E5E9] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!audioUrl}
            onClick={togglePlayPause}
            aria-label={reproduciendo ? 'Pausar audio' : 'Reproducir audio'}
            className="w-10 h-10 rounded-lg bg-[#2EA1B1] hover:bg-[#227F8C] disabled:opacity-35 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            {reproduciendo ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" />
            )}
          </button>
          <div>
            <p className="text-xs font-semibold text-[#0E323B]">
              {audioUrl ? 'Reproductor sincronizado con la línea de tiempo' : 'Modo sin audio cargado'}
            </p>
            <p className="text-xs font-mono text-[#42646D] tabular-nums">
              {formatearMinuto(tiempoActualS)} / {formatearMinuto(resultado.duracion_s)}
              {etiquetaRepeticion ? ` · ${etiquetaRepeticion}` : ''}
            </p>
          </div>
        </div>

        {audioUrl && (
          <div className="flex items-center gap-3">
            <audio ref={audioRef} src={audioUrl} className="hidden" />
            <button
              type="button"
              onClick={onBorrarAudio}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#991B1B] border border-[#DC2626]/35 hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Borrar audio
            </button>
          </div>
        )}
      </section>

      {/* Pieza central: Línea de tiempo horizontal tipo registrador de vuelo */}
      <FlightTimeline
        resultado={resultado}
        marcadores={marcadores}
        tiempoActualS={tiempoActualS}
        tieneAudio={Boolean(audioUrl)}
        onReproducirEn={reproducirEn}
      />

      {/* Síntesis determinista: Momentos bisagra (naranja #F26B1D) + Fortaleza + Puntos ciegos + Autocrítica */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Momentos bisagra (único uso del naranja caja negra #F26B1D) */}
        <section className="lg:col-span-7 bg-white border border-[#F26B1D]/45 rounded-xl p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-2 border-b border-[#F26B1D]/20 pb-3">
            <div>
              <h2 className="text-base font-bold text-[#F26B1D]">
                Momentos bisagra (Top {resultado.bisagras.length})
              </h2>
              <p className="text-xs text-[#42646D]">
                Calculados por regla determinista (estado/trampa + marcador duda/bloqueo ≤60 s + silencio solapado).
              </p>
            </div>
          </div>

          {resultado.bisagras.length === 0 ? (
            <p className="text-sm text-[#42646D] py-4">
              No hay momentos bisagra detectados con las evidencias actuales.
            </p>
          ) : (
            <div className="divide-y divide-[#F5DFD0]">
              {resultado.bisagras.map((b, idx) => (
                <article key={b.ref} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#F26B1D] tabular-nums">
                        #{idx + 1} · {b.ref}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="font-semibold text-[#0E323B] capitalize">
                        {b.estado}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="font-mono text-[#42646D] tabular-nums">
                        min {formatearMinuto(b.tiempo_ref_s)}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="font-mono font-semibold text-[#F26B1D] tabular-nums">
                        {b.puntuacion} pts ({b.desglose.base} base
                        {b.desglose.marcador > 0 ? ` +${b.desglose.marcador} marc.` : ''}
                        {b.desglose.silencio > 0 ? ` +${b.desglose.silencio} sil.` : ''})
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!audioUrl}
                      onClick={() => repetirJugada(b.ref, b.tiempo_ref_s)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F26B1D] bg-[#FFF4EC] hover:bg-[#FFE6D4] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Repetir jugada (±10 s)
                    </button>
                  </div>

                  <p className="text-sm font-medium text-[#0E323B]">
                    {b.texto_clinico}
                  </p>

                  {b.cita_principal && (
                    <blockquote className="text-xs italic text-[#0E323B] bg-[#FFF4EC]/60 px-3 py-2 rounded-lg">
                      «{b.cita_principal}»
                    </blockquote>
                  )}

                  <p className="text-xs text-[#42646D] leading-relaxed">
                    {b.explicacion_o_motivo}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Columna derecha: Fortaleza + Puntos ciegos + Autocrítica de más */}
        <div className="lg:col-span-5 space-y-5">
          {/* Fortaleza */}
          <section className="bg-white border border-[#D7E5E9] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0E323B] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#2EA1B1]" />
                Fortaleza principal
              </h2>
              {resultado.fortaleza && (
                <button
                  type="button"
                  disabled={!audioUrl}
                  onClick={() =>
                    repetirJugada(
                      resultado.fortaleza!.ref,
                      resultado.fortaleza!.tiempo_ref_s,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#2EA1B1] bg-[#EBF7F8] hover:bg-[#D8F0F2] disabled:opacity-40 rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Repetir (±10 s)
                </button>
              )}
            </div>

            {resultado.fortaleza ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#42646D]">
                  <span className="font-mono font-bold text-[#2EA1B1]">
                    {resultado.fortaleza.ref}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    min {formatearMinuto(resultado.fortaleza.tiempo_ref_s)}
                  </span>
                  {resultado.fortaleza.con_marcador_bien_hecho && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#0E323B]">
                        con marcador Bien hecho ≤60 s
                      </span>
                    </>
                  )}
                </div>
                <p className="text-sm font-medium text-[#0E323B]">
                  {resultado.fortaleza.texto_clinico}
                </p>
                {resultado.fortaleza.cita_principal && (
                  <p className="text-xs italic text-[#42646D]">
                    «{resultado.fortaleza.cita_principal}»
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#42646D]">
                Aún no hay ningún hito en estado «hecho».
              </p>
            )}
          </section>

          {/* Puntos ciegos */}
          <section className="bg-white border border-[#D7E5E9] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#0E323B] flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-[#42646D]" />
              Puntos ciegos ({resultado.puntos_ciegos.length})
            </h2>
            <p className="text-xs text-[#42646D]">
              Candidatos a bisagra que el residente no mencionó en el espejo.
            </p>
            {resultado.puntos_ciegos.length === 0 ? (
              <p className="text-xs text-[#42646D]">
                El residente mencionó todos los candidatos a bisagra en su reflexión.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8F0F2]">
                {resultado.puntos_ciegos.map((pc) => (
                  <li key={pc.ref} className="py-2 text-xs space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#0E323B]">
                        {pc.ref}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="font-mono text-[#42646D] tabular-nums">
                        min {formatearMinuto(pc.tiempo_ref_s)}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="text-[#42646D]">{pc.estado}</span>
                    </div>
                    <p className="text-[#42646D]">{pc.texto_clinico}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Autocrítica de más */}
          <section className="bg-white border border-[#D7E5E9] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#0E323B]">
              Autocrítica de más ({resultado.autocritica_de_mas.length})
            </h2>
            <p className="text-xs text-[#42646D]">
              Hitos valorados como negativos en el espejo cuyo estado real es «hecho».
            </p>
            {resultado.autocritica_de_mas.length === 0 ? (
              <p className="text-xs text-[#42646D]">
                No se detecta autocrítica de más.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8F0F2]">
                {resultado.autocritica_de_mas.map((ac) => (
                  <li key={ac.ref} className="py-2 text-xs space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#2EA1B1]">
                        {ac.ref}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="font-mono text-[#42646D] tabular-nums">
                        min {formatearMinuto(ac.tiempo_ref_s)}
                      </span>
                    </div>
                    <p className="text-[#0E323B]">{ac.texto_clinico}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Tabla de hitos (resumen de estado) */}
      <section className="bg-white border border-[#D7E5E9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D7E5E9] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0E323B]">
              Tabla de hitos y trampas del escenario
            </h2>
            <p className="text-xs text-[#42646D]">
              Estados calculados automáticamente a partir de las evidencias confirmadas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorCitaManual(null);
              setMostrarFormManual((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0E323B] bg-[#F6F9FA] border border-[#D7E5E9] hover:border-[#2EA1B1] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#2EA1B1]" />
            Añadir evidencia manual
          </button>
        </div>

        {/* Formulario desplegable de nueva evidencia manual */}
        {mostrarFormManual && (
          <div className="px-6 py-4 bg-[#F6F9FA] border-b border-[#D7E5E9] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0E323B] mb-1">
                  Elemento (H / T / C)
                </label>
                <select
                  value={nuevaRef}
                  onChange={(e) => setNuevaRef(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D7E5E9] rounded-lg"
                >
                  {todasRefs.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0E323B] mb-1">
                  Tipo de evidencia
                </label>
                <select
                  value={nuevoTipo}
                  onChange={(e) => setNuevoTipo(e.target.value as TipoEvidencia)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D7E5E9] rounded-lg"
                >
                  <option value="cumple">cumple</option>
                  <option value="parcial">parcial</option>
                  <option value="contradice">contradice</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0E323B] mb-1">
                  Segundo (t_s)
                </label>
                <input
                  type="number"
                  min={0}
                  value={nuevoTiempo}
                  onChange={(e) => setNuevoTiempo(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-[#D7E5E9] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0E323B] mb-1">
                Cita literal exacta de la transcripción
              </label>
              <input
                type="text"
                value={nuevaCita}
                onChange={(e) => {
                  setNuevaCita(e.target.value);
                  setErrorCitaManual(null);
                }}
                placeholder="Copia una frase literal dicha en la transcripción..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#D7E5E9] rounded-lg"
              />
            </div>

            {errorCitaManual && (
              <p role="alert" className="text-xs font-medium text-[#9A3412]">
                {errorCitaManual}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMostrarFormManual(false)}
                className="px-3 py-1.5 text-xs font-medium text-[#42646D] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleAnadirEvidenciaManual}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg cursor-pointer"
              >
                Validar y añadir
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FBFC] text-[#42646D] border-b border-[#E8F0F2]">
                <th className="py-3 px-4 font-semibold w-20">ID</th>
                <th className="py-3 px-4 font-semibold w-28">Ventana</th>
                <th className="py-3 px-4 font-semibold">Descripción clínica (JSON)</th>
                <th className="py-3 px-4 font-semibold w-36">Estado</th>
                <th className="py-3 px-4 font-semibold w-24 text-right">Ref.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F0F2]">
              {resultado.hitos.map((hr) => (
                <tr key={hr.hito.id} className="hover:bg-[#FAFCFD]">
                  <td className="py-3 px-4 font-mono font-bold text-[#0E323B]">
                    {hr.hito.id}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#42646D]">
                    {hr.hito.ventana_min[0]}–{hr.hito.ventana_min[1]} min
                  </td>
                  <td className="py-3 px-4 text-[#0E323B] leading-snug">
                    <p className="font-medium">{hr.hito.texto}</p>
                    {hr.evidencias[0] && (
                      <p className="mt-1 italic text-[#42646D]">
                        «{hr.evidencias[0].cita}»
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 font-semibold">
                    <span
                      className={
                        hr.estado === 'hecho'
                          ? 'text-[#15803D]'
                          : hr.estado === 'contradice'
                            ? 'text-[#B91C1C]'
                            : hr.estado === 'tarde' || hr.estado === 'parcial'
                              ? 'text-[#B45309]'
                              : 'text-[#475569]'
                      }
                    >
                      {hr.estado}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-right text-[#42646D]">
                    {formatearMinuto(hr.tiempo_ref_s)}
                  </td>
                </tr>
              ))}
              {resultado.trampas.map((tr) => (
                <tr key={tr.trampa.id} className="hover:bg-[#FAFCFD] bg-[#FFFDFB]">
                  <td className="py-3 px-4 font-mono font-bold text-[#B45309]">
                    {tr.trampa.id}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#42646D]">Trampa</td>
                  <td className="py-3 px-4 text-[#0E323B] leading-snug">
                    <p className="font-medium">{tr.trampa.texto}</p>
                    {tr.evidencias[0] && (
                      <p className="mt-1 italic text-[#42646D]">
                        «{tr.evidencias[0].cita}»
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 font-semibold">
                    <span
                      className={
                        tr.detectada ? 'text-[#F26B1D]' : 'text-[#475569]'
                      }
                    >
                      {tr.detectada ? 'detectada' : 'no detectada'}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-right text-[#42646D]">
                    {tr.tiempo_ref_s !== null
                      ? formatearMinuto(tr.tiempo_ref_s)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Revisión detallada de evidencias: Confirmar, Rechazar o Reasignar */}
      <section className="bg-white border border-[#D7E5E9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D7E5E9]">
          <h2 className="text-base font-bold text-[#0E323B]">
            Revisión de evidencias literales ({evidencias.length})
          </h2>
          <p className="text-xs text-[#42646D]">
            Cada cambio en confirmación, rechazo o reasignación recalcula de inmediato la línea de tiempo y los momentos bisagra.
          </p>
        </div>

        {evidencias.length === 0 ? (
          <p className="p-6 text-xs text-[#42646D]">
            No hay evidencias registradas todavía. Puedes ejecutar Gemini en «Procesar» o añadirlas manualmente arriba.
          </p>
        ) : (
          <div className="divide-y divide-[#E8F0F2]">
            {evidencias.map((ev, idx) => {
              const rechazada = ev.estado_revision === 'rechazada';
              const confirmada = ev.estado_revision === 'confirmada';
              const citaValida = citaExisteEnTranscripcion(ev.cita, transcripcion);

              return (
                <div
                  key={ev.id ?? `${ev.ref}-${ev.t_s}-${idx}`}
                  className={`px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    rechazada ? 'opacity-55 bg-[#F8FAFB]' : ''
                  }`}
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => reproducirEn(ev.t_s)}
                        className="font-mono font-semibold text-[#2EA1B1] hover:underline tabular-nums cursor-pointer"
                      >
                        {formatearMinuto(ev.t_s)}
                      </button>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="font-mono font-bold text-[#0E323B]">
                        {ev.ref}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="font-medium text-[#42646D]">
                        {ev.tipo}
                      </span>
                      {!citaValida && (
                        <>
                          <span aria-hidden="true" className="text-[#94A3B8]">
                            ·
                          </span>
                          <span className="font-semibold text-[#B91C1C]">
                            Descartada (cita no encontrada en transcripción)
                          </span>
                        </>
                      )}
                      {rechazada && (
                        <>
                          <span aria-hidden="true" className="text-[#94A3B8]">
                            ·
                          </span>
                          <span className="font-semibold text-[#64748B]">
                            Rechazada por el tutor
                          </span>
                        </>
                      )}
                      {confirmada && (
                        <>
                          <span aria-hidden="true" className="text-[#94A3B8]">
                            ·
                          </span>
                          <span className="font-semibold text-[#15803D]">
                            Confirmada
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-[#0E323B] italic">«{ev.cita}»</p>
                  </div>

                  {/* Controles de reasignación + confirmar/rechazar */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Reasignar elemento de evidencia ${idx + 1}`}
                      value={ev.ref}
                      onChange={(e) =>
                        actualizarEvidencia(idx, { ref: e.target.value })
                      }
                      className="px-2.5 py-1.5 text-xs font-mono border border-[#D7E5E9] rounded-md bg-white text-[#0E323B]"
                    >
                      {todasRefs.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Reasignar tipo de evidencia ${idx + 1}`}
                      value={ev.tipo}
                      onChange={(e) =>
                        actualizarEvidencia(idx, {
                          tipo: e.target.value as TipoEvidencia,
                        })
                      }
                      className="px-2.5 py-1.5 text-xs border border-[#D7E5E9] rounded-md bg-white text-[#0E323B]"
                    >
                      <option value="cumple">cumple</option>
                      <option value="parcial">parcial</option>
                      <option value="contradice">contradice</option>
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        actualizarEvidencia(idx, { estado_revision: 'confirmada' })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                        confirmada
                          ? 'bg-[#2EA1B1] text-white border-[#2EA1B1]'
                          : 'bg-white text-[#0E323B] border-[#D7E5E9] hover:border-[#2EA1B1]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      Confirmar
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        actualizarEvidencia(idx, {
                          estado_revision: rechazada ? 'pendiente' : 'rechazada',
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                        rechazada
                          ? 'bg-[#0E323B] text-white border-[#0E323B]'
                          : 'bg-white text-[#9A3412] border-[#D7E5E9] hover:border-[#DC2626]'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                      {rechazada ? 'Restaurar' : 'Rechazar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Aviso de evidencias descartadas automáticamente por el principio de cita literal */}
      {resultado.evidencias_descartadas.length > 0 && (
        <section className="bg-[#FFF4EC] border border-[#F26B1D]/35 rounded-xl p-5 space-y-2">
          <h3 className="text-xs font-bold text-[#9A3412] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Evidencias descartadas por verificación literal ({resultado.evidencias_descartadas.length})
          </h3>
          <ul className="space-y-1 text-xs text-[#7C2D12]">
            {resultado.evidencias_descartadas.map((d, idx) => (
              <li key={idx}>
                <span className="font-mono font-semibold">{d.evidencia.ref}</span>: «{d.evidencia.cita}» — {d.razon}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
