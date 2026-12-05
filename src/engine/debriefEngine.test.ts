import test from 'node:test';
import assert from 'node:assert/strict';
import lineasData from '../data/lineas_esperadas.json';
import pruebaS1 from '../data/prueba_S1.json';
import type {
  EscenarioSimulacion,
  LineasEsperadasData,
  PruebaAceptacionFixture,
} from '../types';
import {
  citaExisteEnTranscripcion,
  construirCierreDeterminista,
  construirGuionPEARLSDeterminista,
  contarPalabras,
  detectarSilencios,
  detectarTerminosProhibidos,
  ejecutarPruebaAceptacion,
  evaluarMotorDebriefing,
  normalizarTexto,
} from './debriefEngine';
import { parsearTranscripcionManual, validarEscenariosJson } from '../utils/transcriptParser';

const lineas = lineasData as LineasEsperadasData;
const fixtureS1 = pruebaS1 as PruebaAceptacionFixture;
const escenarioS1 = lineas.escenarios.find((e) => e.id === 'S1') as EscenarioSimulacion;

test('normalizarTexto ignora mayúsculas, acentos y signos de puntuación', () => {
  assert.equal(
    normalizarTexto('¿Ácido Tranexámico, 1 g IV!'),
    'acido tranexamico 1 g iv',
  );
  assert.equal(
    normalizarTexto('  “Confirmó” — dosis y vía... '),
    'confirmo dosis y via',
  );
});

test('citaExisteEnTranscripcion acepta coincidencias sin tildes/puntuación y rechaza citas inventadas', () => {
  assert.equal(
    citaExisteEnTranscripcion(
      'cargo un gramo de acido tranexamico en cien de fisiologico',
      fixtureS1.transcripcion,
    ),
    true,
  );
  assert.equal(
    citaExisteEnTranscripcion(
      'preparo adrenalina 1 mg subcutánea ahora mismo',
      fixtureS1.transcripcion,
    ),
    false,
  );
});

test('evidencia cuya cita no aparece en la transcripción es descartada por el motor', () => {
  const resultado = evaluarMotorDebriefing({
    escenario: escenarioS1,
    transcripcion: fixtureS1.transcripcion,
    marcadores_tutor: [],
    evidencias: [
      {
        ref: 'H5',
        t_s: 300,
        tipo: 'cumple',
        cita: 'esta cita inventada no existe en la transcripcion',
      },
    ],
    espejo_mapeado: [],
    duracion_s: 480,
  });

  assert.equal(resultado.evidencias_validas.length, 0);
  assert.equal(resultado.evidencias_descartadas.length, 1);
  assert.equal(resultado.estados_hitos['H5'], 'no detectado');
});

test('detectarSilencios registra solo intervalos > 20s tras pregunta de Equipo e incluye silencio hasta fin de grabación', () => {
  const silencios = detectarSilencios(
    [
      { inicio_s: 0, fin_s: 10, hablante: 'Equipo', texto: '¿Dosis lista?' },
      { inicio_s: 30, fin_s: 35, hablante: 'Residente', texto: 'Sí.' }, // exactamente 20s -> NO cuenta (>20s)
      { inicio_s: 50, fin_s: 60, hablante: 'Equipo', texto: '¿Dilución preparada?' },
      // sin respuesta hasta fin_s = 120 -> 60s > 20s -> SÍ cuenta
    ],
    120,
  );

  assert.deepEqual(
    silencios.map((s) => ({ desde_s: s.desde_s, hasta_s: s.hasta_s })),
    [{ desde_s: 60, hasta_s: 120 }],
  );
});

test('Prueba de aceptación S1 obligatoria sale 100% superada sin discrepancias', () => {
  assert.ok(escenarioS1, 'Debe existir el escenario S1 en lineas_esperadas.json');
  const informe = ejecutarPruebaAceptacion(fixtureS1, escenarioS1);

  assert.deepEqual(informe.discrepancias, []);
  assert.equal(informe.superada, true);
  assert.equal(informe.comprobaciones_ok, informe.total_comprobaciones);
});

test('prioridad contradice sobre cumple y fortaleza sin marcador bien_hecho usa primer hito hecho', () => {
  const resultado = evaluarMotorDebriefing({
    escenario: escenarioS1,
    transcripcion: fixtureS1.transcripcion,
    marcadores_tutor: [],
    evidencias: [
      {
        ref: 'H1',
        t_s: 32,
        tipo: 'cumple',
        cita: '75 kilos estimados',
      },
      {
        ref: 'H4',
        t_s: 246,
        tipo: 'cumple',
        cita: 'noradrenalina en cincuenta',
      },
      {
        ref: 'H4',
        t_s: 248,
        tipo: 'contradice',
        cita: 'sin comprobar la concentración estándar',
      },
    ],
    espejo_mapeado: [],
    duracion_s: 480,
  });

  assert.equal(resultado.estados_hitos['H4'], 'contradice');
  assert.equal(resultado.fortaleza?.ref, 'H1');
  assert.equal(resultado.fortaleza?.con_marcador_bien_hecho, false);
});

test('guion PEARLS y cierre deterministas respetan límites y ausencia de términos prohibidos', () => {
  const informe = ejecutarPruebaAceptacion(fixtureS1, escenarioS1);
  const guion = construirGuionPEARLSDeterminista(escenarioS1, informe.resultado_motor);
  const cierre = construirCierreDeterminista(escenarioS1, informe.resultado_motor);

  const textoGuion = JSON.stringify(guion);
  assert.deepEqual(detectarTerminosProhibidos(textoGuion), []);
  assert.ok(contarPalabras(cierre.comentario_residente) <= 200);
  assert.equal(cierre.pasos_siguientes.length, 2);
  assert.ok(
    cierre.pasos_siguientes[0].url.includes(
      'https://claude.ai/artifact/TQnjr8LjaRBVJJhrE24b2S#pasaporte',
    ),
  );
});

test('parsearTranscripcionManual y validarEscenariosJson funcionan correctamente', () => {
  const segs = parsearTranscripcionManual(
    '[00:15] Equipo: ¿Tienes el tranexámico?\n[00:25] Residente: Sí, un gramo en cien mililitros.',
  );
  assert.equal(segs.length, 2);
  assert.equal(segs[0].inicio_s, 15);
  assert.equal(segs[0].hablante, 'Equipo');
  assert.equal(segs[1].hablante, 'Residente');

  const valid = validarEscenariosJson(JSON.stringify(escenarioS1));
  assert.equal(valid.ok, true);
  const invalid = validarEscenariosJson('{ "id": "X1" }');
  assert.equal(invalid.ok, false);
});
