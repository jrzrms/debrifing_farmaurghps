import React from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import type {
  InformePruebaAceptacion,
  PruebaAceptacionFixture,
} from '../types';
import { formatearMinuto } from '../engine/debriefEngine';

interface PruebaAceptacionPanelProps {
  informe: InformePruebaAceptacion;
  fixture: PruebaAceptacionFixture;
  onCerrar: () => void;
  onVerEnCajaNegra: () => void;
}

export const PruebaAceptacionPanel: React.FC<PruebaAceptacionPanelProps> = ({
  informe,
  fixture,
  onCerrar,
  onVerEnCajaNegra,
}) => {
  const { resultado_motor: res } = informe;
  const esp = fixture.resultados_esperados;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-prueba-s1"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E323B]/55 p-4"
    >
      <div className="bg-white border border-[#D7E5E9] rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#E8F0F2] pb-4">
          <div className="flex items-center gap-3">
            {informe.superada ? (
              <CheckCircle2 className="w-7 h-7 text-[#15803D] shrink-0" />
            ) : (
              <XCircle className="w-7 h-7 text-[#B91C1C] shrink-0" />
            )}
            <div>
              <h2 id="titulo-prueba-s1" className="text-lg font-bold text-[#0E323B]">
                {informe.superada ? 'Prueba superada' : 'Prueba con discrepancias'}
              </h2>
              <p className="text-xs text-[#42646D] font-mono tabular-nums">
                prueba_S1.json · {informe.comprobaciones_ok} / {informe.total_comprobaciones} comprobaciones exactas (sin llamar a Gemini)
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Cerrar informe de prueba"
            onClick={onCerrar}
            className="p-1.5 text-[#42646D] hover:text-[#0E323B] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Lista de discrepancias (si las hubiera) */}
        {informe.discrepancias.length > 0 ? (
          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-4 space-y-2">
            <h3 className="text-xs font-bold text-[#991B1B]">
              Informe de discrepancias ({informe.discrepancias.length})
            </h3>
            <ul className="space-y-1.5 text-xs text-[#7F1D1D]">
              {informe.discrepancias.map((d, idx) => (
                <li key={idx}>
                  <strong>{d.categoria}:</strong> esperado <code className="font-mono">{d.esperado}</code>, obtenido <code className="font-mono">{d.obtenido}</code>.
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="bg-[#F0FDF4] border border-[#86EFAC] rounded-lg px-4 py-3 text-xs text-[#14532D] font-medium">
            Informe de discrepancias: 0 diferencias encontradas. Todos los estados de hitos, trampas, silencios, momentos bisagra con puntuación, fortaleza, puntos ciegos y autocrítica de más coinciden exactamente con resultados_esperados.
          </div>
        )}

        {/* Tabla comparativa detallada */}
        <div className="overflow-x-auto border border-[#E8F0F2] rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FBFC] text-[#42646D] border-b border-[#E8F0F2]">
                <th className="py-2.5 px-3 font-semibold">Comprobación</th>
                <th className="py-2.5 px-3 font-semibold">Esperado</th>
                <th className="py-2.5 px-3 font-semibold">Obtenido por el motor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F0F2] font-mono">
              {Object.entries(esp.estados_hitos).map(([id, estEsp]) => (
                <tr key={id}>
                  <td className="py-2 px-3 font-sans font-medium text-[#0E323B]">
                    Estado {id}
                  </td>
                  <td className="py-2 px-3 text-[#42646D]">{estEsp}</td>
                  <td className="py-2 px-3 text-[#0E323B] font-semibold">
                    {res.estados_hitos[id]}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0E323B]">
                  Trampas detectadas
                </td>
                <td className="py-2 px-3 text-[#42646D]">
                  {esp.trampas_detectadas.join(', ') || 'ninguna'}
                </td>
                <td className="py-2 px-3 text-[#0E323B] font-semibold">
                  {res.trampas_detectadas.join(', ') || 'ninguna'}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0E323B]">
                  Silencios (&gt;20 s)
                </td>
                <td className="py-2 px-3 text-[#42646D] tabular-nums">
                  {esp.silencios
                    .map((s) => `${formatearMinuto(s.desde_s)}–${formatearMinuto(s.hasta_s)}`)
                    .join(', ')}
                </td>
                <td className="py-2 px-3 text-[#0E323B] font-semibold tabular-nums">
                  {res.silencios
                    .map((s) => `${formatearMinuto(s.desde_s)}–${formatearMinuto(s.hasta_s)}`)
                    .join(', ')}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0E323B]">
                  Bisagras y puntuación
                </td>
                <td className="py-2 px-3 text-[#42646D] tabular-nums">
                  {esp.bisagras
                    .map((b) => `${b.ref} (${b.puntuacion} pts, ${b.tiempo_ref_s}s)`)
                    .join(' · ')}
                </td>
                <td className="py-2 px-3 text-[#F26B1D] font-bold tabular-nums">
                  {res.bisagras
                    .map((b) => `${b.ref} (${b.puntuacion} pts, ${b.tiempo_ref_s}s)`)
                    .join(' · ')}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0E323B]">
                  Fortaleza
                </td>
                <td className="py-2 px-3 text-[#42646D]">{esp.fortaleza ?? 'ninguna'}</td>
                <td className="py-2 px-3 text-[#2EA1B1] font-bold">
                  {res.fortaleza?.ref ?? 'ninguna'}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0E323B]">
                  Puntos ciegos
                </td>
                <td className="py-2 px-3 text-[#42646D]">
                  {esp.puntos_ciegos.join(', ') || 'ninguno'}
                </td>
                <td className="py-2 px-3 text-[#0E323B] font-semibold">
                  {res.puntos_ciegos.map((p) => p.ref).join(', ') || 'ninguno'}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0E323B]">
                  Autocrítica de más
                </td>
                <td className="py-2 px-3 text-[#42646D]">
                  {esp.autocritica_de_mas.join(', ') || 'ninguna'}
                </td>
                <td className="py-2 px-3 text-[#0E323B] font-semibold">
                  {res.autocritica_de_mas.map((a) => a.ref).join(', ') || 'ninguna'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCerrar}
            className="px-4 py-2 text-xs font-semibold text-[#42646D] hover:text-[#0E323B] cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={onVerEnCajaNegra}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#2EA1B1] hover:bg-[#227F8C] rounded-lg transition-colors cursor-pointer"
          >
            Inspeccionar S1 en la caja negra →
          </button>
        </div>
      </div>
    </div>
  );
};
