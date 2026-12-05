export type RolHablante = 'Residente' | 'Equipo' | 'Tutor';

export type TipoMarcador = 'bien_hecho' | 'duda' | 'bloqueo' | 'bucle_cerrado';

export type TipoEvidencia = 'cumple' | 'parcial' | 'contradice';

export type EstadoHito =
  | 'hecho'
  | 'parcial'
  | 'tarde'
  | 'contradice'
  | 'no detectado'
  | 'fuera de grabación';

export type ValoracionResidente = 'positiva' | 'negativa';

export interface HitoEsperado {
  id: string;
  texto: string;
  ventana_min: [number, number];
  explicacion: string;
}

export interface TrampaEsperada {
  id: string;
  texto: string;
  motivo: string;
}

export interface ComunicacionEsperada {
  id: string;
  texto: string;
  explicacion: string;
}

export interface ActividadBoxCero {
  titulo: string;
  tipo: 'documento' | 'vídeo' | 'herramienta';
  recurso: string;
  url?: string;
}

export interface EscenarioSimulacion {
  id: string;
  simulacion: string;
  titulo: string;
  resumen_clinico: string;
  duracion_estimada_min: number;
  actividad: ActividadBoxCero;
  hitos: HitoEsperado[];
  trampas: TrampaEsperada[];
  comunicacion: ComunicacionEsperada[];
}

export interface LineasEsperadasData {
  version: string;
  enlace_pasaporte: string;
  escenarios: EscenarioSimulacion[];
}

export interface SegmentoTranscripcion {
  id?: string;
  inicio_s: number;
  fin_s: number;
  hablante: string; // "Hablante 1", "Residente", "Equipo", "Tutor"
  texto: string;
}

export interface MarcadorTutor {
  id?: string;
  t_s: number;
  tipo: TipoMarcador;
  nota?: string;
}

export interface Evidencia {
  id?: string;
  ref: string; // H1, T1, C1...
  t_s: number;
  tipo: TipoEvidencia;
  cita: string;
  estado_revision?: 'pendiente' | 'confirmada' | 'rechazada';
  origen?: 'gemini' | 'manual' | 'prueba';
}

export interface EvidenciaDescartada {
  evidencia: Evidencia;
  razon: string;
}

export interface AutoevaluacionResidente {
  que_fue_bien: string;
  que_cambiarias: string;
  momento_mas_dificil: string;
}

export interface MapaEspejoItem {
  ref: string;
  valoracion_residente: ValoracionResidente;
}

export interface SilencioTrasPregunta {
  desde_s: number;
  hasta_s: number;
  pregunta_texto?: string;
}

export interface CandidatoBisagra {
  ref: string;
  categoria: 'hito' | 'trampa';
  estado: EstadoHito | 'trampa';
  tiempo_ref_s: number;
  puntuacion: number;
  desglose: {
    base: number;
    marcador: number;
    silencio: number;
  };
  cita_principal?: string;
  texto_clinico: string;
  explicacion_o_motivo: string;
}

export interface ResultadoHito {
  hito: HitoEsperado;
  estado: EstadoHito;
  tiempo_ref_s: number;
  evidencias: Evidencia[];
}

export interface ResultadoTrampa {
  trampa: TrampaEsperada;
  detectada: boolean;
  tiempo_ref_s: number | null;
  evidencias: Evidencia[];
}

export interface ResultadoMotor {
  duracion_s: number;
  hitos: ResultadoHito[];
  estados_hitos: Record<string, EstadoHito>;
  trampas: ResultadoTrampa[];
  trampas_detectadas: string[];
  evidencias_validas: Evidencia[];
  evidencias_descartadas: EvidenciaDescartada[];
  silencios: SilencioTrasPregunta[];
  candidatos_bisagra: CandidatoBisagra[];
  bisagras: CandidatoBisagra[];
  fortaleza: {
    ref: string;
    tiempo_ref_s: number;
    con_marcador_bien_hecho: boolean;
    cita_principal?: string;
    texto_clinico: string;
    explicacion: string;
  } | null;
  puntos_ciegos: CandidatoBisagra[];
  autocritica_de_mas: {
    ref: string;
    tiempo_ref_s: number;
    texto_clinico: string;
    explicacion: string;
  }[];
}

export interface GuionPEARLS {
  reacciones: string;
  descripcion: {
    pregunta_residente: string;
    resumen_neutro_tutor: string;
  };
  analisis: {
    fortaleza_texto: string;
    bisagras_advocacy_inquiry: {
      ref: string;
      minuto_label: string;
      vi_que: string;
      me_preocupo_porque: string;
      pregunta_indagacion: string;
    }[];
    preguntas_puntos_ciegos: {
      ref: string;
      pregunta: string;
    }[];
    reconocimiento_autocritica: string;
  };
  aplicacion: [string, string];
  mensajes_clave: {
    frase: string;
    origen_ref: string;
    origen_campo: 'texto' | 'explicacion' | 'motivo';
  }[];
}

export interface PasoSiguienteCierre {
  accion: string;
  actividad_box_cero: string;
  tipo_recurso: 'documento' | 'vídeo' | 'herramienta';
  url: string;
}

export interface CierreDebriefing {
  comentario_residente: string;
  pasos_siguientes: [PasoSiguienteCierre, PasoSiguienteCierre];
}

export interface ResumenGuardado {
  id: string;
  fecha: string;
  iniciales_residente: string;
  escenario_id: string;
  escenario_titulo: string;
  simulacion: string;
  fortaleza_ref: string | null;
  bisagras_refs: string[];
  comentario_residente: string;
  pasos_siguientes: PasoSiguienteCierre[];
  guardado_en: string;
}

export interface PruebaAceptacionFixture {
  escenario_id: string;
  iniciales_residente: string;
  fecha: string;
  duracion_s: number;
  transcripcion: SegmentoTranscripcion[];
  marcadores_tutor: MarcadorTutor[];
  evidencias: Evidencia[];
  autoevaluacion: AutoevaluacionResidente;
  espejo_mapeado: MapaEspejoItem[];
  resultados_esperados: {
    estados_hitos: Record<string, EstadoHito>;
    trampas_detectadas: string[];
    silencios: { desde_s: number; hasta_s: number }[];
    bisagras: { ref: string; puntuacion: number; tiempo_ref_s: number }[];
    fortaleza: string | null;
    puntos_ciegos: string[];
    autocritica_de_mas: string[];
  };
}

export interface DiscrepanciaPrueba {
  categoria: string;
  esperado: string;
  obtenido: string;
}

export interface InformePruebaAceptacion {
  superada: boolean;
  total_comprobaciones: number;
  comprobaciones_ok: number;
  discrepancias: DiscrepanciaPrueba[];
  resultado_motor: ResultadoMotor;
}

export type PasoPantalla =
  | 'preparar'
  | 'grabar'
  | 'espejo'
  | 'procesar'
  | 'revisar'
  | 'guion'
  | 'cierre';
