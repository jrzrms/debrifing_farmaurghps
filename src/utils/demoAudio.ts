import type { SegmentoTranscripcion } from '../types';

/**
 * Genera un archivo WAV sintético ligero (8 kHz mono 8-bit) con tonos suaves
 * sincronizados a los segmentos de habla para que el modo de demostración
 * permita reproducir audio real en la línea de tiempo y en las repeticiones ±10 s.
 */
export function generarAudioDemoWav(
  duracion_s: number,
  segmentos: SegmentoTranscripcion[],
): Blob {
  const sampleRate = 8000;
  const numSamples = Math.max(sampleRate, Math.floor(duracion_s * sampleRate));
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  // Cabecera RIFF WAVE 8-bit PCM mono
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);

  // Rellenar silencio base (128 en PCM 8-bit unsigned)
  const samples = new Uint8Array(buffer, 44, numSamples);
  samples.fill(128);

  // Añadir tonos suaves y agradables en los tramos con voz (frecuencia distinta por rol)
  for (const seg of segmentos) {
    const startIdx = Math.max(0, Math.floor(seg.inicio_s * sampleRate));
    const endIdx = Math.min(numSamples, Math.floor(seg.fin_s * sampleRate));
    const freq =
      seg.hablante === 'Residente'
        ? 330
        : seg.hablante === 'Equipo'
          ? 262
          : 392;

    for (let i = startIdx; i < endIdx; i++) {
      const t = (i - startIdx) / sampleRate;
      const total = (endIdx - startIdx) / sampleRate;
      const env =
        Math.min(1, t / 0.08) * Math.min(1, Math.max(0, (total - t) / 0.08));
      // Modulación cadenciosa tipo señal acústica de referencia
      const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3.5 * t);
      const wave = Math.sin(2 * Math.PI * freq * t) * 20 * env * (0.35 + 0.65 * pulse);
      samples[i] = Math.max(0, Math.min(255, Math.round(128 + wave)));
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
