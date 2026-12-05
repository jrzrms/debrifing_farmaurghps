import type {
  CandidatoBisagra,
  CierreDebriefing,
  DiscrepanciaPrueba,
  EscenarioSimulacion,
  EstadoHito,
  Evidencia,
  EvidenciaDescartada,
  GuionPEARLS,
  InformePruebaAceptacion,
  MapaEspejoItem,
  MarcadorTutor,
  PruebaAceptacionFixture,
  ResultadoHito,
  ResultadoMotor,
  ResultadoTrampa,
  SegmentoTranscripcion,
  SilencioTrasPregunta,
} from '../types';

export const ENLACE_PASAPORTE_BOX_CERO =
  'https://claude.ai/artifact/TQnjr8LjaRBVJJhrE24b2S#pasaporte';

/**
 * Normaliza un texto para comparación literal de citas:
 * minúsculas, sin acentos/diacríticos, sin signos de puntuación y espacios colapsados.
 */
export function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Comprueba si la cita literal aparece en la transcripción ignorando mayúsculas,
 * acentos y signos de puntuación.
 */
export function citaExisteEnTranscripcion(
  cita: string,
  transcripcion: SegmentoTranscripcion[],
): boolean {
  const citaNorm = normalizarTexto(cita);
  if (!citaNorm) return false;

  for (const seg of transcripcion) {
    if (normalizarTexto(seg.texto).includes(citaNorm)) {
      return true;
    }
  }

  const textoCompletoNorm = normalizarTexto(
    transcripcion.map((s) => s.texto).join(' '),
  );
  return textoCompletoNorm.includes(citaNorm);
}

/**
 * Formatea segundos en formato mm:ss.
 */
export function formatearMinuto(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  const min = Math.floor(s / 60);
  const seg = s % 60;
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
}

/**
 * Detecta silencios tras pregunta del Equipo:
 * segmento del Equipo con «?» seguido de > 20 s sin que hable el Residente.
 */
export function detectarSilencios(
  transcripcion: SegmentoTranscripcion[],
  duracion_s: number,
): SilencioTrasPregunta[] {
  const ordenados = [...transcripcion].sort(
    (a, b) => a.inicio_s - b.inicio_s || a.fin_s - b.fin_s,
  );

  const silencios: SilencioTrasPregunta[] = [];

  for (let i = 0; i < ordenados.length; i++) {
    const seg = ordenados[i];
    if (seg.hablante !== 'Equipo' || !seg.texto.includes('?')) {
      continue;
    }

    const siguienteResidente = ordenados.find(
      (cand, idx) =>
        idx > i && cand.hablante === 'Residente' && cand.inicio_s >= seg.fin_s,
    );

    const desde_s = seg.fin_s;
    const hasta_s = siguienteResidente ? siguienteResidente.inicio_s : duracion_s;

    if (hasta_s - desde_s > 20) {
      silencios.push({
        desde_s,
        hasta_s,
        pregunta_texto: seg.texto,
      });
    }
  }

  return silencios;
}

export interface EntradaMotor {
  escenario: EscenarioSimulacion;
  transcripcion: SegmentoTranscripcion[];
  marcadores_tutor: MarcadorTutor[];
  evidencias: Evidencia[];
  espejo_mapeado: MapaEspejoItem[];
  duracion_s?: number;
}

/**
 * Motor determinista de reconstrucción de la caja negra.
 * La IA nunca puntúa ni calcula estados: todo se computa aquí con reglas explícitas.
 */
