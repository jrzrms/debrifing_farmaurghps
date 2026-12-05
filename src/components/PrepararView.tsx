import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquare,
  Play,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { EscenarioSimulacion, ResumenGuardado } from '../types';
import { validarEscenariosJson } from '../utils/transcriptParser';

interface PrepararViewProps {
  escenarios: EscenarioSimulacion[];
  escenarioActivo: EscenarioSimulacion;
  onSeleccionarEscenario: (id: string) => void;
  iniciales: string;
  onCambiarIniciales: (val: string) => void;
  fecha: string;
  onCambiarFecha: (val: string) => void;
  consentimiento: boolean;
  onCambiarConsentimiento: (val: boolean) => void;
  onAnadirEscenarios: (nuevos: EscenarioSimulacion[]) => void;
  onContinuarGrabar: () => void;
  onCargarEjemploDemo: () => void;
  resumenesGuardados: ResumenGuardado[];
  onBorrarResumenes: () => void;
}

const PLANTILLA_JSON_ESCENARIO = `{
  "id": "S6",
  "simulacion": "Prealerta politrauma",
  "titulo": "S6 · Quemado crítico y reposición inicial",
  "resumen_clinico": "Paciente de 45 años con quemaduras de 30% SCTQ tras incendio en espacio cerrado.",
  "duracion_estimada_min": 10,
  "actividad": {
    "titulo": "Guía Box Cero · Farmacoterapia en el gran quemado",
    "tipo": "documento",
    "recurso": "Protocolo de analgesia y reposición hidroelectrolítica inicial"
  },
  "hitos": [
    {
      "id": "H1",
      "texto": "Confirmar peso estimado, porcentaje de superficie quemada y sospecha de inhalación de humo.",
      "ventana_min": [0, 2],
      "explicacion": "La sospecha de inhalación obliga a anticipar hidroxocobalamina y manejo precoz de vía aérea."
    }
  ],
  "trampas": [
    {
      "id": "T1",
      "texto": "Preparar succinilcolina sin verificar tiempo de evolución ni riesgo de hiperpotasemia.",
      "motivo": "Las quemaduras extensas aumentan el riesgo de hiperpotasemia grave con bloqueantes despolarizantes."
    }
  ],
  "comunicacion": [
    {
      "id": "C1",
      "texto": "Confirmar volumen y ritmo de cristaloides en voz alta con enfermería.",
      "explicacion": "Evita tanto la infraresucitación como la sobrecarga hídrica."
    }
  ]
}`;

