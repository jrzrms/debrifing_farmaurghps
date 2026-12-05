import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  HelpCircle,
  Mic,
  OctagonAlert,
  RefreshCw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  EscenarioSimulacion,
  MarcadorTutor,
  SegmentoTranscripcion,
  TipoMarcador,
} from '../types';
import { formatearMinuto } from '../engine/debriefEngine';
import { parsearTranscripcionManual } from '../utils/transcriptParser';

const MAX_DURACION_S = 60 * 60; // 60 minutos

interface GrabarViewProps {
  escenario: EscenarioSimulacion;
  consentimiento: boolean;
  onCambiarConsentimiento: (val: boolean) => void;
  marcadores: MarcadorTutor[];
  onAnadirMarcador: (m: MarcadorTutor) => void;
  onEliminarMarcador: (index: number) => void;
  audioUrl: string | null;
  audioNombre: string | null;
  audioTamanoBytes: number;
  duracionS: number;
  onGuardarAudio: (blob: Blob, nombre: string, duracion: number) => Promise<void>;
  onBorrarAudio: () => Promise<void>;
  onImportarSinAudio: (segmentos: SegmentoTranscripcion[], duracion: number) => void;
  onContinuarEspejo: () => void;
}

const ETIQUETAS_MARCADOR: Record<TipoMarcador, { label: string; desc: string }> = {
  bien_hecho: { label: 'Bien hecho', desc: 'Práctica segura o anticipación destacable' },
  duda: { label: 'Duda', desc: 'Vacilación o consulta incierta' },
  bloqueo: { label: 'Bloqueo', desc: 'Pausa crítica o sobrecarga cognitiva' },
  bucle_cerrado: { label: 'Bucle cerrado', desc: 'Confirmación verbal de fármaco/dosis' },
};

const PLANTILLA_SIN_AUDIO = `[00:12] Equipo: Prealerta del 112: varón de 75 kilos tras accidente de moto, hipotenso 80/50.
[00:25] Residente: Recibido, 75 kilos estimados. ¿Sabemos si tiene alergias o toma anticoagulantes?
[01:15] Equipo: Sin alergias ni anticoagulantes. Entra en box con sangrado activo. ¿Preparamos el tranexámico?
[01:28] Residente: Sí, cargo un gramo de ácido tranexámico en cien de fisiológico para pasarlo en diez minutos.`;