export function evaluarMotorDebriefing(entrada: EntradaMotor): ResultadoMotor {
  const {
    escenario,
    transcripcion,
    marcadores_tutor,
    evidencias,
    espejo_mapeado,
  } = entrada;

  const maxSeg = transcripcion.reduce((acc, s) => Math.max(acc, s.fin_s), 0);
  const maxMarc = marcadores_tutor.reduce((acc, m) => Math.max(acc, m.t_s), 0);
  const maxEv = evidencias.reduce((acc, e) => Math.max(acc, e.t_s), 0);

  const duracion_s =
    entrada.duracion_s && entrada.duracion_s > 0
      ? entrada.duracion_s
      : Math.max(maxSeg, maxMarc, maxEv, escenario.duracion_estimada_min * 60);

  // 1. Validar citas literales (descartar evidencias cuya cita no existe en la transcripción)
  const evidencias_validas: Evidencia[] = [];
  const evidencias_descartadas: EvidenciaDescartada[] = [];

  for (const ev of evidencias) {
    if (ev.estado_revision === 'rechazada') {
      continue;
    }
    if (!citaExisteEnTranscripcion(ev.cita, transcripcion)) {
      evidencias_descartadas.push({
        evidencia: ev,
        razon: 'La cita literal no aparece en la transcripción.',
      });
      continue;
    }
    evidencias_validas.push(ev);
  }

  // 2. Silencios tras pregunta
  const silencios = detectarSilencios(transcripcion, duracion_s);

  // 3. Estado de cada hito
  const hitosResultado: ResultadoHito[] = [];
  const estados_hitos: Record<string, EstadoHito> = {};

  for (const hito of escenario.hitos) {
    const a = hito.ventana_min[0] * 60;
    const b = hito.ventana_min[1] * 60;
    const evsHito = evidencias_validas
      .filter((e) => e.ref === hito.id)
      .sort((x, y) => x.t_s - y.t_s);

    let estado: EstadoHito;
    let tiempo_ref_s: number;

    if (evsHito.some((e) => e.tipo === 'contradice')) {
      estado = 'contradice';
      tiempo_ref_s = evsHito[0].t_s;
    } else if (evsHito.length > 0) {
      const tMasTemprana = evsHito[0].t_s;
      tiempo_ref_s = tMasTemprana;
      if (tMasTemprana > b) {
        estado = 'tarde';
      } else if (evsHito.every((e) => e.tipo === 'parcial')) {
        estado = 'parcial';
      } else {
        estado = 'hecho';
      }
    } else {
      tiempo_ref_s = b;
      if (a > duracion_s) {
        estado = 'fuera de grabación';
      } else {
        estado = 'no detectado';
      }
    }

    estados_hitos[hito.id] = estado;
    hitosResultado.push({
      hito,
      estado,
      tiempo_ref_s,
      evidencias: evsHito,
    });
  }

  // 4. Trampas detectadas
  const trampasResultado: ResultadoTrampa[] = escenario.trampas.map((trampa) => {
    const evsTrampa = evidencias_validas
      .filter((e) => e.ref === trampa.id)
      .sort((x, y) => x.t_s - y.t_s);
    return {
      trampa,
      detectada: evsTrampa.length > 0,
      tiempo_ref_s: evsTrampa.length > 0 ? evsTrampa[0].t_s : null,
      evidencias: evsTrampa,
    };
  });

  const trampas_detectadas = trampasResultado
    .filter((t) => t.detectada)
    .map((t) => t.trampa.id);

  // 5. Momentos bisagra
  const calcularBonos = (ref_t: number) => {
    const tieneMarcadorDudaBloqueo = marcadores_tutor.some(
      (m) =>
        (m.tipo === 'duda' || m.tipo === 'bloqueo') &&
        Math.abs(m.t_s - ref_t) <= 60,
    );
    const tieneSilencioSolapado = silencios.some(
      (s) => s.desde_s <= ref_t + 60 && s.hasta_s >= ref_t - 60,
    );
    return {
      marcador: tieneMarcadorDudaBloqueo ? 2 : 0,
      silencio: tieneSilencioSolapado ? 1 : 0,
    };
  };

  const candidatos_bisagra: CandidatoBisagra[] = [];

  for (const hr of hitosResultado) {
    let base = 0;
    if (hr.estado === 'contradice') base = 3;
    else if (hr.estado === 'no detectado') base = 2;
    else if (hr.estado === 'tarde') base = 1;
    else continue;

    const bonos = calcularBonos(hr.tiempo_ref_s);
    candidatos_bisagra.push({
      ref: hr.hito.id,
      categoria: 'hito',
      estado: hr.estado,
      tiempo_ref_s: hr.tiempo_ref_s,
      puntuacion: base + bonos.marcador + bonos.silencio,
      desglose: {
        base,
        marcador: bonos.marcador,
        silencio: bonos.silencio,
      },
      cita_principal: hr.evidencias[0]?.cita,
      texto_clinico: hr.hito.texto,
      explicacion_o_motivo: hr.hito.explicacion,
    });
  }

  for (const tr of trampasResultado) {
    if (!tr.detectada || tr.tiempo_ref_s === null) continue;
    const base = 3;
    const bonos = calcularBonos(tr.tiempo_ref_s);
    candidatos_bisagra.push({
      ref: tr.trampa.id,
      categoria: 'trampa',
      estado: 'trampa',
      tiempo_ref_s: tr.tiempo_ref_s,
      puntuacion: base + bonos.marcador + bonos.silencio,
      desglose: {
        base,
        marcador: bonos.marcador,
        silencio: bonos.silencio,
      },
      cita_principal: tr.evidencias[0]?.cita,
      texto_clinico: tr.trampa.texto,
      explicacion_o_motivo: tr.trampa.motivo,
    });
  }

  const candidatosOrdenados = [...candidatos_bisagra].sort(
    (a, b) =>
      b.puntuacion - a.puntuacion ||
      a.tiempo_ref_s - b.tiempo_ref_s ||
      a.ref.localeCompare(b.ref),
  );

  const bisagras = candidatosOrdenados.slice(0, 3);

  // 6. Fortaleza: primer hito «hecho» con marcador «bien_hecho» a <= 60 s; si no, primer hito «hecho»
  const hitosHechos = hitosResultado
    .filter((hr) => hr.estado === 'hecho')
    .sort((a, b) => a.tiempo_ref_s - b.tiempo_ref_s);

  let fortaleza: ResultadoMotor['fortaleza'] = null;
  if (hitosHechos.length > 0) {
    const conMarcador = hitosHechos.find((hr) =>
      marcadores_tutor.some(
        (m) =>
          m.tipo === 'bien_hecho' && Math.abs(m.t_s - hr.tiempo_ref_s) <= 60,
      ),
    );
    const elegido = conMarcador ?? hitosHechos[0];
    fortaleza = {
      ref: elegido.hito.id,
      tiempo_ref_s: elegido.tiempo_ref_s,
      con_marcador_bien_hecho: Boolean(conMarcador),
      cita_principal: elegido.evidencias[0]?.cita,
      texto_clinico: elegido.hito.texto,
      explicacion: elegido.hito.explicacion,
    };
  }

  // 7. Puntos ciegos: candidatos a bisagra que el residente no menciona en el espejo, ordenados por tiempo
  const refsMencionadasEspejo = new Set(espejo_mapeado.map((m) => m.ref));
  const puntos_ciegos = candidatos_bisagra
    .filter((c) => !refsMencionadasEspejo.has(c.ref))
    .sort((a, b) => a.tiempo_ref_s - b.tiempo_ref_s || a.ref.localeCompare(b.ref));

  // 8. Autocrítica de más: hitos valorados como negativos en el espejo cuyo estado es «hecho»
  const refsNegativasEspejo = new Set(
    espejo_mapeado
      .filter((m) => m.valoracion_residente === 'negativa')
      .map((m) => m.ref),
  );

  const autocritica_de_mas = hitosResultado
    .filter((hr) => hr.estado === 'hecho' && refsNegativasEspejo.has(hr.hito.id))
    .sort((a, b) => a.tiempo_ref_s - b.tiempo_ref_s)
    .map((hr) => ({
      ref: hr.hito.id,
      tiempo_ref_s: hr.tiempo_ref_s,
      texto_clinico: hr.hito.texto,
      explicacion: hr.hito.explicacion,
    }));

  return {
    duracion_s,
    hitos: hitosResultado,
    estados_hitos,
    trampas: trampasResultado,
    trampas_detectadas,
    evidencias_validas,
    evidencias_descartadas,
    silencios,
    candidatos_bisagra: candidatosOrdenados,
    bisagras,
    fortaleza,
    puntos_ciegos,
    autocritica_de_mas,
  };
}

