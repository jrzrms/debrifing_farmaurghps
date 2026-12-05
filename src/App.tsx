import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import lineasData from './data/lineas_esperadas.json';
import pruebaS1Data from './data/prueba_S1.json';
import type {
  AutoevaluacionResidente,
  CierreDebriefing,
  EscenarioSimulacion,
  Evidencia,
  GuionPEARLS,
  InformePruebaAceptacion,
  LineasEsperadasData,
  MapaEspejoItem,
  MarcadorTutor,
  PasoPantalla,
  PruebaAceptacionFixture,
  ResumenGuardado,
  SegmentoTranscripcion,
} from './types';
import {
  construirCierreDeterminista,
  construirGuionPEARLSDeterminista,
  ejecutarPruebaAceptacion,
  ENLACE_PASAPORTE_BOX_CERO,
  evaluarMotorDebriefing,
} from './engine/debriefEngine';
import {
  borrarAudioLocal,
  cargarAudioLocal,
  guardarAudioLocal,
} from './utils/audioStorage';
import { generarAudioDemoWav } from './utils/demoAudio';
import { PrepararView } from './components/PrepararView';
import { GrabarView } from './components/GrabarView';
import { EspejoView } from './components/EspejoView';
import { ProcesarView, type ProgresoGemini } from './components/ProcesarView';
import { RevisarView } from './components/RevisarView';
import { GuionView } from './components/GuionView';
import { CierreView } from './components/CierreView';
import { PruebaAceptacionPanel } from './components/PruebaAceptacionPanel';

const LINEAS_INICIALES = lineasData as LineasEsperadasData;
const FIXTURE_S1 = pruebaS1Data as PruebaAceptacionFixture;
const STORAGE_RESUMENES_KEY = 'caja_negra_resumenes_anonimos_v1';
const STORAGE_ESCENARIOS_EXTRA_KEY = 'caja_negra_escenarios_extra_v1';
const TIMEOUT_GEMINI_MS = 60_000;

const PASOS_NAV: { id: PasoPantalla; num: string; label: string }[] = [
  { id: 'preparar', num: '1', label: 'Preparar' },
  { id: 'grabar', num: '2', label: 'Grabar' },
  { id: 'espejo', num: '3', label: 'Espejo' },
  { id: 'procesar', num: '4', label: 'Procesar' },
  { id: 'revisar', num: '5', label: 'Caja negra' },
  { id: 'guion', num: '6', label: 'Guion' },
  { id: 'cierre', num: '7', label: 'Cierre' },
];

function cargarDesdeLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function fetchConTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number = TIMEOUT_GEMINI_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export default function App() {
  const [escenarios, setEscenarios] = useState<EscenarioSimulacion[]>(() => {
    const extras = cargarDesdeLocalStorage<EscenarioSimulacion[]>(
      STORAGE_ESCENARIOS_EXTRA_KEY,
      [],
    );
    const idsBase = new Set(LINEAS_INICIALES.escenarios.map((e) => e.id));
    const extrasUnicos = extras.filter((e) => !idsBase.has(e.id));
    return [...LINEAS_INICIALES.escenarios, ...extrasUnicos];
  });

  const [escenarioId, setEscenarioId] = useState<string>(
    LINEAS_INICIALES.escenarios[0].id,
  );
  const [paso, setPaso] = useState<PasoPantalla>('preparar');

  // Datos de sesión
  const [iniciales, setIniciales] = useState('');
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [consentimiento, setConsentimiento] = useState(false);
  const [modoDemoActivo, setModoDemoActivo] = useState(false);

  // Audio local (IndexedDB + ObjectURL)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioNombre, setAudioNombre] = useState<string | null>(null);
  const [duracionS, setDuracionS] = useState<number>(0);

  // Datos de simulación
  const [marcadores, setMarcadores] = useState<MarcadorTutor[]>([]);
  const [transcripcion, setTranscripcion] = useState<SegmentoTranscripcion[]>([]);
  const [evidencias, setEvidencias] = useState<Evidencia[]>([]);
  const [autoevaluacion, setAutoevaluacion] = useState<AutoevaluacionResidente>({
    que_fue_bien: '',
    que_cambiarias: '',
    momento_mas_dificil: '',
  });
  const [espejoMapeado, setEspejoMapeado] = useState<MapaEspejoItem[]>([]);

  // Progreso de llamadas Gemini
  const [progresoGemini, setProgresoGemini] = useState<ProgresoGemini>({
    transcripcion: { estado: 'pendiente' },
    evidencias: { estado: 'pendiente' },
    espejo: { estado: 'pendiente' },
  });

  // Guion PEARLS y Cierre (editables)
  const [guionEditado, setGuionEditado] = useState<GuionPEARLS | null>(null);
  const [guionCargando, setGuionCargando] = useState(false);
  const [guionError, setGuionError] = useState<string | null>(null);
  const [cierreEditado, setCierreEditado] = useState<CierreDebriefing | null>(null);

  // Prueba de aceptación S1
  const [informePruebaS1, setInformePruebaS1] =
    useState<InformePruebaAceptacion | null>(null);

  // Resúmenes anónimos guardados
  const [resumenesGuardados, setResumenesGuardados] = useState<ResumenGuardado[]>(
    () => cargarDesdeLocalStorage<ResumenGuardado[]>(STORAGE_RESUMENES_KEY, []),
  );

  const audioUrlRef = useRef<string | null>(null);
  audioUrlRef.current = audioUrl;

  const escenarioActivo = useMemo(
    () => escenarios.find((e) => e.id === escenarioId) ?? escenarios[0],
    [escenarios, escenarioId],
  );

  // Motor determinista reactivo (se recalcula al instante ante cualquier edición del tutor)
  const resultadoMotor = useMemo(
    () =>
      evaluarMotorDebriefing({
        escenario: escenarioActivo,
        transcripcion,
        marcadores_tutor: marcadores,
        evidencias,
        espejo_mapeado: espejoMapeado,
        duracion_s: duracionS > 0 ? duracionS : undefined,
      }),
    [
      escenarioActivo,
      transcripcion,
      marcadores,
      evidencias,
      espejoMapeado,
      duracionS,
    ],
  );

  const guionActivo = useMemo(
    () =>
      guionEditado ??
      construirGuionPEARLSDeterminista(escenarioActivo, resultadoMotor),
    [guionEditado, escenarioActivo, resultadoMotor],
  );

  const cierreActivo = useMemo(
    () =>
      cierreEditado ??
      construirCierreDeterminista(
        escenarioActivo,
        resultadoMotor,
        LINEAS_INICIALES.enlace_pasaporte || ENLACE_PASAPORTE_BOX_CERO,
      ),
    [cierreEditado, escenarioActivo, resultadoMotor],
  );

  // Restaurar audio local de IndexedDB al iniciar si existiera
  useEffect(() => {
    let cancelado = false;
    cargarAudioLocal()
      .then((guardado) => {
        if (cancelado || !guardado) return;
        const url = URL.createObjectURL(guardado.blob);
        setAudioBlob(guardado.blob);
        setAudioUrl(url);
        setAudioNombre(guardado.nombre);
        if (guardado.duracion_s > 0) setDuracionS(guardado.duracion_s);
      })
      .catch(() => {});

    return () => {
      cancelado = true;
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  const actualizarAudioLocal = useCallback(
    async (blob: Blob, nombre: string, duracion: number) => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      const nuevaUrl = URL.createObjectURL(blob);
      setAudioBlob(blob);
      setAudioUrl(nuevaUrl);
      setAudioNombre(nombre);
      setDuracionS(duracion);

      await guardarAudioLocal({
        blob,
        nombre,
        mimeType: blob.type || 'audio/webm',
        duracion_s: duracion,
        guardadoEn: new Date().toISOString(),
      }).catch(() => {});
    },
    [],
  );

  const handleBorrarAudio = useCallback(async () => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setAudioNombre(null);
    await borrarAudioLocal().catch(() => {});
  }, []);

  const handleAnadirEscenarios = (nuevos: EscenarioSimulacion[]) => {
    setEscenarios((prev) => {
      const mapa = new Map(prev.map((e) => [e.id, e]));
      for (const n of nuevos) {
        mapa.set(n.id, n);
      }
      const lista = Array.from(mapa.values());
      const idsBase = new Set(LINEAS_INICIALES.escenarios.map((e) => e.id));
      const extras = lista.filter((e) => !idsBase.has(e.id));
      try {
        window.localStorage.setItem(
          STORAGE_ESCENARIOS_EXTRA_KEY,
          JSON.stringify(extras),
        );
      } catch {
        // Ignorar si almacenamiento lleno
      }
      return lista;
    });
  };

  // Cargar ejemplo de demostración completo (con audio WAV sintético reproducible)
  const handleCargarEjemploDemo = useCallback(async () => {
    const escS1 =
      escenarios.find((e) => e.id === FIXTURE_S1.escenario_id) ?? escenarios[0];
    setEscenarioId(escS1.id);
    setIniciales(FIXTURE_S1.iniciales_residente);
    setFecha(FIXTURE_S1.fecha);
    setConsentimiento(true);
    setDuracionS(FIXTURE_S1.duracion_s);
    setTranscripcion(
      FIXTURE_S1.transcripcion.map((s, i) => ({ ...s, id: `demo-seg-${i + 1}` })),
    );
    setMarcadores(
      FIXTURE_S1.marcadores_tutor.map((m, i) => ({ ...m, id: `demo-m-${i + 1}` })),
    );
    setEvidencias(
      FIXTURE_S1.evidencias.map((e, i) => ({
        ...e,
        id: `demo-ev-${i + 1}`,
        estado_revision: 'confirmada',
        origen: 'prueba',
      })),
    );
    setAutoevaluacion({ ...FIXTURE_S1.autoevaluacion });
    setEspejoMapeado([...FIXTURE_S1.espejo_mapeado]);
    setGuionEditado(null);
    setCierreEditado(null);
    setModoDemoActivo(true);

    // Generar audio sintético para probar la línea de tiempo y repeticiones ±10 s
    const demoWav = generarAudioDemoWav(
      FIXTURE_S1.duracion_s,
      FIXTURE_S1.transcripcion,
    );
    await actualizarAudioLocal(
      demoWav,
      'ejemplo_demo_S1_prealerta_politrauma.wav',
      FIXTURE_S1.duracion_s,
    );
    setPaso('revisar');
  }, [escenarios, actualizarAudioLocal]);

  // Soporte ?autostart=1 para pruebas rápidas
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      handleCargarEjemploDemo();
    }
  }, [handleCargarEjemploDemo]);

  // Botón oculto en el pie: Cargar prueba S1 (sin llamar a Gemini)
  const handleCargarPruebaS1 = () => {
    const escS1 =
      escenarios.find((e) => e.id === FIXTURE_S1.escenario_id) ?? escenarios[0];

    setEscenarioId(escS1.id);
    setIniciales(FIXTURE_S1.iniciales_residente);
    setFecha(FIXTURE_S1.fecha);
    setConsentimiento(true);
    setDuracionS(FIXTURE_S1.duracion_s);
    setTranscripcion(
      FIXTURE_S1.transcripcion.map((s, i) => ({ ...s, id: `s1-seg-${i + 1}` })),
    );
    setMarcadores(
      FIXTURE_S1.marcadores_tutor.map((m, i) => ({ ...m, id: `s1-m-${i + 1}` })),
    );
    setEvidencias(
      FIXTURE_S1.evidencias.map((e, i) => ({
        ...e,
        id: `s1-ev-${i + 1}`,
        estado_revision: 'confirmada',
        origen: 'prueba',
      })),
    );
    setAutoevaluacion({ ...FIXTURE_S1.autoevaluacion });
    setEspejoMapeado([...FIXTURE_S1.espejo_mapeado]);
    setGuionEditado(null);
    setCierreEditado(null);
    setModoDemoActivo(false);

    const informe = ejecutarPruebaAceptacion(FIXTURE_S1, escS1);
    setInformePruebaS1(informe);
  };

  // Llamada Gemini 1: Transcripción de audio
  const ejecutarTranscripcionGemini = async () => {
    if (!audioBlob) return;
    setProgresoGemini((p) => ({
      ...p,
      transcripcion: {
        estado: 'cargando',
        mensaje: 'Enviando audio a Gemini para transcripción literal (máx. 60 s)...',
      },
    }));

    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, audioNombre ?? 'simulacion.webm');

      const resp = await fetchConTimeout('/api/gemini/transcribe', {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Error al transcribir el audio.');
      }

      const segs = Array.isArray(data.segmentos)
        ? (data.segmentos as SegmentoTranscripcion[]).map((s, idx) => ({
            ...s,
            id: `gem-seg-${idx + 1}`,
          }))
        : [];

      setTranscripcion(segs);
      setProgresoGemini((p) => ({
        ...p,
        transcripcion: {
          estado: 'completado',
          mensaje: `Transcripción completada (${segs.length} segmentos). Asigna ahora cada hablante a Residente, Equipo o Tutor.`,
        },
      }));
    } catch (err) {
      const esTimeout = err instanceof DOMException && err.name === 'AbortError';
      setProgresoGemini((p) => ({
        ...p,
        transcripcion: {
          estado: 'error',
          mensaje: esTimeout
            ? 'La transcripción superó los 60 segundos. Puedes reintentar o continuar a mano pegando/añadiendo segmentos.'
            : `${err instanceof Error ? err.message : 'No se pudo transcribir.'} Puedes continuar a mano.`,
        },
      }));
    }
  };

  // Llamada Gemini 2: Evidencias literales
  const ejecutarEvidenciasGemini = async () => {
    setProgresoGemini((p) => ({
      ...p,
      evidencias: {
        estado: 'cargando',
        mensaje: 'Localizando citas literales audibles del residente (máx. 60 s)...',
      },
    }));

    try {
      const resp = await fetchConTimeout('/api/gemini/evidences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcripcion,
          escenario: escenarioActivo,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Error al localizar evidencias.');
      }

      const evs = Array.isArray(data.evidencias)
        ? (data.evidencias as Evidencia[]).map((e, idx) => ({
            ...e,
            id: `gem-ev-${idx + 1}`,
            estado_revision: 'pendiente' as const,
            origen: 'gemini' as const,
          }))
        : [];

      setEvidencias(evs);
      setGuionEditado(null);
      setCierreEditado(null);
      setProgresoGemini((p) => ({
        ...p,
        evidencias: {
          estado: 'completado',
          mensaje: `Gemini devolvió ${evs.length} evidencia(s). La verificación literal se aplica automáticamente en la caja negra.`,
        },
      }));
    } catch (err) {
      const esTimeout = err instanceof DOMException && err.name === 'AbortError';
      setProgresoGemini((p) => ({
        ...p,
        evidencias: {
          estado: 'error',
          mensaje: esTimeout
            ? 'La localización de evidencias superó los 60 segundos. Puedes reintentar o añadir evidencias manualmente.'
            : `${err instanceof Error ? err.message : 'Error al localizar evidencias.'} Puedes añadir evidencias manualmente en la caja negra.`,
        },
      }));
    }
  };

  // Llamada Gemini 3: Mapa del espejo
  const ejecutarMapaEspejoGemini = async () => {
    setProgresoGemini((p) => ({
      ...p,
      espejo: {
        estado: 'cargando',
        mensaje: 'Mapeando respuestas del espejo del residente (máx. 60 s)...',
      },
    }));

    try {
      const resp = await fetchConTimeout('/api/gemini/mirror', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoevaluacion,
          escenario: escenarioActivo,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Error al mapear el espejo del residente.');
      }

      const mapa = Array.isArray(data.espejo_mapeado)
        ? (data.espejo_mapeado as MapaEspejoItem[])
        : [];
      setEspejoMapeado(mapa);
      setProgresoGemini((p) => ({
        ...p,
        espejo: {
          estado: 'completado',
          mensaje: `Mapeados ${mapa.length} elemento(s) mencionados por el residente.`,
        },
      }));
    } catch (err) {
      const esTimeout = err instanceof DOMException && err.name === 'AbortError';
      setProgresoGemini((p) => ({
        ...p,
        espejo: {
          estado: 'error',
          mensaje: esTimeout
            ? 'El mapeo del espejo superó los 60 segundos. Puedes añadir las menciones manualmente abajo.'
            : `${err instanceof Error ? err.message : 'Error en mapa del espejo.'} Puedes editarlo manualmente abajo.`,
        },
      }));
    }
  };

  // Llamada Gemini 4: Guion PEARLS
  const ejecutarGuionPearlsGemini = async () => {
    setGuionCargando(true);
    setGuionError(null);
    try {
      const resp = await fetchConTimeout('/api/gemini/pearls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          escenario: escenarioActivo,
          resultado_confirmado: resultadoMotor,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'No se pudo generar el guion PEARLS con Gemini.');
      }
      if (data.guion) {
        const g = data.guion as GuionPEARLS;
        // Asegurar exactamente 2 preguntas de aplicación
        const aplicacion: [string, string] = [
          g.aplicacion?.[0] ??
            'En tu próxima guardia, ¿qué verificación incorporarías al inicio del caso?',
          g.aplicacion?.[1] ??
            '¿Qué recurso o frase de comunicación te ayudaría si reaparece un bloqueo?',
        ];
        setGuionEditado({ ...g, aplicacion });
      }
    } catch (err) {
      const esTimeout = err instanceof DOMException && err.name === 'AbortError';
      setGuionError(
        esTimeout
          ? 'La redacción con Gemini superó los 60 segundos.'
          : err instanceof Error
            ? err.message
            : 'Error al generar el guion PEARLS.',
      );
    } finally {
      setGuionCargando(false);
    }
  };

  // Cerrar debriefing: borra audio de IndexedDB y guarda solo resumen anónimo si se marca
  const handleCerrarDebriefing = async (guardarResumen: boolean) => {
    await handleBorrarAudio();

    if (guardarResumen) {
      const nuevoResumen: ResumenGuardado = {
        id: `res-${Date.now()}`,
        fecha,
        iniciales_residente: iniciales || 'N/D',
        escenario_id: escenarioActivo.id,
        escenario_titulo: escenarioActivo.titulo,
        simulacion: escenarioActivo.simulacion,
        fortaleza_ref: resultadoMotor.fortaleza?.ref ?? null,
        bisagras_refs: resultadoMotor.bisagras.map((b) => b.ref),
        comentario_residente: cierreActivo.comentario_residente,
        pasos_siguientes: cierreActivo.pasos_siguientes,
        guardado_en: new Date().toISOString(),
      };
      setResumenesGuardados((prev) => {
        const next = [nuevoResumen, ...prev].slice(0, 30);
        try {
          window.localStorage.setItem(STORAGE_RESUMENES_KEY, JSON.stringify(next));
        } catch {
          // Ignorar
        }
        return next;
      });
    }

    // Limpiar transcripción y estado sensible de la sesión
    setTranscripcion([]);
    setEvidencias([]);
    setMarcadores([]);
    setAutoevaluacion({
      que_fue_bien: '',
      que_cambiarias: '',
      momento_mas_dificil: '',
    });
    setEspejoMapeado([]);
    setGuionEditado(null);
    setCierreEditado(null);
    setDuracionS(0);
    setModoDemoActivo(false);
    setConsentimiento(false);
    setIniciales('');
    setProgresoGemini({
      transcripcion: { estado: 'pendiente' },
      evidencias: { estado: 'pendiente' },
      espejo: { estado: 'pendiente' },
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F9FA] text-[#0E323B]">
      {/* Barra superior 3 zonas (Top Bar Contract) */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#D7E5E9] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          {/* Zona 1: Marca en una línea */}
          <button
            type="button"
            onClick={() => setPaso('preparar')}
            className="text-base sm:text-lg font-bold tracking-tight text-[#0E323B] hover:text-[#2EA1B1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Caja negra
          </button>

          {/* Zona 2: Navegación de pasos en una sola línea (escritorio) */}
          <nav
            aria-label="Flujo de debriefing"
            className="hidden lg:flex items-center gap-5 text-xs font-semibold"
          >
            {PASOS_NAV.map((item) => {
              const activo = paso === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={activo ? 'step' : undefined}
                  onClick={() => setPaso(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activo
                      ? 'border-[#2EA1B1] text-[#0E323B]'
                      : 'border-transparent text-[#42646D] hover:text-[#0E323B]'
                  }`}
                >
                  {item.num}. {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: 1 acción principal */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleCargarEjemploDemo}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ver ejemplo
            </button>
          </div>
        </div>
      </header>

      {/* Navegación móvil compacta (<lg) y franja formativa siempre visible */}
      <div className="bg-[#EBF7F8] border-b border-[#D7E5E9] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="font-semibold text-[#0E323B]">
            Herramienta formativa. No se usa para calificar.
          </p>
          <p className="text-[#42646D] font-mono tabular-nums">
            {escenarioActivo.id} · {iniciales || 'Sin iniciales'} · {fecha}
            {modoDemoActivo ? ' · Ejemplo de demostración' : ''}
          </p>
        </div>

        {/* Pasos horizontales con scroll en móvil/tablet */}
        <nav
          aria-label="Pasos del debriefing móvil"
          className="lg:hidden border-t border-[#D7E5E9] bg-white overflow-x-auto"
        >
          <div className="flex items-center gap-1 px-3 py-1.5 min-w-max">
            {PASOS_NAV.map((item) => {
              const activo = paso === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={activo ? 'step' : undefined}
                  onClick={() => setPaso(item.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                    activo
                      ? 'bg-[#2EA1B1] text-white'
                      : 'text-[#42646D] hover:bg-[#F1F6F8]'
                  }`}
                >
                  {item.num}. {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Contenido principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {paso === 'preparar' && (
          <PrepararView
            escenarios={escenarios}
            escenarioActivo={escenarioActivo}
            onSeleccionarEscenario={(id) => {
              setEscenarioId(id);
              setGuionEditado(null);
              setCierreEditado(null);
            }}
            iniciales={iniciales}
            onCambiarIniciales={setIniciales}
            fecha={fecha}
            onCambiarFecha={setFecha}
            consentimiento={consentimiento}
            onCambiarConsentimiento={setConsentimiento}
            onAnadirEscenarios={handleAnadirEscenarios}
            onContinuarGrabar={() => setPaso('grabar')}
            onCargarEjemploDemo={handleCargarEjemploDemo}
            resumenesGuardados={resumenesGuardados}
            onBorrarResumenes={() => {
              setResumenesGuardados([]);
              window.localStorage.removeItem(STORAGE_RESUMENES_KEY);
            }}
          />
        )}

        {paso === 'grabar' && (
          <GrabarView
            escenario={escenarioActivo}
            consentimiento={consentimiento}
            onCambiarConsentimiento={setConsentimiento}
            marcadores={marcadores}
            onAnadirMarcador={(m) => setMarcadores((prev) => [...prev, m])}
            onEliminarMarcador={(idx) =>
              setMarcadores((prev) => prev.filter((_, i) => i !== idx))
            }
            audioUrl={audioUrl}
            audioNombre={audioNombre}
            audioTamanoBytes={audioBlob?.size ?? 0}
            duracionS={duracionS}
            onGuardarAudio={actualizarAudioLocal}
            onBorrarAudio={handleBorrarAudio}
            onImportarSinAudio={(segs, dur) => {
              setTranscripcion(segs);
              setDuracionS(dur);
              setGuionEditado(null);
              setCierreEditado(null);
            }}
            onContinuarEspejo={() => setPaso('espejo')}
          />
        )}

        {paso === 'espejo' && (
          <EspejoView
            iniciales={iniciales}
            autoevaluacion={autoevaluacion}
            onCambiar={setAutoevaluacion}
            onContinuarProcesar={() => setPaso('procesar')}
          />
        )}

        {paso === 'procesar' && (
          <ProcesarView
            escenario={escenarioActivo}
            tieneAudio={Boolean(audioBlob)}
            transcripcion={transcripcion}
            onActualizarTranscripcion={(segs) => {
              setTranscripcion(segs);
              setGuionEditado(null);
            }}
            evidencias={evidencias}
            evidenciasDescartadasCount={resultadoMotor.evidencias_descartadas.length}
            autoevaluacion={autoevaluacion}
            espejoMapeado={espejoMapeado}
            onActualizarEspejoMapeado={(items) => {
              setEspejoMapeado(items);
              setGuionEditado(null);
            }}
            progreso={progresoGemini}
            onEjecutarTranscripcion={ejecutarTranscripcionGemini}
            onEjecutarEvidencias={ejecutarEvidenciasGemini}
            onEjecutarMapaEspejo={ejecutarMapaEspejoGemini}
            onContinuarRevisar={() => setPaso('revisar')}
          />
        )}

        {paso === 'revisar' && (
          <RevisarView
            escenario={escenarioActivo}
            transcripcion={transcripcion}
            marcadores={marcadores}
            evidencias={evidencias}
            onActualizarEvidencias={(evs) => {
              setEvidencias(evs);
              setGuionEditado(null);
              setCierreEditado(null);
            }}
            resultado={resultadoMotor}
            audioUrl={audioUrl}
            onBorrarAudio={handleBorrarAudio}
            onContinuarGuion={() => setPaso('guion')}
          />
        )}

        {paso === 'guion' && (
          <GuionView
            guion={guionActivo}
            onActualizarGuion={setGuionEditado}
            cargando={guionCargando}
            error={guionError}
            onGenerarConGemini={ejecutarGuionPearlsGemini}
            onRegenerarManual={() => {
              setGuionError(null);
              setGuionEditado(
                construirGuionPEARLSDeterminista(escenarioActivo, resultadoMotor),
              );
            }}
            onContinuarCierre={() => setPaso('cierre')}
          />
        )}

        {paso === 'cierre' && (
          <CierreView
            escenario={escenarioActivo}
            iniciales={iniciales}
            fecha={fecha}
            resultado={resultadoMotor}
            guion={guionActivo}
            cierre={cierreActivo}
            onActualizarCierre={setCierreEditado}
            tieneAudio={Boolean(audioBlob)}
            onCerrarDebriefing={handleCerrarDebriefing}
          />
        )}
      </main>

      {/* Pie sobrio con botón discreto de prueba de aceptación S1 */}
      <footer className="border-t border-[#D7E5E9] bg-white no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#42646D]">
          <p>
            Caja negra · Debriefing aumentado · Farmacia Hospitalaria en Urgencias · Herramienta formativa. No se usa para calificar.
          </p>
          <button
            type="button"
            onClick={handleCargarPruebaS1}
            className="text-[11px] text-[#7A98A1] hover:text-[#0E323B] underline-offset-2 hover:underline transition-colors cursor-pointer"
          >
            Cargar prueba S1
          </button>
        </div>
      </footer>

      {/* Panel de resultado de la prueba de aceptación S1 */}
      {informePruebaS1 && (
        <PruebaAceptacionPanel
          informe={informePruebaS1}
          fixture={FIXTURE_S1}
          onCerrar={() => setInformePruebaS1(null)}
          onVerEnCajaNegra={() => {
            setInformePruebaS1(null);
            setPaso('revisar');
          }}
        />
      )}
    </div>
  );
}