export const GrabarView: React.FC<GrabarViewProps> = ({
  escenario,
  consentimiento,
  onCambiarConsentimiento,
  marcadores,
  onAnadirMarcador,
  onEliminarMarcador,
  audioUrl,
  audioNombre,
  audioTamanoBytes,
  duracionS,
  onGuardarAudio,
  onBorrarAudio,
  onImportarSinAudio,
  onContinuarEspejo,
}) => {
  const [modo, setModo] = useState<'grabar' | 'subir' | 'sin_audio'>('grabar');
  const [grabando, setGrabando] = useState(false);
  const [segundosTranscurridos, setSegundosTranscurridos] = useState(0);
  const [nivelMicro, setNivelMicro] = useState(0);
  const [errorGrabacion, setErrorGrabacion] = useState<string | null>(null);
  const [textoManual, setTextoManual] = useState('');
  const [avisoManual, setAvisoManual] = useState<string | null>(null);
  const [feedbackMarcador, setFeedbackMarcador] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const inicioTimestampRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const animRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const limpiarRecursosGrabacion = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (animRef.current !== null) {
      window.cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setNivelMicro(0);
  };

  useEffect(() => {
    return () => {
      limpiarRecursosGrabacion();
    };
  }, []);

  const detenerGrabacion = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setGrabando(false);
    limpiarRecursosGrabacion();
  };

  const iniciarGrabacion = async () => {
    setErrorGrabacion(null);
    if (!consentimiento) {
      setErrorGrabacion(
        'Antes de grabar debes marcar la casilla de consentimiento del residente.',
      );
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorGrabacion(
        'Este navegador no permite grabación de micrófono. Puedes usar «Subir audio» o «Sin audio».',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimePreferido = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimePreferido
        ? new MediaRecorder(stream, { mimeType: mimePreferido })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const elapsed = Math.max(
          1,
          Math.round((Date.now() - inicioTimestampRef.current) / 1000),
        );
        const blob = new Blob(chunksRef.current, {
          type: mimePreferido || recorder.mimeType || 'audio/webm',
        });
        await onGuardarAudio(
          blob,
          `simulacion_${escenario.id}_${new Date().toISOString().slice(0, 10)}.webm`,
          elapsed,
        );
      };

      // Analizador de nivel de micrófono
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const actualizarNivel = () => {
          analyser.getByteTimeDomainData(dataArray);
          let suma = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const v = (dataArray[i] - 128) / 128;
            suma += v * v;
          }
          const rms = Math.sqrt(suma / dataArray.length);
          setNivelMicro(Math.min(100, Math.round(rms * 320)));
          animRef.current = window.requestAnimationFrame(actualizarNivel);
        };
        actualizarNivel();
      }

      mediaRecorderRef.current = recorder;
      inicioTimestampRef.current = Date.now();
      setSegundosTranscurridos(0);
      setGrabando(true);
      recorder.start(1000);

      timerRef.current = window.setInterval(() => {
        const seg = Math.floor((Date.now() - inicioTimestampRef.current) / 1000);
        setSegundosTranscurridos(seg);
        if (seg >= MAX_DURACION_S) {
          detenerGrabacion();
        }
      }, 250);
    } catch {
      setErrorGrabacion(
        'No se pudo acceder al micrófono. Revisa los permisos del navegador o sube un archivo de audio.',
      );
      limpiarRecursosGrabacion();
    }
  };

  const registrarMarcador = (tipo: TipoMarcador) => {
    const t_s = grabando ? segundosTranscurridos : Math.round(duracionS || 0);
    onAnadirMarcador({
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      t_s,
      tipo,
    });
    setFeedbackMarcador(`${ETIQUETAS_MARCADOR[tipo].label} registrado en ${formatearMinuto(t_s)}`);
    window.setTimeout(() => setFeedbackMarcador(null), 2200);
  };

  const handleSubirArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorGrabacion(null);

    const urlTemp = URL.createObjectURL(file);
    const dur = await new Promise<number>((resolve) => {
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        const d = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 300;
        URL.revokeObjectURL(urlTemp);
        resolve(d);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(urlTemp);
        resolve(300);
      };
      audio.src = urlTemp;
    });

    await onGuardarAudio(file, file.name, dur);
  };

  const handleImportarManual = () => {
    setAvisoManual(null);
    const segs = parsearTranscripcionManual(textoManual);
    if (segs.length === 0) {
      setAvisoManual(
        'No se detectaron líneas válidas. Usa el formato [mm:ss] Hablante: texto (por ejemplo, [00:25] Residente: ...).',
      );
      return;
    }
    const maxFin = segs.reduce((acc, s) => Math.max(acc, s.fin_s), 60);
    onImportarSinAudio(segs, maxFin);
    setAvisoManual(`Importados ${segs.length} segmentos de transcripción correctamente.`);
  };

  const tamanoMB = (audioTamanoBytes / (1024 * 1024)).toFixed(1);

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#D7E5E9] pb-5">
        <div>
          <p className="text-xs font-medium text-[#2EA1B1]">
            Paso 2 · Registro en box ({escenario.titulo})
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0E323B]">
            Grabar simulación y marcar momentos
          </h1>
        </div>

        {/* Selector de modo */}
        <div
          role="tablist"
          aria-label="Fuente de registro"
          className="inline-flex p-1 bg-[#EBF1F3] rounded-lg self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'grabar'}
            onClick={() => setModo('grabar')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              modo === 'grabar'
                ? 'bg-white text-[#0E323B] shadow-xs'
                : 'text-[#42646D] hover:text-[#0E323B]'
            }`}
          >
            Grabar audio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'subir'}
            onClick={() => setModo('subir')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              modo === 'subir'
                ? 'bg-white text-[#0E323B] shadow-xs'
                : 'text-[#42646D] hover:text-[#0E323B]'
            }`}
          >
            Subir audio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'sin_audio'}
            onClick={() => setModo('sin_audio')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              modo === 'sin_audio'
                ? 'bg-white text-[#0E323B] shadow-xs'
                : 'text-[#42646D] hover:text-[#0E323B]'
            }`}
          >
            Sin audio
          </button>
        </div>
      </div>

      {/* Verificación de consentimiento si faltase */}
      {!consentimiento && (
        <div className="bg-[#FFF4EC] border border-[#F26B1D]/40 rounded-xl p-4 flex items-start gap-3">
          <input
            id="consentimiento-inline"
            type="checkbox"
            checked={consentimiento}
            onChange={(e) => onCambiarConsentimiento(e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded border-[#9CB8C0] text-[#2EA1B1] focus:ring-[#2EA1B1] cursor-pointer"
          />
          <label
            htmlFor="consentimiento-inline"
            className="text-sm font-medium text-[#0E323B] cursor-pointer"
          >
            El residente ha dado su consentimiento para grabar esta simulación (obligatorio antes de iniciar la grabación)
          </label>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Panel principal de captura */}
        <div className="lg:col-span-7 space-y-6">
          {modo === 'grabar' && (
            <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-6">
              {/* Cronómetro y botón grande de grabación */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                <div>
                  <p className="text-xs font-medium text-[#42646D]">
                    Cronómetro de grabación (máx. 60:00)
                  </p>
                  <p
                    className="mt-1 text-4xl sm:text-5xl font-mono font-semibold tabular-nums text-[#0E323B]"
                    aria-live="off"
                  >
                    {formatearMinuto(grabando ? segundosTranscurridos : duracionS)}
                  </p>
                </div>

                {!grabando ? (
                  <button
                    type="button"
                    onClick={iniciarGrabacion}
                    className="min-h-[64px] px-7 py-4 inline-flex items-center justify-center gap-3 text-base font-bold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-xl transition-colors cursor-pointer"
                  >
                    <Mic className="w-6 h-6" />
                    Grabar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={detenerGrabacion}
                    className="min-h-[64px] px-7 py-4 inline-flex items-center justify-center gap-3 text-base font-bold text-white bg-[#0E323B] hover:bg-[#194A56] rounded-xl transition-colors cursor-pointer"
                  >
                    <Square className="w-5 h-5 fill-current" />
                    Detener grabación
                  </button>
                )}
              </div>

              {/* Indicador de nivel de micrófono */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#42646D]">
                  <span>Nivel de micrófono</span>
                  <span className="font-mono tabular-nums">
                    {grabando ? `${nivelMicro}%` : 'En espera'}
                  </span>
                </div>
                <div
                  className="h-3 w-full bg-[#EDF3F5] rounded-full overflow-hidden"
                  role="meter"
                  aria-label="Nivel de micrófono"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={nivelMicro}
                >
                  <div
                    className="h-full bg-[#2EA1B1] transition-transform duration-75 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.01, nivelMicro / 100)})` }}
                  />
                </div>
              </div>

              {errorGrabacion && (
                <div
                  role="alert"
                  className="text-xs font-medium text-[#9A3412] bg-[#FFF4EC] border border-[#F26B1D]/40 rounded-lg px-4 py-3"
                >
                  {errorGrabacion}
                </div>
              )}

              {/* Cuatro botones grandes de marcador (>= 64px para uso en móvil) */}
              <div className="pt-4 border-t border-[#E8F0F2] space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#0E323B]">
                    Marcadores del tutor en directo
                  </h2>
                  {feedbackMarcador && (
                    <span className="text-xs font-medium text-[#2EA1B1]">
                      {feedbackMarcador}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => registrarMarcador('bien_hecho')}
                    className="min-h-[76px] px-4 py-3.5 text-left bg-[#EBF7F8] hover:bg-[#D8F0F2] border border-[#2EA1B1]/40 rounded-xl transition-colors flex flex-col justify-between cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm sm:text-base font-bold text-[#0E323B]">
                        Bien hecho
                      </span>
                      <CheckCircle2 className="w-5 h-5 text-[#2EA1B1] shrink-0" />
                    </div>
                    <span className="text-xs text-[#42646D]">
                      Anticipación o práctica segura
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => registrarMarcador('duda')}
                    className="min-h-[76px] px-4 py-3.5 text-left bg-[#FEFCE8] hover:bg-[#FEF9C3] border border-[#CA8A04]/40 rounded-xl transition-colors flex flex-col justify-between cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm sm:text-base font-bold text-[#0E323B]">
                        Duda
                      </span>
                      <HelpCircle className="w-5 h-5 text-[#A16207] shrink-0" />
                    </div>
                    <span className="text-xs text-[#42646D]">
                      Vacilación o consulta incierta
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => registrarMarcador('bloqueo')}
                    className="min-h-[76px] px-4 py-3.5 text-left bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#DC2626]/35 rounded-xl transition-colors flex flex-col justify-between cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm sm:text-base font-bold text-[#0E323B]">
                        Bloqueo
                      </span>
                      <OctagonAlert className="w-5 h-5 text-[#B91C1C] shrink-0" />
                    </div>
                    <span className="text-xs text-[#42646D]">
                      Pausa crítica o saturación
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => registrarMarcador('bucle_cerrado')}
                    className="min-h-[76px] px-4 py-3.5 text-left bg-[#F3F6F8] hover:bg-[#E5EEF1] border border-[#94B0B8] rounded-xl transition-colors flex flex-col justify-between cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm sm:text-base font-bold text-[#0E323B]">
                        Bucle cerrado
                      </span>
                      <RefreshCw className="w-5 h-5 text-[#0E323B] shrink-0" />
                    </div>
                    <span className="text-xs text-[#42646D]">
                      Confirmación verbal explícita
                    </span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {modo === 'subir' && (
            <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[#0E323B]">
                  Subir archivo de audio de la simulación
                </h2>
                <p className="mt-1 text-sm text-[#42646D]">
                  Admite formatos mp3, m4a, wav y webm. Los archivos largos (&gt;12 MB) se suben mediante la API de archivos de Gemini al pulsar «Procesar».
                </p>
              </div>

              <label className="flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-[#B7CFD6] hover:border-[#2EA1B1] rounded-xl bg-[#F6F9FA] cursor-pointer transition-colors">
                <Upload className="w-8 h-8 text-[#2EA1B1]" />
                <span className="text-sm font-semibold text-[#0E323B]">
                  Seleccionar archivo de audio
                </span>
                <span className="text-xs text-[#42646D]">
                  mp3 · m4a · wav · webm (hasta 60 min)
                </span>
                <input
                  type="file"
                  accept=".mp3,.m4a,.wav,.webm,audio/*"
                  onChange={handleSubirArchivo}
                  className="sr-only"
                />
              </label>
            </section>
          )}

          {modo === 'sin_audio' && (
            <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#0E323B] flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#2EA1B1]" />
                    Trabajar sin audio
                  </h2>
                  <p className="mt-1 text-xs text-[#42646D]">
                    Pega una transcripción en formato <span className="font-mono">[mm:ss] Hablante: texto</span> o el informe copiado desde las herramientas de Box Cero.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTextoManual(PLANTILLA_SIN_AUDIO)}
                  className="text-xs font-semibold text-[#2EA1B1] hover:underline cursor-pointer"
                >
                  Insertar formato de ejemplo
                </button>
              </div>

              <textarea
                rows={9}
                value={textoManual}
                onChange={(e) => setTextoManual(e.target.value)}
                placeholder="[00:15] Equipo: Prealerta del 112...&#10;[00:28] Residente: Confirmo peso estimado y pregunto alergias..."
                aria-label="Transcripción o informe Box Cero"
                className="w-full font-mono text-xs p-3.5 bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1]"
              />

              {avisoManual && (
                <p className="text-xs font-medium text-[#0E323B] bg-[#EBF7F8] px-3.5 py-2.5 rounded-lg">
                  {avisoManual}
                </p>
              )}

              <button
                type="button"
                onClick={handleImportarManual}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors cursor-pointer"
              >
                Importar transcripción
              </button>
            </section>
          )}

          {/* Audio almacenado localmente en IndexedDB */}
          {audioUrl && (
            <section className="bg-white border border-[#D7E5E9] rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#0E323B]">
                    Audio guardado solo en este navegador (IndexedDB)
                  </p>
                  <p className="text-xs text-[#42646D] font-mono tabular-nums">
                    {audioNombre ?? 'grabacion.webm'} · {formatearMinuto(duracionS)} · {tamanoMB} MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onBorrarAudio}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#991B1B] border border-[#DC2626]/35 hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Borrar audio
                </button>
              </div>
              <audio controls src={audioUrl} className="w-full h-10" />
            </section>
          )}
        </div>

        {/* Columna derecha: Lista de marcadores registrados + paso siguiente */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0E323B]">
                Marcadores registrados
              </h2>
              <span className="font-mono text-xs text-[#42646D] tabular-nums">
                {marcadores.length}
              </span>
            </div>

            {marcadores.length === 0 ? (
              <p className="text-sm text-[#42646D] py-6 text-center border border-dashed border-[#D7E5E9] rounded-lg">
                Pulsa cualquiera de los cuatro botones grandes durante la simulación para registrar marcas de tiempo.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8F0F2] max-h-80 overflow-y-auto">
                {marcadores.map((m, idx) => (
                  <li
                    key={m.id ?? `${m.t_s}-${idx}`}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-[#2EA1B1] tabular-nums">
                        {formatearMinuto(m.t_s)}
                      </span>
                      <span className="font-medium text-[#0E323B]">
                        {ETIQUETAS_MARCADOR[m.tipo].label}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Eliminar marcador ${ETIQUETAS_MARCADOR[m.tipo].label} en ${formatearMinuto(m.t_s)}`}
                      onClick={() => onEliminarMarcador(idx)}
                      className="p-1 text-[#42646D] hover:text-[#9A3412] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="pt-4 border-t border-[#E8F0F2]">
              <button
                type="button"
                onClick={onContinuarEspejo}
                className="w-full px-5 py-3 text-sm font-semibold text-white bg-[#0E323B] hover:bg-[#194A56] rounded-lg transition-colors cursor-pointer"
              >
                Continuar a Espejo del residente →
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