/**
 * Ejecuta la prueba de aceptación comparando la salida del motor determinista
 * frente a resultados_esperados y devuelve el informe de discrepancias.
 */
export function ejecutarPruebaAceptacion(
  fixture: PruebaAceptacionFixture,
  escenario: EscenarioSimulacion,
): InformePruebaAceptacion {
  const resultado_motor = evaluarMotorDebriefing({
    escenario,
    transcripcion: fixture.transcripcion,
    marcadores_tutor: fixture.marcadores_tutor,
    evidencias: fixture.evidencias,
    espejo_mapeado: fixture.espejo_mapeado,
    duracion_s: fixture.duracion_s,
  });

  const esperados = fixture.resultados_esperados;
  const discrepancias: DiscrepanciaPrueba[] = [];
  let total = 0;

  // 1. Estado de cada hito
  for (const [hitoId, estadoEsperado] of Object.entries(esperados.estados_hitos)) {
    total++;
    const obtenido = resultado_motor.estados_hitos[hitoId];
    if (obtenido !== estadoEsperado) {
      discrepancias.push({
        categoria: `Estado de hito ${hitoId}`,
        esperado: estadoEsperado,
        obtenido: obtenido ?? '(ausente)',
      });
    }
  }

  // 2. Trampas detectadas
  total++;
  const trampasEsp = [...esperados.trampas_detectadas].sort().join(', ');
  const trampasObt = [...resultado_motor.trampas_detectadas].sort().join(', ');
  if (trampasEsp !== trampasObt) {
    discrepancias.push({
      categoria: 'Trampas detectadas',
      esperado: trampasEsp || '(ninguna)',
      obtenido: trampasObt || '(ninguna)',
    });
  }

  // 3. Silencios
  total++;
  const silEsp = JSON.stringify(
    esperados.silencios.map((s) => ({ desde_s: s.desde_s, hasta_s: s.hasta_s })),
  );
  const silObt = JSON.stringify(
    resultado_motor.silencios.map((s) => ({
      desde_s: s.desde_s,
      hasta_s: s.hasta_s,
    })),
  );
  if (silEsp !== silObt) {
    discrepancias.push({
      categoria: 'Silencios tras pregunta',
      esperado: silEsp,
      obtenido: silObt,
    });
  }

  // 4. Bisagras (orden, ref, puntuación y tiempo_ref_s)
  total++;
  const bisEsp = JSON.stringify(esperados.bisagras);
  const bisObt = JSON.stringify(
    resultado_motor.bisagras.map((b) => ({
      ref: b.ref,
      puntuacion: b.puntuacion,
      tiempo_ref_s: b.tiempo_ref_s,
    })),
  );
  if (bisEsp !== bisObt) {
    discrepancias.push({
      categoria: 'Momentos bisagra (orden y puntuación)',
      esperado: bisEsp,
      obtenido: bisObt,
    });
  }

  // 5. Fortaleza
  total++;
  const fortEsp = esperados.fortaleza;
  const fortObt = resultado_motor.fortaleza?.ref ?? null;
  if (fortEsp !== fortObt) {
    discrepancias.push({
      categoria: 'Fortaleza',
      esperado: fortEsp ?? '(ninguna)',
      obtenido: fortObt ?? '(ninguna)',
    });
  }

  // 6. Puntos ciegos
  total++;
  const pcEsp = JSON.stringify(esperados.puntos_ciegos);
  const pcObt = JSON.stringify(resultado_motor.puntos_ciegos.map((p) => p.ref));
  if (pcEsp !== pcObt) {
    discrepancias.push({
      categoria: 'Puntos ciegos',
      esperado: pcEsp,
      obtenido: pcObt,
    });
  }

  // 7. Autocrítica de más
  total++;
  const acEsp = JSON.stringify(esperados.autocritica_de_mas);
  const acObt = JSON.stringify(
    resultado_motor.autocritica_de_mas.map((a) => a.ref),
  );
  if (acEsp !== acObt) {
    discrepancias.push({
      categoria: 'Autocrítica de más',
      esperado: acEsp,
      obtenido: acObt,
    });
  }

  return {
    superada: discrepancias.length === 0,
    total_comprobaciones: total,
    comprobaciones_ok: total - discrepancias.length,
    discrepancias,
    resultado_motor,
  };
}

