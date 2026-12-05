import React from 'react';
import type { AutoevaluacionResidente } from '../types';

interface EspejoViewProps {
  iniciales: string;
  autoevaluacion: AutoevaluacionResidente;
  onCambiar: (val: AutoevaluacionResidente) => void;
  onContinuarProcesar: () => void;
}

export const EspejoView: React.FC<EspejoViewProps> = ({
  iniciales,
  autoevaluacion,
  onCambiar,
  onContinuarProcesar,
}) => {
  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="border-b border-[#D7E5E9] pb-5">
        <p className="text-xs font-medium text-[#2EA1B1]">
          Paso 3 · Reflexión del residente ({iniciales || 'Sin iniciales'})
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0E323B]">
          Espejo del residente
        </h1>
        <p className="mt-2 text-sm text-[#42646D] leading-relaxed">
          Entregue el dispositivo al residente para que responda brevemente antes de abrir el debriefing. Estas respuestas ayudan a contrastar su percepción con la línea de tiempo, sin evaluar ni calificar.
        </p>
      </div>

      <div className="bg-white border border-[#D7E5E9] rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <label
            htmlFor="espejo-bien"
            className="block text-base font-semibold text-[#0E323B]"
          >
            1. ¿Qué fue bien?
          </label>
          <textarea
            id="espejo-bien"
            rows={4}
            value={autoevaluacion.que_fue_bien}
            onChange={(e) =>
              onCambiar({ ...autoevaluacion, que_fue_bien: e.target.value })
            }
            placeholder="Describe qué decisiones, anticipaciones o momentos de comunicación sentiste sólidos..."
            className="w-full px-4 py-3 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="espejo-cambiar"
            className="block text-base font-semibold text-[#0E323B]"
          >
            2. ¿Qué cambiarías?
          </label>
          <textarea
            id="espejo-cambiar"
            rows={4}
            value={autoevaluacion.que_cambiarias}
            onChange={(e) =>
              onCambiar({ ...autoevaluacion, que_cambiarias: e.target.value })
            }
            placeholder="Si repitieras este mismo caso en tu próxima guardia, ¿qué harías diferente?"
            className="w-full px-4 py-3 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="espejo-dificil"
            className="block text-base font-semibold text-[#0E323B]"
          >
            3. ¿Qué momento te costó más?
          </label>
          <textarea
            id="espejo-dificil"
            rows={4}
            value={autoevaluacion.momento_mas_dificil}
            onChange={(e) =>
              onCambiar({ ...autoevaluacion, momento_mas_dificil: e.target.value })
            }
            placeholder="¿En qué instante sentiste más duda, bloqueo o carga cognitiva?"
            className="w-full px-4 py-3 text-sm bg-[#F6F9FA] border border-[#D7E5E9] rounded-lg text-[#0E323B] focus:outline-none focus:ring-2 focus:ring-[#2EA1B1] focus:bg-white"
          />
        </div>

        <div className="pt-4 border-t border-[#E8F0F2] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-xs text-[#42646D]">
            Al terminar, devuelve el dispositivo al tutor para procesar la grabación.
          </p>
          <button
            type="button"
            onClick={onContinuarProcesar}
            className="px-6 py-3 text-sm font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Guardar y pasar a Procesar →
          </button>
        </div>
      </div>
    </div>
  );
};
