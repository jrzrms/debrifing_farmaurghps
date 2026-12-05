import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { GoogleGenAI, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const MODEL_MAIN = 'gemini-4-hydrogen';
const MAX_AUDIO_BYTES = 120 * 1024 * 1024; // 120 MB (hasta 60 min)
const FILES_API_THRESHOLD_BYTES = 12 * 1024 * 1024; // >12 MB usa Files API

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'video/webm',
]);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Falta configurar GEMINI_API_KEY en el servidor. Puedes continuar en modo manual o configurar la clave en Ajustes > Secretos.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizarMimeAudio(mimeRaw: string, filename: string): string {
  const base = (mimeRaw || '').split(';')[0].trim().toLowerCase();
  if (base === 'video/webm') return 'audio/webm';
  if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (ALLOWED_AUDIO_MIMES.has(base)) return base;

  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.m4a' || ext === '.mp4') return 'audio/mp4';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.ogg') return 'audio/ogg';
  return 'audio/webm';
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const extOk = ['.webm', '.mp3', '.m4a', '.mp4', '.wav', '.ogg'].includes(ext);
    if (ALLOWED_AUDIO_MIMES.has(baseMime) || extOk) {
      cb(null, true);
    } else {
      cb(new Error('Formato de audio no admitido. Usa webm, mp3, m4a o wav.'));
    }
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  /**
   * 1. Transcripción de audio con marcas de tiempo y diarización genérica ("Hablante 1", "Hablante 2"...)
   */
  app.post('/api/gemini/transcribe', upload.single('audio'), async (req, res) => {
    let tempFilePath: string | null = null;
    let uploadedFileName: string | null = null;

    try {
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        return res.status(400).json({
          error: 'No se recibió ningún archivo de audio para transcribir.',
        });
      }

      const ai = getAiClient();
      const mimeType = normalizarMimeAudio(file.mimetype, file.originalname);

      const promptInstruccion =
        'Transcribe literalmente en castellano esta simulación clínica de Farmacia Hospitalaria en Urgencias. ' +
        'Devuelve una lista ordenada de intervenciones con tiempos en segundos enteros (inicio_s, fin_s), ' +
        'etiqueta de hablante genérica ("Hablante 1", "Hablante 2", "Hablante 3"...) y el texto exacto dicho. ' +
        'Conserva los signos de interrogación "¿...?" cuando alguien haga una pregunta. ' +
        'No resumas, no evalúes y no inventes contenido clínico que no se escuche.';

      const config = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              inicio_s: {
                type: Type.NUMBER,
                description: 'Segundo de inicio del segmento desde el comienzo del audio.',
              },
              fin_s: {
                type: Type.NUMBER,
                description: 'Segundo de fin del segmento.',
              },
              hablante: {
                type: Type.STRING,
                description: 'Identificador genérico: Hablante 1, Hablante 2, Hablante 3...',
              },
              texto: {
                type: Type.STRING,
                description: 'Transcripción literal exacta en castellano.',
              },
            },
            required: ['inicio_s', 'fin_s', 'hablante', 'texto'],
          },
        },
      };

      let parts: Array<Record<string, unknown>>;

      if (file.buffer.length > FILES_API_THRESHOLD_BYTES) {
        // Subida mediante Gemini Files API para audios largos
        const safeExt = mimeType.includes('wav')
          ? '.wav'
          : mimeType.includes('mpeg')
            ? '.mp3'
            : mimeType.includes('mp4')
              ? '.m4a'
              : '.webm';
        tempFilePath = path.join(
          os.tmpdir(),
          `cajanegra-${crypto.randomUUID()}${safeExt}`,
        );
        await fs.writeFile(tempFilePath, file.buffer);

        const uploaded = await ai.files.upload({
          file: tempFilePath,
          config: { mimeType },
        });
        uploadedFileName = uploaded.name ?? null;

        let current = uploaded;
        let intentos = 0;
        while (current.state === 'PROCESSING' && intentos < 25) {
          await new Promise((r) => setTimeout(r, 1500));
          if (current.name) {
            current = await ai.files.get({ name: current.name });
          }
          intentos++;
        }

        if (current.state === 'FAILED' || !current.uri) {
          throw new Error('Gemini Files API no pudo procesar el archivo de audio.');
        }

        parts = [
          {
            fileData: {
              fileUri: current.uri,
              mimeType: current.mimeType ?? mimeType,
            },
          },
          { text: promptInstruccion },
        ];
      } else {
        parts = [
          {
            inlineData: {
              mimeType,
              data: file.buffer.toString('base64'),
            },
          },
          { text: promptInstruccion },
        ];
      }

      const response = await ai.models.generateContent({
        model: MODEL_MAIN,
        contents: [{ role: 'user', parts }],
        config,
      });

      const raw = (response.text ?? '[]').trim();
      const segmentos = JSON.parse(raw);
      return res.json({ segmentos });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error inesperado al transcribir el audio con Gemini.';
      return res.status(500).json({ error: msg });
    } finally {
      if (tempFilePath) {
        await fs.unlink(tempFilePath).catch(() => {});
      }
      if (uploadedFileName && process.env.GEMINI_API_KEY) {
        const cleanupAi = new GoogleGenAI({
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        await cleanupAi.files.delete({ name: uploadedFileName }).catch(() => {});
      }
    }
  });

  /**
   * 2. Localización de evidencias literales (sin puntuar ni juzgar)
   */
  app.post('/api/gemini/evidences', async (req, res) => {
    try {
      const { transcripcion, escenario } = req.body ?? {};
      if (!Array.isArray(transcripcion) || !escenario) {
        return res.status(400).json({
          error: 'Se requieren transcripcion y escenario válidos para localizar evidencias.',
        });
      }

      const ai = getAiClient();

      const systemInstruction =
        'Localiza solo lo que el residente dijo o hizo de forma audible. ' +
        'No valores la calidad. Si no hay evidencia de un hito, no lo incluyas. ' +
        'Cada cita debe ser estrictamente literal (copiada palabra por palabra de la transcripción) ' +
        'y tener 25 palabras como máximo. No añadas fármacos, dosis ni contenido clínico externo.';

      const prompt = JSON.stringify(
        {
          instrucciones:
            'Analiza la transcripción con roles y devuelve únicamente las evidencias audibles del Residente correspondientes a los ids H, T o C del escenario.',
          hitos: escenario.hitos,
          trampas: escenario.trampas,
          comunicacion: escenario.comunicacion,
          transcripcion,
        },
        null,
        2,
      );

      const response = await ai.models.generateContent({
        model: MODEL_MAIN,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                ref: {
                  type: Type.STRING,
                  description: 'Identificador exacto del hito (H1...), trampa (T1...) o comunicación (C1...).',
                },
                t_s: {
                  type: Type.NUMBER,
                  description: 'Segundo aproximado en el que el residente dice la cita.',
                },
                tipo: {
                  type: Type.STRING,
                  enum: ['cumple', 'parcial', 'contradice'],
                  description: 'Relación factual con el elemento: cumple, parcial o contradice.',
                },
                cita: {
                  type: Type.STRING,
                  description: 'Cita literal exacta de la transcripción, máximo 25 palabras.',
                },
              },
              required: ['ref', 't_s', 'tipo', 'cita'],
            },
          },
        },
      });

      const raw = (response.text ?? '[]').trim();
      const evidencias = JSON.parse(raw);
      return res.json({ evidencias });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error al localizar evidencias con Gemini.';
      return res.status(500).json({ error: msg });
    }
  });

  /**
   * 3. Mapa del espejo del residente
   */
  app.post('/api/gemini/mirror', async (req, res) => {
    try {
      const { autoevaluacion, escenario } = req.body ?? {};
      if (!autoevaluacion || !escenario) {
        return res.status(400).json({
          error: 'Se requieren las respuestas del espejo del residente y el escenario.',
        });
      }

      const ai = getAiClient();

      const systemInstruction =
        'Mapea únicamente los hitos (H) o trampas (T) del escenario que el residente menciona explícita o implícitamente en sus tres respuestas de reflexión. ' +
        'Indica si el residente lo valora de forma positiva o negativa según sus propias palabras. ' +
        'Si un hito o trampa no es mencionado por el residente, NO lo incluyas.';

      const prompt = JSON.stringify(
        {
          respuestas_residente: autoevaluacion,
          hitos: escenario.hitos,
          trampas: escenario.trampas,
        },
        null,
        2,
      );

      const response = await ai.models.generateContent({
        model: MODEL_MAIN,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                ref: {
                  type: Type.STRING,
                  description: 'ID del hito (H...) o trampa (T...) mencionado por el residente.',
                },
                valoracion_residente: {
                  type: Type.STRING,
                  enum: ['positiva', 'negativa'],
                  description: 'Cómo valora el residente ese aspecto en sus respuestas.',
                },
              },
              required: ['ref', 'valoracion_residente'],
            },
          },
        },
      });

      const raw = (response.text ?? '[]').trim();
      const espejo_mapeado = JSON.parse(raw);
      return res.json({ espejo_mapeado });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error al mapear el espejo del residente con Gemini.';
      return res.status(500).json({ error: msg });
    }
  });

  /**
   * 4. Redacción del guion PEARLS (estrictamente con elementos confirmados y textos del JSON)
   */
  app.post('/api/gemini/pearls', async (req, res) => {
    try {
      const { escenario, resultado_confirmado } = req.body ?? {};
      if (!escenario || !resultado_confirmado) {
        return res.status(400).json({
          error: 'Se requieren el escenario y los elementos confirmados para redactar el guion PEARLS.',
        });
      }

      const ai = getAiClient();

      const systemInstruction =
        'Eres un asistente de redacción para tutores de Farmacia Hospitalaria en Urgencias que preparan un debriefing formativo con el método PEARLS (20 minutos). ' +
        'REGLAS ESTRICTAS: ' +
        '1. Usa EXCLUSIVAMENTE los elementos confirmados proporcionados (bisagras, fortaleza, puntos ciegos, autocrítica de más), sus citas literales y los textos clínicos (texto, explicacion, motivo) del JSON. ' +
        '2. PROHIBIDO añadir dosis, fármacos, recomendaciones clínicas nuevas o datos que no figuren en el JSON. ' +
        '3. PROHIBIDO incluir notas numéricas, calificaciones o adjetivos de juicio sobre la persona (como "mal", "deficiente", "suspenso", "aprobado"). ' +
        '4. En cada bisagra usa el formato advocacy-inquiry exacto: "Vi que en el minuto X... [cita]" / "Me preocupó porque... [explicación o motivo del JSON]" / "¿Qué tenías en mente en ese momento?". ' +
        '5. En mensajes_clave devuelve 2 o 3 frases extraídas directamente de un campo texto, explicacion o motivo del JSON.';

      const prompt = JSON.stringify(
        {
          escenario: {
            titulo: escenario.titulo,
            resumen_clinico: escenario.resumen_clinico,
            hitos: escenario.hitos,
            trampas: escenario.trampas,
          },
          elementos_confirmados: {
            duracion_s: resultado_confirmado.duracion_s,
            fortaleza: resultado_confirmado.fortaleza,
            bisagras: resultado_confirmado.bisagras,
            puntos_ciegos: resultado_confirmado.puntos_ciegos,
            autocritica_de_mas: resultado_confirmado.autocritica_de_mas,
          },
        },
        null,
        2,
      );

      const response = await ai.models.generateContent({
        model: MODEL_MAIN,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reacciones: {
                type: Type.STRING,
                description: 'Pregunta abierta de 2 min para que el residente se desahogue.',
              },
              descripcion: {
                type: Type.OBJECT,
                properties: {
                  pregunta_residente: { type: Type.STRING },
                  resumen_neutro_tutor: {
                    type: Type.STRING,
                    description: 'Resumen neutro de 3 líneas para el tutor.',
                  },
                },
                required: ['pregunta_residente', 'resumen_neutro_tutor'],
              },
              analisis: {
                type: Type.OBJECT,
                properties: {
                  fortaleza_texto: { type: Type.STRING },
                  bisagras_advocacy_inquiry: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        ref: { type: Type.STRING },
                        minuto_label: { type: Type.STRING },
                        vi_que: { type: Type.STRING },
                        me_preocupo_porque: { type: Type.STRING },
                        pregunta_indagacion: { type: Type.STRING },
                      },
                      required: [
                        'ref',
                        'minuto_label',
                        'vi_que',
                        'me_preocupo_porque',
                        'pregunta_indagacion',
                      ],
                    },
                  },
                  preguntas_puntos_ciegos: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        ref: { type: Type.STRING },
                        pregunta: { type: Type.STRING },
                      },
                      required: ['ref', 'pregunta'],
                    },
                  },
                  reconocimiento_autocritica: { type: Type.STRING },
                },
                required: [
                  'fortaleza_texto',
                  'bisagras_advocacy_inquiry',
                  'preguntas_puntos_ciegos',
                  'reconocimiento_autocritica',
                ],
              },
              aplicacion: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Exactamente dos preguntas para trasladar lo aprendido a la guardia real.',
              },
              mensajes_clave: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    frase: { type: Type.STRING },
                    origen_ref: { type: Type.STRING },
                    origen_campo: {
                      type: Type.STRING,
                      enum: ['texto', 'explicacion', 'motivo'],
                    },
                  },
                  required: ['frase', 'origen_ref', 'origen_campo'],
                },
              },
            },
            required: [
              'reacciones',
              'descripcion',
              'analisis',
              'aplicacion',
              'mensajes_clave',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const guion = JSON.parse(raw);
      return res.json({ guion });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error al generar el guion PEARLS con Gemini.';
      return res.status(500).json({ error: msg });
    }
  });

  // Manejo de errores de multer (tamaño o formato de audio)
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err instanceof multer.MulterError) {
        return res.status(400).json({
          error:
            err.code === 'LIMIT_FILE_SIZE'
              ? 'El archivo de audio supera el límite máximo permitido (120 MB).'
              : `Error al recibir el archivo de audio: ${err.message}`,
        });
      }
      if (err instanceof Error) {
        return res.status(400).json({ error: err.message });
      }
      next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Caja negra · Debriefing aumentado activo en http://localhost:${PORT}`);
  });
}

startServer();