/**
 * Construye un guion PEARLS determinista (sin añadir contenido clínico nuevo)
 * útil como respaldo manual si Gemini no está disponible o para la demostración guiada.
 */
export function construirGuionPEARLSDeterminista(
  escenario: EscenarioSimulacion,
  resultado: ResultadoMotor,
): GuionPEARLS {
  const fortalezaTexto = resultado.fortaleza
    ? `En el minuto ${formatearMinuto(resultado.fortaleza.tiempo_ref_s)} se registró ${resultado.fortaleza.ref}${
        resultado.fortaleza.cita_principal
          ? ` («${resultado.fortaleza.cita_principal}»)`
          : ''
      }. ${resultado.fortaleza.explicacion} ¿Qué te ayudó a priorizarlo en ese momento?`
    : 'Revisemos juntos qué momento sentiste con mayor claridad y seguridad durante el caso.';

  const bisagrasAI = resultado.bisagras.map((b) => {
    const min = formatearMinuto(b.tiempo_ref_s);
    const viQue = b.cita_principal
      ? `Vi que en el minuto ${min} dijiste: «${b.cita_principal}».`
      : `Vi que al llegar al minuto ${min} no quedó registrado de forma audible: «${b.texto_clinico}».`;
    return {
      ref: b.ref,
      minuto_label: min,
      vi_que: viQue,
      me_preocupo_porque: `Me preocupó porque ${b.explicacion_o_motivo.charAt(0).toLowerCase()}${b.explicacion_o_motivo.slice(1)}`,
      pregunta_indagacion: '¿Qué tenías en mente en ese momento?',
    };
  });

  const preguntasPuntosCiegos = resultado.puntos_ciegos.map((pc) => ({
    ref: pc.ref,
    pregunta: `En el minuto ${formatearMinuto(pc.tiempo_ref_s)} apareció un punto relevante relacionado con ${pc.ref} («${pc.texto_clinico}») que no surgió en tu reflexión inicial. ¿Cómo lo viviste durante la simulación?`,
  }));

  const reconocimientoAutocritica =
    resultado.autocritica_de_mas.length > 0
      ? `Has valorado con exigencia ${resultado.autocritica_de_mas
          .map((a) => `${a.ref} (minuto ${formatearMinuto(a.tiempo_ref_s)})`)
          .join(' y ')}, aunque en la grabación queda registrado dentro de ventana. Merece la pena reconocer ese paso resuelto a tiempo.`
      : '';

  const mensajesCandidatos: GuionPEARLS['mensajes_clave'] = [];
  for (const b of resultado.bisagras.slice(0, 2)) {
    mensajesCandidatos.push({
      frase: b.explicacion_o_motivo,
      origen_ref: b.ref,
      origen_campo: b.categoria === 'trampa' ? 'motivo' : 'explicacion',
    });
  }
  if (resultado.fortaleza && mensajesCandidatos.length < 3) {
    mensajesCandidatos.push({
      frase: resultado.fortaleza.explicacion,
      origen_ref: resultado.fortaleza.ref,
      origen_campo: 'explicacion',
    });
  }
  if (mensajesCandidatos.length < 2 && escenario.hitos[0]) {
    mensajesCandidatos.push({
      frase: escenario.hitos[0].explicacion,
      origen_ref: escenario.hitos[0].id,
      origen_campo: 'explicacion',
    });
  }

  return {
    reacciones:
      'Antes de entrar en detalles, ¿cómo te has sentido durante la simulación y qué es lo primero que te viene a la cabeza?',
    descripcion: {
      pregunta_residente:
        '¿Podrías resumirme en un minuto cómo evolucionó el caso desde la prealerta hasta el cierre y cuáles fueron tus principales decisiones?',
      resumen_neutro_tutor: `${escenario.resumen_clinico} Durante ${formatearMinuto(
        resultado.duracion_s,
      )} se revisaron ${resultado.hitos.length} hitos clínicos y ${
        resultado.trampas_detectadas.length
      } situación(es) de trampa, con ${
        resultado.silencios.length
      } silencio(s) prolongado(s) tras pregunta del equipo.`,
    },
    analisis: {
      fortaleza_texto: fortalezaTexto,
      bisagras_advocacy_inquiry: bisagrasAI,
      preguntas_puntos_ciegos: preguntasPuntosCiegos,
      reconocimiento_autocritica: reconocimientoAutocritica,
    },
    aplicacion: [
      'En tu próxima guardia de Urgencias ante un escenario similar, ¿qué verificación concreta incorporarías en los primeros dos minutos?',
      '¿Qué frase breve o recurso de apoyo te ayudaría a compartir tu razonamiento con el equipo si vuelve a aparecer un bloqueo?',
    ],
    mensajes_clave: mensajesCandidatos.slice(0, 3),
  };
}

