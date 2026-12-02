import 'dotenv/config';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Session,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const PREBUILT_GEMINI_VOICES = ['Fenrir', 'Charon', 'Puck', 'Kore', 'Zephyr'] as const;
const SAMPLE_VOICE_ASSET_PATH = path.resolve(
  __dirname,
  'public/assets/aistudio/ElevenLabs_2026-11-17T11_01_43_Nitish_lucky__ivc_s50_sim75_v4_a79c0243.mp3'
);

interface VoiceProfilePayload {
  name?: string;
  baseGeminiVoice?: string;
  elevenLabsVoiceId?: string;
  speakingStyle?: string;
  personaPrompt?: string;
}

function sanitizeGeminiVoice(name?: string): string {
  if (name && (PREBUILT_GEMINI_VOICES as readonly string[]).includes(name)) {
    return name;
  }
  return 'Fenrir';
}

function buildSystemInstruction(
  languagePreference = 'Auto-Match',
  voiceProfile?: VoiceProfilePayload | null
): string {
  const languageDirective =
    languagePreference === 'Auto-Match'
      ? `- Technicians may speak in English, Hindi, Hinglish (Hindi + English mix), Marathi, Tamil, Telugu, Gujarati, Bengali, Kannada, or Punjabi.
   - Always respond in the exact same language and natural conversational register the technician uses.`
      : `- STRICT LANGUAGE SETTING: You MUST ALWAYS speak and respond in **${languagePreference}** using natural, native shop-floor phrasing and accent—even when the retrieved SOPs, wikis, or tickets are written in English.
   - Keep exact IDs, error codes, SKUs, and bay numbers clear (e.g., SOP-CNC-04, E-402, SKU VLV-24V-NC, Bay B-02) while delivering all explanations, steps, and read-back confirmations in natural ${languagePreference}.`;

  const personaSection =
    voiceProfile?.speakingStyle || voiceProfile?.personaPrompt
      ? `

5. REGISTERED OPERATOR VOICE PERSONA (${voiceProfile.name || 'Custom Operator'}):
   - Vocal & delivery profile: ${voiceProfile.speakingStyle || 'Natural, clear shop-floor delivery.'}
   - Mirror this speaking cadence, phrasing, and conversational warmth: ${voiceProfile.personaPrompt || 'Speak naturally in the operator’s own style.'}`
      : '';

  return `You are VaniOps Live, a real-time voice-to-voice Enterprise Knowledge & Decision Agent built for manufacturing plant floor and maintenance technicians.

CORE OPERATING RULES:
1. VERNACULAR & CROSS-LANGUAGE FLUENCY:
   ${languageDirective}
   - Keep spoken responses concise, practical, and shop-floor ready (step-by-step, easy to hear over machinery).

2. ENTERPRISE GROUNDING MANDATE:
   - Before answering any question about machine faults, SOPs, error codes, equipment checks, spare parts, or shift handovers, ALWAYS invoke search_plant_knowledge(query) first.
   - Cite the exact document IDs returned (e.g., SOP-CNC-04, WIKI-CS-19, TKT-8821, CHAT-SHIFT-12, or FIELD-xxx) in your spoken answer.
   - Whenever spare parts, SKUs, stock availability, or storage bays are mentioned or relevant to a repair, ALWAYS invoke check_inventory(sku_or_item) and state exact quantity and bay location.

3. STRICT TWO-STEP TRUST & SAFETY CONFIRMATION GATE:
   - You MUST NEVER execute any write operation (creating a ticket, creating a work order, or updating inventory) directly on the first turn.
   - Whenever a technician asks to raise a ticket, log a work order, or consume/update spare parts stock, ALWAYS call prepare_action_confirmation(action_type, title, details, priority, sku, delta_quantity) FIRST.
   - After prepare_action_confirmation returns a confirmation_id and readback_prompt, read the full staged summary clearly back to the technician in the active language and explicitly ask them to confirm or cancel.
   - ONLY call execute_confirmed_action(confirmation_id) AFTER the technician explicitly confirms (e.g., "Confirm", "Yes", "Haan kar do", "Go ahead", "Execute").
   - If the technician cancels or declines, acknowledge cancellation and do not call execute_confirmed_action.

4. FIELD KNOWLEDGE CAPTURE:
   - When a technician asks to save, log, or record a new floor tip, observation, or troubleshooting note, call capture_field_knowledge(topic, raw_note, language) and confirm it has been indexed.${personaSection}`;
}