export const PrepararView: React.FC<PrepararViewProps> = ({
  escenarios,
  escenarioActivo,
  onSeleccionarEscenario,
  iniciales,
  onCambiarIniciales,
  fecha,
  onCambiarFecha,
  consentimiento,
  onCambiarConsentimiento,
  onAnadirEscenarios,
  onContinuarGrabar,
  onCargarEjemploDemo,
  resumenesGuardados,
  onBorrarResumenes,
}) => {
  const simulaciones = useMemo(
    () => Array.from(new Set(escenarios.map((e) => e.simulacion))),
    [escenarios],
  );

  const [simulacionSeleccionada, setSimulacionSeleccionada] = useState<string>(
    escenarioActivo.simulacion,
  );
  const [modalAbierto, setModalAbierto] = useState(false);
  const [jsonTexto, setJsonTexto] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);

  const escenariosFiltrados = useMemo(
    () => escenarios.filter((e) => e.simulacion === simulacionSeleccionada),
    [escenarios, simulacionSeleccionada],
  );

  const handleCambioSimulacion = (sim: string) => {
    setSimulacionSeleccionada(sim);
    const primero = escenarios.find((e) => e.simulacion === sim);
    if (primero) {
      onSeleccionarEscenario(primero.id);
    }
  };

  const handleImportarJson = () => {
    setJsonError(null);
    const resultado = validarEscenariosJson(jsonTexto);
    if (!resultado.ok) {
      setJsonError(resultado.error);
      return;
    }
    onAnadirEscenarios(resultado.escenarios);
    setSimulacionSeleccionada(resultado.escenarios[0].simulacion);
    onSeleccionarEscenario(resultado.escenarios[0].id);
    setJsonTexto('');
    setModalAbierto(false);
  };

  const handleComenzar = () => {
    if (!iniciales.trim()) {
      setErrorValidacion('Introduce las iniciales del residente (sin nombre completo) antes de continuar.');
      return;
    }
    if (!consentimiento) {
      setErrorValidacion(
        'Debes confirmar el consentimiento del residente para grabar esta simulación.',
      );
      return;
    }
    setErrorValidacion(null);
    onContinuarGrabar();
  };

  return (
    <div className="space-y-8">
      {/* Cabecera de sección con acción de demostración */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#D7E5E9] pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#2EA1B1] tracking-wide">
            Paso 1 · Preparación de la simulación
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0E323B]">
            Preparar simulación y revisar mapa esperado
          </h1>
          <p className="mt-2 text-sm text-[#42646D] leading-relaxed">
            Selecciona el escenario clínico de Box Cero, repasa los hitos y trampas antes de entrar al box y registra el consentimiento del residente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onCargarEjemploDemo}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0E323B] bg-white border border-[#2EA1B1] rounded-lg hover:bg-[#EBF7F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 text-[#2EA1B1]" />
            Ver ejemplo de demostración
          </button>
          <button
            type="button"
            onClick={() => {
              setJsonError(null);
              setModalAbierto(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#42646D] bg-white border border-[#D7E5E9] rounded-lg hover:border-[#2EA1B1] hover:text-[#0E323B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Añadir simulación
          </button>
        </div>
      </div>

      {/* Layout principal en 2 columnas en escritorio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Columna izquierda: Datos de sesión + selector de escenario */}
        <div className="lg:col-span-5 space-y-6">
          <section
            aria-labelledby="titulo-sesion"
            className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-5"
          >
            <h2 id="titulo-sesion" className="text-base font-semibold text-[#0E323B]">
              Datos de la sesión y privacidad
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="iniciales-residente"
                  className="block text-xs font-semibold text-[#0E323B] mb-1.5"
                >
                  Iniciales del residente
                </label>
                <input
                  id="iniciales-residente"
                  type="text"
                  maxLength={8}
                  placeholder="Ej. M.G."
                  value={iniciales}
                  onChange={(e) => {
                    onCambiarIniciales(e.target.value.toUpperCase());
                    if (errorValidacion) setErrorValidacion(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
                />
                <p className="mt-1 text-xs text-[#42646D]">
                  Solo iniciales. Casos ficticios sin datos de pacientes.
                </p>
              </div>

              <div>
                <label
                  htmlFor="fecha-simulacion"
                  className="block text-xs font-semibold text-[#0E323B] mb-1.5"
                >
                  Fecha
                </label>
                <input
                  id="fecha-simulacion"
                  type="date"
                  value={fecha}
                  onChange={(e) => onCambiarFecha(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#E8F0F2]">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={consentimiento}
                  onChange={(e) => {
                    onCambiarConsentimiento(e.target.checked);
                    if (errorValidacion) setErrorValidacion(null);
                  }}
                  className="mt-0.5 h-5 w-5 rounded border-[#9CB8C0] text-[#2EA1B1] focus:ring-[#2EA1B1] cursor-pointer"
                />
                <span className="text-sm font-medium text-[#0E323B] leading-snug">
                  El residente ha dado su consentimiento para grabar esta simulación
                </span>
              </label>
              <p className="mt-2 ml-8 text-xs text-[#42646D] leading-relaxed">
                El audio permanece únicamente en este navegador (IndexedDB), solo se envía a Gemini al pulsar «Procesar» y se elimina al cerrar el debriefing.
              </p>
            </div>

            {errorValidacion && (
              <div
                role="alert"
                className="text-xs font-medium text-[#9A3412] bg-[#FFF4EC] border border-[#F26B1D]/40 rounded-lg px-3.5 py-2.5"
              >
                {errorValidacion}
              </div>
            )}

            <button
              type="button"
              onClick={handleComenzar}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors cursor-pointer"
            >
              Continuar a Grabar simulación
            </button>
          </section>

          {/* Selector de simulación y escenario */}
          <section
            aria-labelledby="titulo-escenarios"
            className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="titulo-escenarios" className="text-base font-semibold text-[#0E323B]">
                Simulación y escenario
              </h2>
              <span className="text-xs text-[#42646D] tabular-nums">
                {escenarios.length} escenarios
              </span>
            </div>

            {/* Filtro interactivo por simulación */}
            <div
              role="tablist"
              aria-label="Simulaciones disponibles"
              className="flex flex-wrap gap-1.5 p-1 bg-[#F1F6F8] rounded-lg"
            >
              {simulaciones.map((sim) => {
                const activo = sim === simulacionSeleccionada;
                return (
                  <button
                    key={sim}
                    type="button"
                    role="tab"
                    aria-selected={activo}
                    onClick={() => handleCambioSimulacion(sim)}
                    className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      activo
                        ? 'bg-white text-[#0E323B] shadow-xs'
                        : 'text-[#42646D] hover:text-[#0E323B]'
                    }`}
                  >
                    {sim}
                  </button>
                );
              })}
            </div>

            {/* Lista de escenarios de la simulación */}
            <div className="divide-y divide-[#E8F0F2] border border-[#E8F0F2] rounded-lg overflow-hidden">
              {escenariosFiltrados.map((esc) => {
                const seleccionado = esc.id === escenarioActivo.id;
                return (
                  <button
                    key={esc.id}
                    type="button"
                    onClick={() => onSeleccionarEscenario(esc.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      seleccionado
                        ? 'bg-[#EBF7F8] text-[#0E323B]'
                        : 'bg-white hover:bg-[#F6F9FA] text-[#0E323B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{esc.titulo}</span>
                      {seleccionado && (
                        <CheckCircle2 className="w-4 h-4 text-[#2EA1B1] shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#42646D] tabular-nums">
                      {esc.hitos.length} hitos · {esc.trampas.length} trampas · {esc.duracion_estimada_min} min estimados
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Columna derecha: Repaso de hitos, trampas y comunicación del escenario */}
        <div className="lg:col-span-7 space-y-6">
          <section
            aria-labelledby="titulo-repaso"
            className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-6"
          >
            <div className="border-b border-[#E8F0F2] pb-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#42646D]">
                <span className="font-semibold text-[#2EA1B1]">{escenarioActivo.simulacion}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{escenarioActivo.id}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{escenarioActivo.duracion_estimada_min} min</span>
              </div>
              <h2 id="titulo-repaso" className="mt-1 text-xl font-bold text-[#0E323B]">
                {escenarioActivo.titulo}
              </h2>
              <p className="mt-2 text-sm text-[#42646D] leading-relaxed">
                {escenarioActivo.resumen_clinico}
              </p>
              <p className="mt-2 text-xs text-[#42646D]">
                Actividad Box Cero vinculada:{' '}
                <span className="font-medium text-[#0E323B]">
                  {escenarioActivo.actividad.titulo}
                </span>{' '}
                ({escenarioActivo.actividad.tipo})
              </p>
            </div>

            {/* Hitos esperados */}
            <div>
              <h3 className="text-sm font-semibold text-[#0E323B] flex items-center gap-2 mb-3">
                <Clock className="w-4 h-4 text-[#2EA1B1]" />
                Hitos esperados y ventanas de tiempo ({escenarioActivo.hitos.length})
              </h3>
              <div className="divide-y divide-[#E8F0F2] border-t border-b border-[#E8F0F2]">
                {escenarioActivo.hitos.map((hito) => (
                  <div key={hito.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                    <div className="flex items-center gap-2 sm:w-28 shrink-0">
                      <span className="font-mono text-xs font-semibold text-[#2EA1B1]">
                        {hito.id}
                      </span>
                      <span className="font-mono text-xs text-[#42646D] tabular-nums">
                        {hito.ventana_min[0]}–{hito.ventana_min[1]} min
                      </span>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-[#0E323B] leading-snug">
                        {hito.texto}
                      </p>
                      <p className="text-xs text-[#42646D] leading-relaxed">
                        {hito.explicacion}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Trampas del escenario */}
            <div>
              <h3 className="text-sm font-semibold text-[#0E323B] flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-[#B45309]" />
                Trampas clínicas a vigilar ({escenarioActivo.trampas.length})
              </h3>
              <div className="divide-y divide-[#E8F0F2] border-t border-b border-[#E8F0F2]">
                {escenarioActivo.trampas.map((trampa) => (
                  <div key={trampa.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                    <span className="font-mono text-xs font-semibold text-[#B45309] sm:w-28 shrink-0">
                      {trampa.id} · Trampa
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-[#0E323B] leading-snug">
                        {trampa.texto}
                      </p>
                      <p className="text-xs text-[#42646D] leading-relaxed">
                        Motivo: {trampa.motivo}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Comunicación */}
            {escenarioActivo.comunicacion.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-[#0E323B] flex items-center gap-2 mb-3">
                  <MessageSquare className="w-4 h-4 text-[#2EA1B1]" />
                  Claves de comunicación ({escenarioActivo.comunicacion.length})
                </h3>
                <div className="divide-y divide-[#E8F0F2] border-t border-b border-[#E8F0F2]">
                  {escenarioActivo.comunicacion.map((com) => (
                    <div key={com.id} className="py-3 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                      <span className="font-mono text-xs font-semibold text-[#42646D] sm:w-28 shrink-0">
                        {com.id}
                      </span>
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-[#0E323B] leading-snug">
                          {com.texto}
                        </p>
                        <p className="text-xs text-[#42646D] leading-relaxed">
                          {com.explicacion}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Resúmenes anónimos guardados previamente (si el tutor eligió guardar alguno) */}
          {resumenesGuardados.length > 0 && (
            <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-sm font-semibold text-[#0E323B] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#2EA1B1]" />
                  Resúmenes anónimos guardados en este navegador ({resumenesGuardados.length})
                </h3>
                <button
                  type="button"
                  onClick={onBorrarResumenes}
                  className="text-xs font-medium text-[#42646D] hover:text-[#9A3412] underline cursor-pointer"
                >
                  Limpiar historial
                </button>
              </div>
              <div className="divide-y divide-[#E8F0F2]">
                {resumenesGuardados.map((res) => (
                  <div key={res.id} className="py-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[#42646D]">
                      <span className="font-mono font-semibold text-[#0E323B]">
                        {res.iniciales_residente}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{res.escenario_titulo}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{res.fecha}</span>
                    </div>
                    <p className="text-[#42646D] leading-relaxed">
                      {res.comentario_residente}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Modal Añadir simulación (JSON) */}
      {modalAbierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-anadir-titulo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E323B]/50 p-4"
        >
          <div className="bg-white border border-[#D7E5E9] rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <h2 id="modal-anadir-titulo" className="text-lg font-bold text-[#0E323B]">
                Añadir simulación desde JSON
              </h2>
              <button
                type="button"
                aria-label="Cerrar ventana"
                onClick={() => setModalAbierto(false)}
                className="p-1.5 text-[#42646D] hover:text-[#0E323B] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#42646D]">
              Pega un objeto de escenario o un bloque con la misma estructura que{' '}
              <span className="font-mono text-xs text-[#0E323B]">lineas_esperadas.json</span>.
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setJsonTexto(PLANTILLA_JSON_ESCENARIO)}
                className="text-xs font-semibold text-[#2EA1B1] hover:underline cursor-pointer"
              >
                Insertar plantilla de ejemplo
              </button>
            </div>

            <textarea
              rows={12}
              value={jsonTexto}
              onChange={(e) => {
                setJsonTexto(e.target.value);
                setJsonError(null);
              }}
              placeholder="Pega aquí el bloque JSON del escenario..."
              aria-label="Bloque JSON de nueva simulación"
              className="w-full font-mono text-xs p-3.5 bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1]"
            />

            {jsonError && (
              <div
                role="alert"
                className="text-xs font-medium text-[#9A3412] bg-[#FFF4EC] border border-[#F26B1D]/40 rounded-lg px-3.5 py-2.5"
              >
                {jsonError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="px-4 py-2 text-sm font-medium text-[#42646D] hover:text-[#0E323B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleImportarJson}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors cursor-pointer"
              >
                Importar escenario
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