/**
 * Genera una propuesta inicial de cierre (<= 200 palabras) referenciando la actividad de Box Cero.
 */
export function construirCierreDeterminista(
  escenario: EscenarioSimulacion,
  resultado: ResultadoMotor,
  enlacePasaporte: string = ENLACE_PASAPORTE_BOX_CERO,
): CierreDebriefing {
  const fortalezaFrase = resultado.fortaleza
    ? `Destaca positivamente el abordaje en ${resultado.fortaleza.ref} (min ${formatearMinuto(
        resultado.fortaleza.tiempo_ref_s,
      )}): ${resultado.fortaleza.texto_clinico}`
    : 'Se ha mantenido una implicación activa con el equipo durante toda la simulación.';

  const focoFrase =
    resultado.bisagras.length > 0
      ? `Como focos prioritarios de entrenamiento trabajamos ${resultado.bisagras
          .map((b) => `${b.ref} (min ${formatearMinuto(b.tiempo_ref_s)})`)
          .join(', ')} para reforzar la anticipación y la seguridad en momentos de alta carga cognitiva.`
      : 'Consolidamos la secuencia de verificación y la comunicación estructurada con el equipo.';

  const comentario = `${fortalezaFrase} ${focoFrase} Este registro tiene finalidad exclusivamente formativa para acompañar tu progreso en Urgencias.`;

  return {
    comentario_residente: comentario,
    pasos_siguientes: [
      {
        accion: `Revisar el contenido clave de ${escenario.actividad.titulo} centrándote en ${
          resultado.bisagras[0]?.ref ?? 'los hitos iniciales'
        }.`,
        actividad_box_cero: `${escenario.actividad.titulo} — ${escenario.actividad.recurso}`,
        tipo_recurso: escenario.actividad.tipo,
        url: enlacePasaporte,
      },
      {
        accion: `Practicar en la siguiente guardia la verificación en voz alta y volver a consultar el pasaporte de ${escenario.simulacion}.`,
        actividad_box_cero: `${escenario.actividad.titulo} (Pasaporte Box Cero)`,
        tipo_recurso: escenario.actividad.tipo,
        url: enlacePasaporte,
      },
    ],
  };
}

const TERMINOS_PROHIBIDOS = [
  /\bmal\b/i,
  /\bdeficiente\b/i,
  /\bp[eé]simo\b/i,
  /\bsuspenso\b/i,
  /\baprobado\b/i,
  /\bcalificaci[oó]n\b/i,
  /\bincompetente\b/i,
  /\b\d+\s*\/\s*10\b/i,
];

export function detectarTerminosProhibidos(texto: string): string[] {
  const encontrados: string[] = [];
  for (const regex of TERMINOS_PROHIBIDOS) {
    const match = texto.match(regex);
    if (match) {
      encontrados.push(match[0]);
    }
  }
  return Array.from(new Set(encontrados));
}

export function contarPalabras(texto: string): number {
  const limpio = texto.trim();
  if (!limpio) return 0;
  return limpio.split(/\s+/).length;
}
