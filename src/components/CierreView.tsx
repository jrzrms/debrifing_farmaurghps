import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type {
  CierreDebriefing,
  EscenarioSimulacion,
  GuionPEARLS,
  ResultadoMotor,
} from '../types';
import {
  contarPalabras,
  ENLACE_PASAPORTE_BOX_CERO,
} from '../engine/debriefEngine';

interface CierreViewProps {
  escenario: EscenarioSimulacion;
  iniciales: string;
  fecha: string;
  resultado: ResultadoMotor;
  guion: GuionPEARLS;
  cierre: CierreDebriefing;
  onActualizarCierre: (c: CierreDebriefing) => void;
  tieneAudio: boolean;
  onCerrarDebriefing: (guardarResumen: boolean) => Promise<void>;
}

export const CierreView: React.FC<CierreViewProps> = ({
  escenario,
  iniciales,
  fecha,
  guion,
  cierre,
  onActualizarCierre,
  tieneAudio,
  onCerrarDebriefing,
}) => {
  const [copiado, setCopiado] = useState(false);
  const [guardarResumen, setGuardarResumen] = useState(true);
  const [cerradoOk, setCerradoOk] = useState(false);

  const palabras = contarPalabras(cierre.comentario_residente);
  const excedeLimite = palabras > 200;

  const generarTextoPortafolio = () => {
    const lineas = [
      'CAJA NEGRA · DEBRIEFING AUMENTADO (BOX CERO)',
      'Herramienta formativa. No se usa para calificar.',
      '',
      `Residente (iniciales): ${iniciales || 'N/D'}`,
      `Fecha: ${fecha}`,
      `Simulación: ${escenario.simulacion} — ${escenario.titulo}`,
      '',
      'COMENTARIO FORMATIVO PARA EL RESIDENTE',
      cierre.comentario_residente.trim(),
      '',
      'DOS PASOS SIGUIENTES (PASAPORTE BOX CERO)',
      ...cierre.pasos_siguientes.map(
        (p, i) =>
          `${i + 1}. ${p.accion}\n   Recurso (${p.tipo_recurso}): ${p.actividad_box_cero}\n   Enlace: ${p.url}`,
      ),
    ];
    return lineas.join('\n');
  };

  const generarTextoGuionCompleto = () => {
    const lineas = [
      'CAJA NEGRA · GUION DE DEBRIEFING (MÉTODO PEARLS · 20 MIN)',
      'Herramienta formativa. No se usa para calificar.',
      '',
      `Residente: ${iniciales || 'N/D'} | Fecha: ${fecha} | Escenario: ${escenario.titulo}`,
      '',
      '1. REACCIONES (2 min)',
      guion.reacciones,
      '',
      '2. DESCRIPCIÓN (3 min)',
      `Pregunta al residente: ${guion.descripcion.pregunta_residente}`,
      `Resumen neutro tutor: ${guion.descripcion.resumen_neutro_tutor}`,
      '',
      '3. ANÁLISIS (12 min)',
      `Fortaleza: ${guion.analisis.fortaleza_texto}`,
      '',
      'Momentos bisagra (advocacy-inquiry):',
      ...guion.analisis.bisagras_advocacy_inquiry.map(
        (b) =>
          `- [${b.ref} · min ${b.minuto_label}]\n  ${b.vi_que}\n  ${b.me_preocupo_porque}\n  ${b.pregunta_indagacion}`,
      ),
      '',
      ...(guion.analisis.preguntas_puntos_ciegos.length > 0
        ? [
            'Puntos ciegos:',
            ...guion.analisis.preguntas_puntos_ciegos.map(
              (p) => `- [${p.ref}] ${p.pregunta}`,
            ),
            '',
          ]
        : []),
      ...(guion.analisis.reconocimiento_autocritica
        ? [
            'Reconocimiento ante autocrítica de más:',
            guion.analisis.reconocimiento_autocritica,
            '',
          ]
        : []),
      '4. APLICACIÓN (3 min)',
      `1) ${guion.aplicacion[0]}`,
      `2) ${guion.aplicacion[1]}`,
      '',
      '5. MENSAJES PARA LLEVARSE',
      ...guion.mensajes_clave.map(
        (m, i) => `${i + 1}. ${m.frase} (${m.origen_ref} · ${m.origen_campo})`,
      ),
      '',
      '------------------------------------------------------------',
      generarTextoPortafolio(),
    ];
    return lineas.join('\n');
  };

  const handleCopiarPortafolio = async () => {
    try {
      await navigator.clipboard.writeText(generarTextoPortafolio());
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      // Respaldo con textarea temporal
      const ta = document.createElement('textarea');
      ta.value = generarTextoPortafolio();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    }
  };

  const handleDescargarTxt = () => {
    const blob = new Blob([generarTextoGuionCompleto()], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `debriefing_${escenario.id}_${iniciales || 'residente'}_${fecha}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCerrar = async () => {
    await onCerrarDebriefing(guardarResumen);
    setCerradoOk(true);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#D7E5E9] pb-5">
        <div>
          <p className="text-xs font-medium text-[#2EA1B1]">
            Paso 7 · Cierre formativo y protección de privacidad
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0E323B]">
            Cierre del debriefing
          </h1>
          <p className="mt-2 text-sm text-[#42646D]">
            Prepara el comentario escrito para el portafolio del residente y dos pasos siguientes vinculados al Pasaporte Box Cero.
          </p>
        </div>
      </div>

      {/* Comentario escrito para el residente (<= 200 palabras) */}
      <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="comentario-residente"
            className="text-base font-bold text-[#0E323B]"
          >
            Comentario escrito para el residente
          </label>
          <span
            className={`font-mono text-xs font-semibold tabular-nums ${
              excedeLimite ? 'text-[#B91C1C]' : 'text-[#42646D]'
            }`}
          >
            {palabras} / 200 palabras
          </span>
        </div>

        <textarea
          id="comentario-residente"
          rows={6}
          value={cierre.comentario_residente}
          onChange={(e) =>
            onActualizarCierre({
              ...cierre,
              comentario_residente: e.target.value,
            })
          }
          className="w-full px-4 py-3 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
        />

        {excedeLimite && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C]">
            El comentario supera el máximo recomendado de 200 palabras. Acórtalo ligeramente antes de copiarlo al portafolio.
          </p>
        )}
      </section>

      {/* Dos pasos siguientes con actividad Box Cero */}
      <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-[#0E323B]">
            Dos pasos siguientes (Pasaporte Box Cero)
          </h2>
          <p className="text-xs text-[#42646D] mt-0.5">
            Remiten a la actividad de la simulación ({escenario.actividad.titulo}) y a su documento, vídeo o herramienta.
          </p>
        </div>

        <div className="space-y-4">
          {cierre.pasos_siguientes.map((paso, idx) => (
            <div
              key={idx}
              className="p-4 rounded-lg border border-[#E8F0F2] bg-[#F8FBFC] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0E323B]">
                  Paso siguiente {idx + 1} · {paso.tipo_recurso}
                </span>
                <a
                  href={paso.url || ENLACE_PASAPORTE_BOX_CERO}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#2EA1B1] hover:underline"
                >
                  Abrir en Pasaporte Box Cero
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <textarea
                rows={2}
                aria-label={`Acción paso siguiente ${idx + 1}`}
                value={paso.accion}
                onChange={(e) => {
                  const copia = [...cierre.pasos_siguientes] as CierreDebriefing['pasos_siguientes'];
                  copia[idx] = { ...copia[idx], accion: e.target.value };
                  onActualizarCierre({ ...cierre, pasos_siguientes: copia });
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D7E5E9] rounded-lg"
              />

              <p className="text-xs text-[#42646D]">
                Actividad vinculada:{' '}
                <span className="font-medium text-[#0E323B]">
                  {paso.actividad_box_cero}
                </span>
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Acciones de exportación y cierre seguro */}
      <section className="bg-white border border-[#D7E5E9] rounded-xl p-6 space-y-5 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCopiarPortafolio}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0E323B] bg-[#EBF7F8] hover:bg-[#D8F0F2] border border-[#2EA1B1]/40 rounded-lg transition-colors cursor-pointer"
          >
            {copiado ? (
              <Check className="w-4 h-4 text-[#15803D]" />
            ) : (
              <Copy className="w-4 h-4 text-[#2EA1B1]" />
            )}
            {copiado ? 'Copiado al portapapeles' : 'Copiar para el portafolio'}
          </button>

          <button
            type="button"
            onClick={handleDescargarTxt}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0E323B] bg-white hover:bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#2EA1B1]" />
            Descargar guion (.txt)
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#42646D] bg-white hover:bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir / PDF
          </button>
        </div>

        <div className="pt-5 border-t border-[#E8F0F2] space-y-4">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={guardarResumen}
              onChange={(e) => setGuardarResumen(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-[#9CB8C0] text-[#2EA1B1] focus:ring-[#2EA1B1] cursor-pointer"
            />
            <span className="text-sm text-[#0E323B]">
              Guardar solo este resumen anónimo en el navegador (sin transcripción ni audio).
            </span>
          </label>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs text-[#42646D] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2EA1B1] shrink-0" />
              {tieneAudio
                ? 'Al cerrar el debriefing se eliminará automáticamente el audio de IndexedDB.'
                : 'No queda ningún archivo de audio almacenado en el navegador.'}
            </p>

            <button
              type="button"
              onClick={handleCerrar}
              className="px-6 py-3 text-sm font-semibold text-white bg-[#0E323B] hover:bg-[#194A56] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cerrar debriefing
            </button>
          </div>

          {cerradoOk && (
            <div
              role="status"
              className="text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#86EFAC] rounded-lg px-4 py-3"
            >
              Debriefing cerrado correctamente. El audio ha sido eliminado del navegador.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