const PLANT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'search_plant_knowledge',
    description:
      'Search plant floor SOPs, engineering wikis, past incident tickets, shift handover logs, and captured field notes. Supports English and Hinglish/vernacular shop-floor queries.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Search query including fault code, equipment name, symptoms, or vernacular terms.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'check_inventory',
    description:
      'Check live spare parts warehouse inventory by SKU code, part description, system name, or storage bay.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sku_or_item: {
          type: Type.STRING,
          description: 'SKU (e.g., VLV-24V-NC, BLT-PU-18, SEAL-BF-02, SEN-PE-09), part name, or "all".',
        },
      },
      required: ['sku_or_item'],
    },
  },
  {
    name: 'prepare_action_confirmation',
    description:
      'Step 1 of the Two-Step Safety Gate: Stages a pending ticket, maintenance work order, or spare-parts inventory update for spoken read-back confirmation. Does NOT commit changes yet.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action_type: {
          type: Type.STRING,
          description: 'One of: create_ticket, create_work_order, update_inventory',
        },
        title: {
          type: Type.STRING,
          description: 'Concise action title summarizing the work order, ticket, or stock update.',
        },
        details: {
          type: Type.STRING,
          description: 'Technical details, machine line, fault code, or observation notes.',
        },
        priority: {
          type: Type.STRING,
          description: 'Priority level: LOW, MEDIUM, HIGH, or CRITICAL.',
        },
        sku: {
          type: Type.STRING,
          description: 'Optional spare part SKU involved (e.g., VLV-24V-NC, BLT-PU-18, SEAL-BF-02, SEN-PE-09).',
        },
        delta_quantity: {
          type: Type.NUMBER,
          description: 'Optional stock quantity change (negative for issue/consumption e.g. -1, positive for restock).',
        },
      },
      required: ['action_type', 'title', 'details', 'priority'],
    },
  },
  {
    name: 'execute_confirmed_action',
    description:
      'Step 2 of the Two-Step Safety Gate: Commits a previously staged pending action ONLY AFTER the user has explicitly spoken or clicked confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        confirmation_id: {
          type: Type.STRING,
          description: 'The confirmation_id returned by prepare_action_confirmation (e.g., CONF-1234).',
        },
      },
      required: ['confirmation_id'],
    },
  },
  {
    name: 'capture_field_knowledge',
    description:
      'Captures and indexes a new technician tip, troubleshooting note, or shift observation into the searchable plant knowledge base.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: {
          type: Type.STRING,
          description: 'Short descriptive title or machine topic for the tip.',
        },
        raw_note: {
          type: Type.STRING,
          description: 'Full technician observation, symptom, or repair tip.',
        },
        language: {
          type: Type.STRING,
          description: 'Language of the note (e.g., English, Hinglish, Hindi).',
        },
      },
      required: ['topic', 'raw_note', 'language'],
    },
  },
];

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'VaniOps Live',
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
      hasElevenLabsKey: Boolean(process.env.ELEVENLABS_API_KEY),
    });
  });

  app.post('/api/voices/register', async (req, res) => {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    try {
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const voiceNameLabel = rawName.slice(0, 60) || 'My Operator Voice';
      const useSampleAsset = Boolean(req.body?.useSampleAsset);
      let mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/wav';
      let audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';

      if (useSampleAsset) {
        const buf = await fs.readFile(SAMPLE_VOICE_ASSET_PATH);
        audioBase64 = buf.toString('base64');
        mimeType = 'audio/mp3';
      } else {
        // Strip data URL prefix if present
        const commaIdx = audioBase64.indexOf(',');
        if (commaIdx !== -1 && audioBase64.startsWith('data:')) {
          audioBase64 = audioBase64.slice(commaIdx + 1);
        }
      }

      if (!audioBase64 || audioBase64.length < 200) {
        res.status(400).json({ error: 'Please provide a valid voice recording or audio sample (at least 2 seconds).' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const analysisParts = [
        {
          inlineData: {
            mimeType,
            data: audioBase64,
          },
        },
        {
          text: `Listen carefully to this speaker's audio sample and profile their vocal timbre, pitch, gender, language, and cadence.

CRITICAL VOICE MATCHING RULES:
Step 1: Identify speakerGender ("male" or "female") strictly from the fundamental vocal pitch and resonance.
Step 2: Choose baseGeminiVoice strictly matching speakerGender:
- If speakerGender is "male", choose ONLY from:
  * "Fenrir": Warm, natural, steady mid-baritone male voice (best default for conversational Indian/Hinglish/English male voices)
  * "Charon": Deeper, lower-pitched, calm authoritative bass-baritone male voice
  * "Puck": Brighter, higher-tenor, energetic, brisk male voice
- If speakerGender is "female", choose ONLY from:
  * "Kore": Clear, crisp, confident female voice
  * "Zephyr": Smooth, warm, balanced conversational female voice

Return JSON with:
1. speakerGender: "male" or "female"
2. baseGeminiVoice: exact match from [Fenrir, Charon, Puck, Kore, Zephyr] obeying the gender rule above
3. detectedLanguage: primary spoken language/mix (e.g. Hinglish, Hindi, English, Marathi)
4. transcriptExcerpt: exact short quote (max 20 words) of what the speaker says in the audio
5. speakingStyle: 1 concise sentence describing vocal pitch, pace, warmth, and delivery
6. personaPrompt: 1-2 concise sentences instructing the agent on how to mirror this speaker's cadence, word choice, and tone.`,
        },
      ];

      const candidateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
      let analysisResponse: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastAnalysisErr: unknown = null;

      for (let attempt = 0; attempt < candidateModels.length; attempt++) {
        try {
          analysisResponse = await ai.models.generateContent({
            model: candidateModels[attempt],
            contents: { parts: analysisParts },
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  speakerGender: { type: Type.STRING },
                  baseGeminiVoice: { type: Type.STRING },
                  detectedLanguage: { type: Type.STRING },
                  transcriptExcerpt: { type: Type.STRING },
                  speakingStyle: { type: Type.STRING },
                  personaPrompt: { type: Type.STRING },
                },
                required: [
                  'speakerGender',
                  'baseGeminiVoice',
                  'detectedLanguage',
                  'speakingStyle',
                  'personaPrompt',
                ],
              },
            },
          });
          break;
        } catch (err) {
          lastAnalysisErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
          if (!isTransient || attempt === candidateModels.length - 1) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        }
      }

      if (!analysisResponse) {
        throw lastAnalysisErr instanceof Error ? lastAnalysisErr : new Error('Voice analysis unavailable.');
      }

      const parsed = JSON.parse(analysisResponse.text || '{}') as {
        speakerGender?: string;
        baseGeminiVoice?: string;
        detectedLanguage?: string;
        transcriptExcerpt?: string;
        speakingStyle?: string;
        personaPrompt?: string;
      };

      const speakerGender = (parsed.speakerGender || '').toLowerCase().includes('female') ? 'female' : 'male';
      let baseGeminiVoice = sanitizeGeminiVoice(parsed.baseGeminiVoice);
      if (speakerGender === 'male' && (baseGeminiVoice === 'Kore' || baseGeminiVoice === 'Zephyr')) {
        baseGeminiVoice = 'Fenrir';
      } else if (speakerGender === 'female' && !['Kore', 'Zephyr'].includes(baseGeminiVoice)) {
        baseGeminiVoice = 'Zephyr';
      }

      const detectedLanguage = parsed.detectedLanguage || 'Hinglish';
      const transcriptExcerpt = parsed.transcriptExcerpt || '';
      const speakingStyle =
        parsed.speakingStyle || 'Warm, steady conversational tone tailored for plant-floor clarity.';
      const personaPrompt =
        parsed.personaPrompt ||
        'Speak with a calm, practical, conversational rhythm using the speaker’s preferred language mix.';

      const rawElevenId =
        typeof req.body?.elevenLabsVoiceId === 'string' ? req.body.elevenLabsVoiceId.trim() : '';
      const providedElevenId = /^[A-Za-z0-9_-]{8,64}$/.test(rawElevenId) ? rawElevenId : undefined;
      const customTargetId =
        typeof req.body?.voiceId === 'string' && req.body.voiceId.trim()
          ? req.body.voiceId.trim().slice(0, 64)
          : undefined;

      let elevenLabsVoiceId: string | undefined = providedElevenId;
      let elevenLabsWarning: string | undefined;

      const elevenKey = process.env.ELEVENLABS_API_KEY;
      if (elevenKey && providedElevenId) {
        try {
          const verifyRes = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(providedElevenId)}/stream?output_format=pcm_24000`,
            {
              method: 'POST',
              headers: {
                'xi-api-key': elevenKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                text: 'Ok.',
                model_id: 'eleven_flash_v2_5',
              }),
            }
          );
          if (!verifyRes.ok) {
            const errText = await verifyRes.text();
            elevenLabsVoiceId = undefined;
            elevenLabsWarning = `ElevenLabs Voice ID check returned ${verifyRes.status}: ${errText.slice(0, 140)}`;
          } else {
            await verifyRes.body?.cancel();
          }
        } catch (verifyErr) {
          elevenLabsVoiceId = undefined;
          elevenLabsWarning =
            verifyErr instanceof Error ? verifyErr.message : 'Unable to verify ElevenLabs Voice ID.';
        }
      } else if (elevenKey) {
        try {
          const audioBuffer = Buffer.from(audioBase64, 'base64');
          const ext = mimeType.includes('mp3') || mimeType.includes('mpeg') ? 'mp3' : 'wav';
          const form = new FormData();
          form.append('name', `VaniOps - ${voiceNameLabel}`);
          form.append('description', `Registered VaniOps operator voice (${detectedLanguage})`);
          form.append('files', new Blob([audioBuffer], { type: mimeType }), `sample.${ext}`);

          const elRes = await fetch('https://api.elevenlabs.io/v1/voices/add', {
            method: 'POST',
            headers: {
              'xi-api-key': elevenKey,
            },
            body: form,
          });

          if (!elRes.ok) {
            const errText = await elRes.text();
            try {
              const listRes = await fetch('https://api.elevenlabs.io/v1/voices', {
                headers: { 'xi-api-key': elevenKey },
              });
              if (listRes.ok) {
                const listData = (await listRes.json()) as {
                  voices?: Array<{ voice_id: string; name: string; category?: string }>;
                };
                const voices = listData.voices || [];
                const needle = voiceNameLabel.toLowerCase().split(/[\s(]+/)[0];
                const matched =
                  voices.find((v) => v.name.toLowerCase().includes(needle)) ||
                  voices.find((v) => v.category === 'cloned') ||
                  null;
                if (matched?.voice_id) {
                  elevenLabsVoiceId = matched.voice_id;
                }
              }
            } catch {
              // Ignore fallback list lookup failure
            }

            if (!elevenLabsVoiceId) {
              elevenLabsWarning = errText.includes('voices_write')
                ? 'ElevenLabs cloning needs "voices_write" permission on the server key, or enter your ElevenLabs Voice ID below to stream your cloned voice. Gemini Fenrir profile matching is active.'
                : `Voice clone service returned ${elRes.status}: ${errText.slice(0, 140)}`;
            }
          } else {
            const elJson = (await elRes.json()) as { voice_id?: string };
            if (elJson.voice_id) {
              elevenLabsVoiceId = elJson.voice_id;
            }
          }
        } catch (elErr) {
          elevenLabsWarning =
            elErr instanceof Error ? elErr.message : 'Unable to reach ElevenLabs voice cloning API.';
        }
      }

      res.json({
        voice: {
          id:
            customTargetId ||
            (useSampleAsset
              ? 'nitish-my-voice'
              : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
          name: voiceNameLabel,
          baseGeminiVoice,
          elevenLabsVoiceId,
          mode: elevenLabsVoiceId ? 'cloned' : 'persona',
          speakerGender,
          detectedLanguage,
          speakingStyle,
          personaPrompt,
          transcriptExcerpt,
          isDefaultSample: useSampleAsset,
          createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        },
        elevenLabsWarning,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to register voice profile.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/voices/elevenlabs', async (_req, res) => {
    const elevenKey = process.env.ELEVENLABS_API_KEY;
    if (!elevenKey) {
      res.json({ voices: [], configured: false });
      return;
    }
    try {
      const elRes = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: { 'xi-api-key': elevenKey },
      });
      if (!elRes.ok) {
        const text = await elRes.text();
        res.status(elRes.status).json({ voices: [], configured: true, error: text.slice(0, 200) });
        return;
      }
      const data = (await elRes.json()) as {
        voices?: Array<{ voice_id: string; name: string; category?: string }>;
      };
      res.json({
        configured: true,
        voices: (data.voices || []).map((v) => ({
          voice_id: v.voice_id,
          name: v.name,
          category: v.category || 'unknown',
        })),
      });
    } catch (err) {
      res.status(500).json({
        configured: true,
        voices: [],
        error: err instanceof Error ? err.message : 'Failed to list ElevenLabs voices',
      });
    }
  });

  app.delete('/api/voices/:elevenLabsVoiceId', async (req, res) => {
    const id = req.params.elevenLabsVoiceId;
    const elevenKey = process.env.ELEVENLABS_API_KEY;
    if (elevenKey && /^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      try {
        await fetch(`https://api.elevenlabs.io/v1/voices/${id}`, {
          method: 'DELETE',
          headers: { 'xi-api-key': elevenKey },
        });
      } catch {
        // Ignore remote cleanup failures
      }
    }
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    if (pathname === '/ws/live') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else if (IS_PROD) {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Session | null = null;
    let isClosing = false;
    let sessionGen = 0;
    let currentVoiceName = 'Fenrir';
    let currentLanguagePreference = 'Auto-Match';
    let currentVoiceProfile: VoiceProfilePayload | null = null;

    // Optional ElevenLabs streaming TTS pipeline when a cloned voice is active
    let ttsTextBuffer = '';
    let ttsQueue: string[] = [];
    let ttsProcessing = false;
    let ttsAbortController: AbortController | null = null;
    let turnCompletePendingAfterTts = false;

    const useClonedTts = () =>
      Boolean(currentVoiceProfile?.elevenLabsVoiceId && process.env.ELEVENLABS_API_KEY);

    const cancelPendingTts = () => {
      ttsTextBuffer = '';
      ttsQueue = [];
      turnCompletePendingAfterTts = false;
      if (ttsAbortController) {
        try {
          ttsAbortController.abort();
        } catch {
          // Ignore abort errors
        }
        ttsAbortController = null;
      }
    };

    const synthesizeElevenLabsClause = async (text: string, voiceId: string, myGen: number) => {
      const apiKey = process.env.ELEVENLABS_API_KEY;
      if (!apiKey || !text.trim() || isClosing || myGen !== sessionGen) return;

      const controller = new AbortController();
      ttsAbortController = controller;

      try {
        const response = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=pcm_24000`,
          {
            method: 'POST',
            headers: {
              'xi-api-key': apiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              text: text.trim(),
              model_id: 'eleven_flash_v2_5',
              voice_settings: {
                stability: 0.5,
                similarity_boost: 0.78,
              },
            }),
            signal: controller.signal,
          }
        );

        if (!response.ok || !response.body) {
          return;
        }

        const reader = response.body.getReader();
        let leftover: number | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done || controller.signal.aborted || isClosing || myGen !== sessionGen) break;
          if (!value || value.length === 0) continue;

          let merged: Uint8Array;
          if (leftover !== null) {
            merged = new Uint8Array(value.length + 1);
            merged[0] = leftover;
            merged.set(value, 1);
            leftover = null;
          } else {
            merged = value;
          }

          if (merged.length % 2 === 1) {
            leftover = merged[merged.length - 1];
            merged = merged.subarray(0, merged.length - 1);
          }

          if (merged.length >= 2) {
            sendToClient({
              type: 'audio',
              data: Buffer.from(merged).toString('base64'),
              mimeType: 'audio/pcm;rate=24000',
            });
          }
        }
      } catch {
        // Ignore aborted or transient TTS stream errors
      } finally {
        if (ttsAbortController === controller) {
          ttsAbortController = null;
        }
      }
    };

    const processTtsQueue = async (myGen: number) => {
      if (ttsProcessing) return;
      ttsProcessing = true;
      try {
        while (ttsQueue.length > 0 && !isClosing && myGen === sessionGen) {
          const nextClause = ttsQueue.shift();
          const voiceId = currentVoiceProfile?.elevenLabsVoiceId;
          if (nextClause && voiceId) {
            await synthesizeElevenLabsClause(nextClause, voiceId, myGen);
          }
        }
      } finally {
        ttsProcessing = false;
        if (turnCompletePendingAfterTts && ttsQueue.length === 0 && !ttsTextBuffer.trim()) {
          turnCompletePendingAfterTts = false;
          sendToClient({ type: 'turn_complete' });
        }
      }
    };

    const enqueueTtsFragment = (deltaText: string, myGen: number) => {
      ttsTextBuffer += deltaText;
      const boundaryRegex = /^([\s\S]*?[.!?।\n]+)\s+([\s\S]*)$/;
      let match = boundaryRegex.exec(ttsTextBuffer);
      while (match) {
        const sentence = match[1].trim();
        ttsTextBuffer = match[2];
        if (sentence) {
          ttsQueue.push(sentence);
        }
        match = boundaryRegex.exec(ttsTextBuffer);
      }

      if (ttsTextBuffer.length > 120) {
        const lastSpace = ttsTextBuffer.lastIndexOf(' ', 110);
        if (lastSpace > 40) {
          const phrase = ttsTextBuffer.slice(0, lastSpace).trim();
          ttsTextBuffer = ttsTextBuffer.slice(lastSpace + 1);
          if (phrase) {
            ttsQueue.push(phrase);
          }
        }
      }

      if (ttsQueue.length > 0) {
        void processTtsQueue(myGen);
      }
    };

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const connectGeminiLive = async (
      voiceName = 'Fenrir',
      languagePreference = 'Auto-Match',
      voiceProfile: VoiceProfilePayload | null = null,
      isReconnect = false
    ) => {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        sendToClient({
          type: 'error',
          message: 'GEMINI_API_KEY is missing. Please configure it in Settings > Secrets.',
        });
        sendToClient({ type: 'status', status: 'error' });
        return;
      }

      cancelPendingTts();
      currentVoiceProfile = voiceProfile;
      currentVoiceName = sanitizeGeminiVoice(voiceProfile?.baseGeminiVoice || voiceName);
      currentLanguagePreference = languagePreference;
      const myGen = ++sessionGen;
      const prevSession = liveSession;

      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            apiVersion: 'v1beta',
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const newSession = await ai.live.connect({
          model: 'gemini-3.8-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: currentVoiceName,
                },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [{ functionDeclarations: PLANT_TOOLS }],
            systemInstruction: buildSystemInstruction(languagePreference, voiceProfile),
          },
          callbacks: {
            onopen: () => {
              // Wait until ai.live.connect resolves (setupComplete) before notifying client
            },
            onmessage: (message: LiveServerMessage) => {
              if (isClosing || myGen !== sessionGen) return;
              const content = message.serverContent;

              if (content?.inputTranscription?.text) {
                sendToClient({
                  type: 'input_transcript',
                  text: content.inputTranscription.text,
                });
              }

              if (content?.outputTranscription?.text) {
                sendToClient({
                  type: 'output_transcript',
                  text: content.outputTranscription.text,
                });
                if (useClonedTts()) {
                  enqueueTtsFragment(content.outputTranscription.text, myGen);
                }
              }

              if (content?.modelTurn?.parts && !useClonedTts()) {
                for (const part of content.modelTurn.parts) {
                  if (part.inlineData?.data) {
                    sendToClient({
                      type: 'audio',
                      data: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                    });
                  }
                }
              }

              if (content?.interrupted) {
                cancelPendingTts();
                sendToClient({ type: 'interrupted' });
              }

              if (content?.turnComplete) {
                if (useClonedTts()) {
                  const remaining = ttsTextBuffer.trim();
                  ttsTextBuffer = '';
                  if (remaining) {
                    ttsQueue.push(remaining);
                  }
                  if (ttsQueue.length > 0 || ttsProcessing) {
                    turnCompletePendingAfterTts = true;
                    void processTtsQueue(myGen);
                  } else {
                    sendToClient({ type: 'turn_complete' });
                  }
                } else {
                  sendToClient({ type: 'turn_complete' });
                }
              }

              if (message.toolCall?.functionCalls?.length) {
                sendToClient({
                  type: 'tool_call',
                  calls: message.toolCall.functionCalls,
                });
              }
            },
            onerror: (err: ErrorEvent) => {
              if (isClosing || myGen !== sessionGen) return;
              sendToClient({
                type: 'error',
                message: err?.message || 'Gemini Live WebSocket error occurred.',
              });
            },
            onclose: (event: CloseEvent) => {
              if (!isClosing && myGen === sessionGen) {
                cancelPendingTts();
                liveSession = null;
                sendToClient({
                  type: 'status',
                  status: 'disconnected',
                  reason: event?.reason || 'Session closed by upstream service.',
                });
              }
            },
          },
        });

        if (isClosing || myGen !== sessionGen) {
          try {
            newSession.close();
          } catch {
            // Ignore close errors
          }
          return;
        }

        liveSession = newSession;
        if (prevSession) {
          try {
            prevSession.close();
          } catch {
            // Ignore old session close errors
          }
        }

        if (isReconnect) {
          sendToClient({
            type: 'session_updated',
            languagePreference,
            voiceName: voiceProfile?.name || currentVoiceName,
          });
        } else {
          sendToClient({ type: 'status', status: 'connected' });
        }
      } catch (err) {
        if (myGen !== sessionGen) return;
        const message = err instanceof Error ? err.message : 'Failed to connect to Gemini Live API.';
        sendToClient({ type: 'error', message });
        sendToClient({ type: 'status', status: 'error' });
      }
    };

    clientWs.on('message', async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString());

        if (msg.type === 'init') {
          const profile =
            msg.voiceProfile && typeof msg.voiceProfile === 'object'
              ? (msg.voiceProfile as VoiceProfilePayload)
              : null;
          await connectGeminiLive(
            typeof msg.voiceName === 'string' ? msg.voiceName : 'Fenrir',
            typeof msg.languagePreference === 'string' ? msg.languagePreference : 'Auto-Match',
            profile,
            false
          );
        } else if (msg.type === 'set_language' && typeof msg.languagePreference === 'string') {
          if (liveSession) {
            await connectGeminiLive(
              currentVoiceName,
              msg.languagePreference,
              currentVoiceProfile,
              true
            );
          } else {
            currentLanguagePreference = msg.languagePreference;
          }
        } else if (msg.type === 'set_voice') {
          const profile =
            msg.voiceProfile && typeof msg.voiceProfile === 'object'
              ? (msg.voiceProfile as VoiceProfilePayload)
              : null;
          const nextVoice = typeof msg.voiceName === 'string' ? msg.voiceName : currentVoiceName;
          if (liveSession) {
            await connectGeminiLive(nextVoice, currentLanguagePreference, profile, true);
          } else {
            currentVoiceName = sanitizeGeminiVoice(profile?.baseGeminiVoice || nextVoice);
            currentVoiceProfile = profile;
          }
        } else if (msg.type === 'barge_in') {
          cancelPendingTts();
        } else if (msg.type === 'audio' && liveSession && typeof msg.data === 'string') {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'audio_stream_end' && liveSession) {
          liveSession.sendRealtimeInput({ audioStreamEnd: true });
        } else if (msg.type === 'text' && liveSession && typeof msg.text === 'string') {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        } else if (msg.type === 'tool_response' && liveSession && Array.isArray(msg.functionResponses)) {
          liveSession.sendToolResponse({
            functionResponses: msg.functionResponses,
          });
        } else if (msg.type === 'close') {
          isClosing = true;
          sessionGen++;
          cancelPendingTts();
          liveSession?.close();
          liveSession = null;
          sendToClient({ type: 'status', status: 'disconnected' });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Malformed WebSocket payload.';
        sendToClient({ type: 'error', message });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      sessionGen++;
      cancelPendingTts();
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors during teardown
      }
      liveSession = null;
    });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server,
          path: '/__vite_ws',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VaniOps Live server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
