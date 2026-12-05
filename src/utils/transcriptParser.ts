import type {
  EscenarioSimulacion,
  RolHablante,
  SegmentoTranscripcion,
} from '../types';

function normalizarRol(etiqueta: string): RolHablante | string {
  const l = etiqueta.trim().toLowerCase();
  if (l.includes('residente') || l === 'r' || l.includes('fir')) return 'Residente';
  if (
    l.includes('equipo') ||
    l.includes('medico') ||
    l.includes('médico') ||
    l.includes('enferm') ||
    l.includes('lider') ||
    l.includes('líder') ||
    l.includes('box')
  ) {
    return 'Equipo';
  }
  if (l.includes('tutor') || l.includes('facilitador') || l.includes('docente')) {
    return 'Tutor';
  }
  return etiqueta.trim() || 'Hablante 1';
}

/**
 * Parsea texto pegado en formato:
 * - [mm:ss] Hablante: texto
 * - mm:ss - Hablante: texto
 * - Informe copiado de herramientas Box Cero (líneas con marcas de tiempo o encabezados)
 */
export function parsearTranscripcionManual(
  entrada: string,
): SegmentoTranscripcion[] {
  const lineas = entrada
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const segmentos: SegmentoTranscripcion[] = [];
  let cursorS = 0;

  // Patrón principal: [mm:ss] Hablante: texto  o  [hh:mm:ss] Hablante: texto  o  mm:ss Hablante: texto
  const patronTiempo =
    /^\[?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]?\s*(?:[-–—]\s*)?([^:]{1,40}):\s*(.+)$/;
  // Patrón solo tiempo + texto (informe Box Cero)
  const patronSoloTiempo =
    /^\[?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]?\s*(?:[-–—]\s*)?(.+)$/;
  // Patrón solo Hablante: texto (sin marca de tiempo)
  const patronHablante = /^(Residente|Equipo|Tutor|Hablante\s*\d+|M[eé]dico|Enfermer[aí]a)\s*:\s*(.+)$/i;

  for (const linea of lineas) {
    // Ignorar separadores o cabeceras decorativas de informes Box Cero
    if (/^[-=─*#]{3,}$/.test(linea)) continue;
    if (/^(informe|resumen|box cero|fecha|escenario|simulaci[oó]n)\s*:/i.test(linea)) {
      continue;
    }

    const mTiempo = linea.match(patronTiempo);
    if (mTiempo) {
      const horas = mTiempo[1] ? Number(mTiempo[1]) : 0;
      const minutos = Number(mTiempo[2]);
      const segs = Number(mTiempo[3]);
      const inicio_s = horas * 3600 + minutos * 60 + segs;
      const hablante = normalizarRol(mTiempo[4]);
      const texto = mTiempo[5].trim();
      const durEstimada = Math.max(4, Math.min(25, Math.ceil(texto.split(/\s+/).length / 2.5)));
      segmentos.push({
        id: `seg-m-${segmentos.length + 1}`,
        inicio_s,
        fin_s: inicio_s + durEstimada,
        hablante,
        texto,
      });
      cursorS = inicio_s + durEstimada + 2;
      continue;
    }

    const mSoloTiempo = linea.match(patronSoloTiempo);
    if (mSoloTiempo) {
      const horas = mSoloTiempo[1] ? Number(mSoloTiempo[1]) : 0;
      const minutos = Number(mSoloTiempo[2]);
      const segs = Number(mSoloTiempo[3]);
      const inicio_s = horas * 3600 + minutos * 60 + segs;
      const texto = mSoloTiempo[4].trim();
      const durEstimada = Math.max(4, Math.min(25, Math.ceil(texto.split(/\s+/).length / 2.5)));
      segmentos.push({
        id: `seg-m-${segmentos.length + 1}`,
        inicio_s,
        fin_s: inicio_s + durEstimada,
        hablante: 'Residente',
        texto,
      });
      cursorS = inicio_s + durEstimada + 2;
      continue;
    }

    const mHablante = linea.match(patronHablante);
    if (mHablante) {
      const hablante = normalizarRol(mHablante[1]);
      const texto = mHablante[2].trim();
      const durEstimada = Math.max(5, Math.min(20, Math.ceil(texto.split(/\s+/).length / 2.5)));
      segmentos.push({
        id: `seg-m-${segmentos.length + 1}`,
        inicio_s: cursorS,
        fin_s: cursorS + durEstimada,
        hablante,
        texto,
      });
      cursorS += durEstimada + 4;
    }
  }

  // Ajustar fin_s para que no se solape innecesariamente con el inicio del siguiente segmento
  segmentos.sort((a, b) => a.inicio_s - b.inicio_s);
  for (let i = 0; i < segmentos.length - 1; i++) {
    if (segmentos[i].fin_s > segmentos[i + 1].inicio_s && segmentos[i + 1].inicio_s > segmentos[i].inicio_s) {
      segmentos[i].fin_s = segmentos[i + 1].inicio_s;
    }
  }

  return segmentos;
}

/**
 * Valida un JSON pegado por el tutor al pulsar «Añadir simulación».
 * Acepta un único EscenarioSimulacion o un array / objeto con { escenarios: [...] }.
 */
export function validarEscenariosJson(rawJson: string): {
  ok: true;
  escenarios: EscenarioSimulacion[];
} | {
  ok: false;
  error: string;
} {
  try {
    const parsed = JSON.parse(rawJson);
    const lista: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.escenarios)
        ? parsed.escenarios
        : [parsed];

    if (lista.length === 0) {
      return { ok: false, error: 'El bloque JSON no contiene ningún escenario.' };
    }

    const validos: EscenarioSimulacion[] = [];
    for (const item of lista) {
      const e = item as Partial<EscenarioSimulacion>;
      if (!e || typeof e !== 'object') {
        return { ok: false, error: 'Cada escenario debe ser un objeto JSON válido.' };
      }
      if (!e.id || !e.simulacion || !e.titulo) {
        return {
          ok: false,
          error: 'Cada escenario necesita los campos obligatorios: id, simulacion y titulo.',
        };
      }
      if (!Array.isArray(e.hitos) || e.hitos.length === 0) {
        return {
          ok: false,
          error: `El escenario ${e.id} debe incluir al menos un hito con id, texto, ventana_min y explicacion.`,
        };
      }
      for (const h of e.hitos) {
        if (
          !h.id ||
          !h.texto ||
          !h.explicacion ||
          !Array.isArray(h.ventana_min) ||
          h.ventana_min.length !== 2 ||
          typeof h.ventana_min[0] !== 'number' ||
          typeof h.ventana_min[1] !== 'number'
        ) {
          return {
            ok: false,
            error: `Formato inválido en hito del escenario ${e.id}. Revisa id, texto, ventana_min [a, b] y explicacion.`,
          };
        }
      }

      validos.push({
        id: String(e.id),
        simulacion: String(e.simulacion),
        titulo: String(e.titulo),
        resumen_clinico: String(e.resumen_clinico ?? ''),
        duracion_estimada_min: Number(e.duracion_estimada_min ?? 10),
        actividad: {
          titulo: String(e.actividad?.titulo ?? `Actividad Box Cero · ${e.simulacion}`),
          tipo:
            e.actividad?.tipo === 'vídeo' || e.actividad?.tipo === 'herramienta'
              ? e.actividad.tipo
              : 'documento',
          recurso: String(e.actividad?.recurso ?? 'Recurso del pasaporte Box Cero'),
        },
        hitos: e.hitos,
        trampas: Array.isArray(e.trampas) ? e.trampas : [],
        comunicacion: Array.isArray(e.comunicacion) ? e.comunicacion : [],
      });
    }

    return { ok: true, escenarios: validos };
  } catch {
    return {
      ok: false,
      error: 'No se pudo leer el JSON. Comprueba llaves, comillas y comas.',
    };
  }
}
