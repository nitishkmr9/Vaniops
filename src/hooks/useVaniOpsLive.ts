import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveAudioEngine, decodeAudioFileToPcm16kChunks } from '../lib/audioEngine';
import {
  INITIAL_INVENTORY,
  INITIAL_KNOWLEDGE_BASE,
  INITIAL_TICKETS,
  STORAGE_KEYS,
  buildPendingConfirmation,
  checkInventory,
  loadPersistedState,
  searchPlantKnowledge,
  structureFieldKnowledgeNote,
} from '../data/plantStore';
import type {
  ActionPriority,
  ActionType,
  ConnectionStatus,
  GroundedCitation,
  InventoryItem,
  KnowledgeDocument,
  OperationsTicket,
  PendingConfirmation,
  RegisteredVoice,
  TelemetryState,
  TranscriptEntry,
} from '../types/plant';

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// Gemini Live native-audio cost approximation per second of audio PCM stream
const INPUT_AUDIO_COST_PER_SEC = 0.000045;
const OUTPUT_AUDIO_COST_PER_SEC = 0.00018;

const REGISTERED_VOICES_STORAGE_KEY = 'vaniops_registered_voices_v1';
const SELECTED_VOICE_STORAGE_KEY = 'vaniops_selected_voice_v1';
const NITISH_VOICE_SEEDED_KEY = 'vaniops_nitish_voice_seeded_v2';
const NITISH_VOICE_DELETED_KEY = 'vaniops_nitish_voice_deleted_v1';

export const DEFAULT_NITISH_VOICE: RegisteredVoice = {
  id: 'nitish-my-voice',
  name: 'Nitish (My Voice)',
  baseGeminiVoice: 'Fenrir',
  mode: 'persona',
  speakerGender: 'male',
  detectedLanguage: 'English / Hinglish',
  speakingStyle:
    'Warm, steady mid-baritone male voice with a calm, deliberate pace and clear instructional delivery.',
  personaPrompt:
    'Adopt a calm, instructive, and warm conversational tone. Focus on clear articulation, steady pacing, and direct, helpful plant-floor guidance.',
  transcriptExcerpt: 'Meet Breathe Easy, a gentle air guide for your whole family.',
  isDefaultSample: true,
  createdAt: '2026-12-02 08:38',
};

function loadInitialVoicesAndSelection(): {
  voices: RegisteredVoice[];
  selectedVoice: string;
} {
  try {
    const raw = localStorage.getItem(REGISTERED_VOICES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list: RegisteredVoice[] = Array.isArray(parsed) ? parsed : [];
    const userDeletedDefault = localStorage.getItem(NITISH_VOICE_DELETED_KEY) === '1';
    const hasSeededFlag = localStorage.getItem(NITISH_VOICE_SEEDED_KEY) === '1';

    let nextList = list;
    let shouldActivateNitish = false;

    if (!userDeletedDefault) {
      const existingIdx = nextList.findIndex((v) => v.id === DEFAULT_NITISH_VOICE.id);
      if (existingIdx === -1) {
        nextList = [DEFAULT_NITISH_VOICE, ...nextList];
        shouldActivateNitish = true;
      } else if (!hasSeededFlag) {
        shouldActivateNitish = true;
      }
      localStorage.setItem(NITISH_VOICE_SEEDED_KEY, '1');
    }

    const storedSelection = localStorage.getItem(SELECTED_VOICE_STORAGE_KEY);
    const selectedVoice = shouldActivateNitish
      ? DEFAULT_NITISH_VOICE.id
      : storedSelection || (userDeletedDefault ? 'Fenrir' : DEFAULT_NITISH_VOICE.id);

    return { voices: nextList, selectedVoice };
  } catch {
    return { voices: [DEFAULT_NITISH_VOICE], selectedVoice: DEFAULT_NITISH_VOICE.id };
  }
}

export function useVaniOpsLive() {
  const initial = useRef(loadPersistedState());
  const initialVoiceState = useRef(loadInitialVoicesAndSelection());

  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [voiceMode, setVoiceMode] = useState<'handsfree' | 'ptt'>('handsfree');
  const [audioDevices, setAudioDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('default');
  const [registeredVoices, setRegisteredVoices] = useState<RegisteredVoice[]>(
    initialVoiceState.current.voices
  );
  const [voiceName, setVoiceName] = useState<string>(initialVoiceState.current.selectedVoice);
  const [hasElevenLabsKey, setHasElevenLabsKey] = useState(false);
  const [languagePreference, setLanguagePreference] = useState<string>(() => {
    try {
      return localStorage.getItem('vaniops_lang_v1') || 'Auto-Match';
    } catch {
      return 'Auto-Match';
    }
  });
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);

  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeDocument[]>(initial.current.knowledge);
  const [inventory, setInventory] = useState<InventoryItem[]>(initial.current.inventory);
  const [tickets, setTickets] = useState<OperationsTicket[]>(initial.current.tickets);
  const [citations, setCitations] = useState<GroundedCitation[]>([]);
  const [highlightedSkus, setHighlightedSkus] = useState<string[]>([]);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([
    {
      id: 'sys-welcome',
      speaker: 'system',
      text: 'VaniOps Live console ready. Connect Live Audio to stream voice commands in English or Hinglish, or send a sample prompt below.',
      timestamp: nowTimeLabel(),
    },
  ]);

  const [telemetry, setTelemetry] = useState<TelemetryState>({
    lastLatencyMs: null,
    avgLatencyMs: null,
    lastTurnCostUsd: 0,
    totalSessionCostUsd: 0,
    timeSavedPerQueryMin: 3.5,
    queriesAnswered: 0,
    confirmedActionsCount: initial.current.confirmedCount,
  });

  // Live refs to avoid stale closures inside WS & Audio callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const audioEngineRef = useRef<LiveAudioEngine | null>(null);
  const knowledgeRef = useRef(knowledgeBase);
  const inventoryRef = useRef(inventory);
  const ticketsRef = useRef(tickets);
  const pendingRef = useRef(pendingConfirmation);

  const activeTechIdRef = useRef<string | null>(null);
  const activeAgentIdRef = useRef<string | null>(null);
  const turnStartPerfRef = useRef<number | null>(null);
  const firstAudioRecordedRef = useRef(false);
  const latencySamplesRef = useRef<number[]>([]);
  const turnInputBytesRef = useRef(0);
  const turnOutputBytesRef = useRef(0);
  const queuedPromptRef = useRef<string | null>(null);
  const ignoreAudioUntilNextTurnRef = useRef(false);
  const wsReadyRef = useRef(false);
  const selectedDeviceIdRef = useRef(selectedDeviceId);
  const languagePreferenceRef = useRef(languagePreference);
  const registeredVoicesRef = useRef(registeredVoices);
  const voiceNameRef = useRef(voiceName);
  const queuedAudioFileRef = useRef<File | null>(null);
  const uploadCancelRef = useRef(false);

  useEffect(() => {
    selectedDeviceIdRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  useEffect(() => {
    registeredVoicesRef.current = registeredVoices;
    try {
      localStorage.setItem(REGISTERED_VOICES_STORAGE_KEY, JSON.stringify(registeredVoices));
    } catch {
      // Ignore storage errors
    }
  }, [registeredVoices]);

  useEffect(() => {
    voiceNameRef.current = voiceName;
    try {
      localStorage.setItem(SELECTED_VOICE_STORAGE_KEY, voiceName);
    } catch {
      // Ignore storage errors
    }
  }, [voiceName]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        setHasElevenLabsKey(Boolean(data?.hasElevenLabsKey));
      })
      .catch(() => {
        // Ignore transient health check errors
      });
  }, []);

  useEffect(() => {
    languagePreferenceRef.current = languagePreference;
    try {
      localStorage.setItem('vaniops_lang_v1', languagePreference);
    } catch {
      // Ignore storage errors
    }
  }, [languagePreference]);

  const refreshAudioDevices = useCallback(async () => {
    try {
      const devices = await LiveAudioEngine.listAudioInputs();
      setAudioDevices(devices);
    } catch {
      // Ignore enumeration errors before permission
    }
  }, []);

  useEffect(() => {
    void refreshAudioDevices();
    if (!navigator.mediaDevices?.addEventListener) return;
    const onDeviceChange = () => void refreshAudioDevices();
    navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
    return () => navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange);
  }, [refreshAudioDevices]);

  useEffect(() => {
    knowledgeRef.current = knowledgeBase;
    try {
      localStorage.setItem(STORAGE_KEYS.knowledge, JSON.stringify(knowledgeBase));
    } catch {
      // Ignore storage quota errors
    }
  }, [knowledgeBase]);

  useEffect(() => {
    inventoryRef.current = inventory;
    try {
      localStorage.setItem(STORAGE_KEYS.inventory, JSON.stringify(inventory));
    } catch {
      // Ignore storage quota errors
    }
  }, [inventory]);

  useEffect(() => {
    ticketsRef.current = tickets;
    try {
      localStorage.setItem(STORAGE_KEYS.tickets, JSON.stringify(tickets));
    } catch {
      // Ignore storage quota errors
    }
  }, [tickets]);

  useEffect(() => {
    pendingRef.current = pendingConfirmation;
  }, [pendingConfirmation]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.confirmedCount, String(telemetry.confirmedActionsCount));
    } catch {
      // Ignore storage quota errors
    }
  }, [telemetry.confirmedActionsCount]);

  const appendTranscript = useCallback(
    (speaker: TranscriptEntry['speaker'], text: string, meta?: string, isStreaming = false): string => {
      const id = makeId(speaker);
      setTranscript((prev) => [
        ...prev,
        { id, speaker, text, timestamp: nowTimeLabel(), meta, isStreaming },
      ]);
      return id;
    },
    []
  );

  const upsertStreamingTranscript = useCallback(
    (speaker: 'technician' | 'agent', chunk: string) => {
      const ref = speaker === 'technician' ? activeTechIdRef : activeAgentIdRef;
      if (!ref.current) {
        const newId = makeId(speaker);
        ref.current = newId;
        setTranscript((prev) => [
          ...prev,
          {
            id: newId,
            speaker,
            text: chunk,
            timestamp: nowTimeLabel(),
            isStreaming: true,
          },
        ]);
        return;
      }

      const targetId = ref.current;
      setTranscript((prev) =>
        prev.map((entry) =>
          entry.id === targetId
            ? {
                ...entry,
                text: `${entry.text}${chunk}`,
              }
            : entry
        )
      );
    },
    []
  );

  const commitConfirmedRecord = useCallback(
    (staged: PendingConfirmation, confirmedVia: 'Voice Read-Back' | 'Manual Control') => {
      const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
      let createdTicket: OperationsTicket | null = null;
      let updatedSkuItem: InventoryItem | null = null;

      if (staged.sku && typeof staged.deltaQuantity === 'number' && staged.deltaQuantity !== 0) {
        const nextInventory = inventoryRef.current.map((item) => {
          if (item.sku.toUpperCase() === staged.sku?.toUpperCase()) {
            const nextQty = Math.max(0, item.quantity + (staged.deltaQuantity ?? 0));
            updatedSkuItem = {
              ...item,
              quantity: nextQty,
              lastUpdated: createdAt,
            };
            return updatedSkuItem;
          }
          return item;
        });
        inventoryRef.current = nextInventory;
        setInventory(nextInventory);
      }

      if (staged.actionType === 'create_ticket' || staged.actionType === 'create_work_order' || staged.sku) {
        const prefix = staged.actionType === 'create_ticket' ? 'TKT' : 'WO';
        createdTicket = {
          id: `${prefix}-${Math.floor(9100 + Math.random() * 899)}`,
          type: staged.actionType === 'create_ticket' ? 'Incident Ticket' : 'Maintenance Work Order',
          title: staged.title,
          details: staged.details,
          priority: staged.priority,
          status: 'OPEN',
          relatedSku: staged.sku,
          quantityDelta: staged.deltaQuantity,
          createdAt,
          confirmedVia,
        };
        const nextTickets = [createdTicket, ...ticketsRef.current];
        ticketsRef.current = nextTickets;
        setTickets(nextTickets);
      }

      setPendingConfirmation(null);
      pendingRef.current = null;

      setTelemetry((prev) => ({
        ...prev,
        confirmedActionsCount: prev.confirmedActionsCount + 1,
      }));

      return { createdTicket, updatedSkuItem };
    },
    []
  );

  const handleToolCalls = useCallback(
    (calls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>) => {
      const functionResponses: Array<{ id?: string; name?: string; response: Record<string, unknown> }> = [];

      for (const call of calls) {
        const name = call.name || '';
        const args = call.args || {};

        if (name === 'search_plant_knowledge') {
          const query = String(args.query || '');
          const { citations: found, expandedTerms } = searchPlantKnowledge(query, knowledgeRef.current);
          setCitations(found);
          appendTranscript(
            'tool',
            `Searched Plant KB for "${query}" → ${found.length} grounded match${found.length === 1 ? '' : 'es'}${found.length ? ` (${found.map((c) => c.id).join(', ')})` : ''}`,
            expandedTerms.length ? `Vernacular expanded: ${expandedTerms.join(', ')}` : 'Direct match'
          );
          functionResponses.push({
            id: call.id,
            name,
            response: {
              matched_count: found.length,
              vernacular_expansions: expandedTerms,
              documents: found.map((c) => ({
                id: c.id,
                title: c.title,
                category: c.category,
                equipment: c.equipment,
                content: c.snippet,
              })),
            },
          });
        } else if (name === 'check_inventory') {
          const skuOrItem = String(args.sku_or_item || 'all');
          const matches = checkInventory(skuOrItem, inventoryRef.current);
          setHighlightedSkus(matches.map((m) => m.sku));
          appendTranscript(
            'tool',
            `Checked Inventory ("${skuOrItem}") → ${matches.length} SKU${matches.length === 1 ? '' : 's'} matched`,
            matches.map((m) => `${m.sku}: ${m.quantity} ${m.unit} @ ${m.bay}`).join(' · ')
          );
          functionResponses.push({
            id: call.id,
            name,
            response: {
              matched_count: matches.length,
              items: matches,
            },
          });
        } else if (name === 'prepare_action_confirmation') {
          const staged = buildPendingConfirmation({
            action_type: (String(args.action_type || 'create_work_order') as ActionType),
            title: String(args.title || 'Maintenance Action'),
            details: String(args.details || ''),
            priority: (String(args.priority || 'MEDIUM').toUpperCase() as ActionPriority),
            sku: args.sku ? String(args.sku) : undefined,
            delta_quantity: typeof args.delta_quantity === 'number' ? args.delta_quantity : undefined,
          });
          setPendingConfirmation(staged);
          pendingRef.current = staged;
          appendTranscript(
            'tool',
            `Staged ${staged.confirmationId} (${staged.actionType}) — awaiting spoken or manual confirmation`,
            `${staged.priority} · ${staged.title}`
          );
          functionResponses.push({
            id: call.id,
            name,
            response: {
              status: 'PENDING_CONFIRMATION',
              confirmation_id: staged.confirmationId,
              readback_prompt: staged.readbackPrompt,
              instruction: 'Read this summary aloud and wait for explicit user confirmation before calling execute_confirmed_action.',
            },
          });
        } else if (name === 'execute_confirmed_action') {
          const requestedId = String(args.confirmation_id || '');
          const active = pendingRef.current;

          if (!active) {
            appendTranscript('tool', `Blocked execution (${requestedId}) — no staged pending action found.`);
            functionResponses.push({
              id: call.id,
              name,
              response: {
                status: 'REJECTED',
                error: 'No staged action awaiting confirmation. Call prepare_action_confirmation first.',
              },
            });
          } else {
            const { createdTicket, updatedSkuItem } = commitConfirmedRecord(active, 'Voice Read-Back');
            appendTranscript(
              'tool',
              `Confirmed & Executed ${active.confirmationId} → ${createdTicket ? createdTicket.id : 'Inventory updated'}`,
              'Voice Read-Back Gate Passed'
            );
            functionResponses.push({
              id: call.id,
              name,
              response: {
                status: 'EXECUTED',
                confirmation_id: active.confirmationId,
                created_record: createdTicket,
                updated_inventory: updatedSkuItem,
              },
            });
          }
        } else if (name === 'capture_field_knowledge') {
          const topic = String(args.topic || 'Floor Observation');
          const rawNote = String(args.raw_note || '');
          const language = String(args.language || 'Hinglish / English');
          const newDoc = structureFieldKnowledgeNote({
            topic,
            raw_note: rawNote,
            language,
            existingCount: knowledgeRef.current.filter((d) => d.id.startsWith('FIELD-')).length,
          });
          setKnowledgeBase((prev) => [newDoc, ...prev]);
          setCitations((prev) => [
            {
              id: newDoc.id,
              title: newDoc.title,
              category: newDoc.category,
              equipment: newDoc.equipment,
              matchedTerms: newDoc.keywords.slice(0, 5),
              snippet: newDoc.content,
              score: 99,
              retrievedAt: nowTimeLabel(),
            },
            ...prev.slice(0, 3),
          ]);
          appendTranscript('tool', `Indexed Field Knowledge ${newDoc.id}: "${newDoc.title}" (${newDoc.language})`);
          functionResponses.push({
            id: call.id,
            name,
            response: {
              status: 'INDEXED',
              document_id: newDoc.id,
              title: newDoc.title,
            },
          });
        }
      }

      if (wsRef.current?.readyState === WebSocket.OPEN && functionResponses.length > 0) {
        wsRef.current.send(
          JSON.stringify({
            type: 'tool_response',
            functionResponses,
          })
        );
      }
    },
    [appendTranscript, commitConfirmedRecord]
  );

  const handleBargeIn = useCallback(
    (source: 'voice' | 'manual' | 'server' = 'manual') => {
      const wasSpeaking = audioEngineRef.current?.getIsAgentSpeaking();
      audioEngineRef.current?.stopPlayback();

      if (source === 'manual') {
        ignoreAudioUntilNextTurnRef.current = true;
      }

      if (activeAgentIdRef.current) {
        const targetId = activeAgentIdRef.current;
        setTranscript((prev) =>
          prev.map((entry) =>
            entry.id === targetId
              ? {
                  ...entry,
                  isStreaming: false,
                  meta: source === 'manual' ? 'Interrupted by operator' : 'Barge-in detected',
                }
              : entry
          )
        );
        activeAgentIdRef.current = null;
      } else if (source === 'manual' && wasSpeaking) {
        appendTranscript('system', 'Playback buffer flushed (manual barge-in interrupt).');
      }

      if (source === 'manual' && wsRef.current?.readyState === WebSocket.OPEN) {
        turnStartPerfRef.current = null;
        wsRef.current.send(JSON.stringify({ type: 'barge_in' }));
      }
    },
    [appendTranscript]
  );

  const ensureAudioEngine = useCallback(() => {
    if (!audioEngineRef.current) {
      audioEngineRef.current = new LiveAudioEngine({
        onInputLevel: (lvl) => setInputLevel(lvl),
        onOutputLevel: (lvl) => setOutputLevel(lvl),
        onSpeechStart: () => {
          // Track latency when user begins speaking
          turnStartPerfRef.current = performance.now();
          firstAudioRecordedRef.current = false;
          turnInputBytesRef.current = 0;
          turnOutputBytesRef.current = 0;

          // True client-side barge-in: immediately silence queued model speech when user talks over it
          if (audioEngineRef.current?.getIsAgentSpeaking()) {
            handleBargeIn('voice');
          }
        },
      });
    }
    return audioEngineRef.current;
  }, [handleBargeIn]);

  const stopMicrophone = useCallback(() => {
    audioEngineRef.current?.stopMicrophone();
    setMicActive(false);
    setInputLevel(0);
    if (wsReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'audio_stream_end' }));
    }
    if (activeTechIdRef.current) {
      const id = activeTechIdRef.current;
      setTranscript((prev) => prev.map((e) => (e.id === id ? { ...e, isStreaming: false } : e)));
      activeTechIdRef.current = null;
    }
  }, []);

  const disconnect = useCallback(() => {
    wsReadyRef.current = false;
    stopMicrophone();
    audioEngineRef.current?.stopPlayback();
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'close' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore teardown errors
      }
      wsRef.current = null;
    }
    setStatus('disconnected');
    appendTranscript('system', 'Live voice session closed.');
  }, [appendTranscript, stopMicrophone]);

  const connect = useCallback(
    async (autoStartMic = false) => {
      if (status === 'connecting' || status === 'connected') return;

      setErrorMsg(null);
      setStatus('connecting');

      const engine = ensureAudioEngine();
      engine.unlockAudio();

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      const getActiveVoiceConfig = (targetId: string) => {
        const custom = registeredVoicesRef.current.find((v) => v.id === targetId);
        if (custom) {
          return {
            voiceName: custom.baseGeminiVoice,
            displayName: custom.name,
            voiceProfile: custom,
          };
        }
        return {
          voiceName: targetId || 'Fenrir',
          displayName: targetId || 'Fenrir',
          voiceProfile: null,
        };
      };

      ws.onopen = () => {
        const activeCfg = getActiveVoiceConfig(voiceNameRef.current);
        ws.send(
          JSON.stringify({
            type: 'init',
            voiceName: activeCfg.voiceName,
            voiceProfile: activeCfg.voiceProfile,
            languagePreference: languagePreferenceRef.current,
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data as string);

          if (msg.type === 'status') {
            setStatus(msg.status as ConnectionStatus);
            if (msg.status === 'connected') {
              wsReadyRef.current = true;
              const activeCfg = getActiveVoiceConfig(voiceNameRef.current);
              appendTranscript(
                'system',
                `Connected to Gemini Live (${activeCfg.displayName}${activeCfg.voiceProfile?.mode === 'cloned' ? ' · Cloned Voice' : ' voice'}). Ready for shop-floor speech.`
              );
              if (queuedPromptRef.current) {
                const queued = queuedPromptRef.current;
                queuedPromptRef.current = null;
                turnStartPerfRef.current = performance.now();
                firstAudioRecordedRef.current = false;
                turnInputBytesRef.current = queued.length * 40;
                turnOutputBytesRef.current = 0;
                appendTranscript('technician', queued, 'Text / Prompt Chip');
                ws.send(JSON.stringify({ type: 'text', text: queued }));
              }
              if (queuedAudioFileRef.current) {
                const queuedFile = queuedAudioFileRef.current;
                queuedAudioFileRef.current = null;
                void streamDecodedFileRef.current?.(queuedFile);
              }
              if (autoStartMic && !audioEngineRef.current?.getIsAgentSpeaking()) {
                // Mic is already started synchronously in toggleMic when user clicked
              }
            } else if (msg.status === 'disconnected' || msg.status === 'error') {
              wsReadyRef.current = false;
              stopMicrophone();
            }
          } else if (msg.type === 'input_transcript' && msg.text) {
            ignoreAudioUntilNextTurnRef.current = false;
            upsertStreamingTranscript('technician', msg.text);
          } else if (msg.type === 'output_transcript' && msg.text) {
            if (!ignoreAudioUntilNextTurnRef.current) {
              // Once model speaks, finalize technician streaming bubble
              if (activeTechIdRef.current) {
                const id = activeTechIdRef.current;
                setTranscript((prev) => prev.map((e) => (e.id === id ? { ...e, isStreaming: false } : e)));
                activeTechIdRef.current = null;
              }
              upsertStreamingTranscript('agent', msg.text);
            }
          } else if (msg.type === 'audio' && msg.data) {
            if (!ignoreAudioUntilNextTurnRef.current) {
              if (turnStartPerfRef.current !== null && !firstAudioRecordedRef.current) {
                const latency = Math.max(45, Math.round(performance.now() - turnStartPerfRef.current));
                firstAudioRecordedRef.current = true;
                latencySamplesRef.current.push(latency);
                const avg = Math.round(
                  latencySamplesRef.current.reduce((a, b) => a + b, 0) / latencySamplesRef.current.length
                );
                setTelemetry((prev) => ({
                  ...prev,
                  lastLatencyMs: latency,
                  avgLatencyMs: avg,
                }));
              }
              const outBytes = engine.enqueueOutputAudio(msg.data);
              turnOutputBytesRef.current += outBytes;
            }
          } else if (msg.type === 'interrupted') {
            ignoreAudioUntilNextTurnRef.current = false;
            handleBargeIn('server');
          } else if (msg.type === 'turn_complete') {
            ignoreAudioUntilNextTurnRef.current = false;
            if (activeTechIdRef.current) {
              const tId = activeTechIdRef.current;
              setTranscript((prev) => prev.map((e) => (e.id === tId ? { ...e, isStreaming: false } : e)));
              activeTechIdRef.current = null;
            }
            const hadAgentOutput = turnOutputBytesRef.current > 0 || activeAgentIdRef.current !== null;
            if (activeAgentIdRef.current) {
              const aId = activeAgentIdRef.current;
              setTranscript((prev) => prev.map((e) => (e.id === aId ? { ...e, isStreaming: false } : e)));
              activeAgentIdRef.current = null;
            }

            if (hadAgentOutput) {
              const inSec = turnInputBytesRef.current / 32000;
              const outSec = turnOutputBytesRef.current / 48000;
              const turnCost = Math.max(0.0002, inSec * INPUT_AUDIO_COST_PER_SEC + outSec * OUTPUT_AUDIO_COST_PER_SEC);
              turnInputBytesRef.current = 0;
              turnOutputBytesRef.current = 0;
              turnStartPerfRef.current = null;
              firstAudioRecordedRef.current = false;

              setTelemetry((prev) => ({
                ...prev,
                lastTurnCostUsd: turnCost,
                totalSessionCostUsd: prev.totalSessionCostUsd + turnCost,
                queriesAnswered: prev.queriesAnswered + 1,
              }));
            }
          } else if (msg.type === 'session_updated') {
            ignoreAudioUntilNextTurnRef.current = false;
            turnStartPerfRef.current = null;
            firstAudioRecordedRef.current = false;
          } else if (msg.type === 'tool_call' && Array.isArray(msg.calls)) {
            handleToolCalls(msg.calls);
          } else if (msg.type === 'error') {
            setErrorMsg(String(msg.message || 'Live connection error'));
            appendTranscript('system', `Error: ${msg.message}`);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        wsReadyRef.current = false;
        setErrorMsg('WebSocket connection error. Verify server is running.');
        setStatus('error');
      };

      ws.onclose = () => {
        wsReadyRef.current = false;
        stopMicrophone();
        setStatus((curr) => (curr === 'error' ? 'error' : 'disconnected'));
      };
    },
    [
      appendTranscript,
      ensureAudioEngine,
      handleBargeIn,
      handleToolCalls,
      status,
      stopMicrophone,
      upsertStreamingTranscript,
      voiceName,
    ]
  );

  const startMicCaptureImmediate = useCallback(
    async (deviceOverride?: string) => {
      const engine = ensureAudioEngine();
      engine.unlockAudio();

      const targetDevice = deviceOverride ?? selectedDeviceIdRef.current;
      try {
        await engine.startMicrophone((base64, byteLen) => {
          if (wsReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
            turnInputBytesRef.current += byteLen;
            wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
          }
        }, targetDevice);
        setMicActive(true);
        setErrorMsg(null);
        void refreshAudioDevices();
        return true;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Unable to access microphone.';
        setErrorMsg(
          `Microphone access needed (${rawMsg}). Allow microphone permission in your browser address bar or open the app in a new tab.`
        );
        return false;
      }
    },
    [ensureAudioEngine, refreshAudioDevices]
  );

  const toggleMic = useCallback(async () => {
    if (micActive) {
      stopMicrophone();
      return;
    }

    const micStarted = await startMicCaptureImmediate();
    if (micStarted && status !== 'connected' && status !== 'connecting') {
      await connect(false);
    }
  }, [connect, micActive, startMicCaptureImmediate, status, stopMicrophone]);

  const startPushToTalk = useCallback(async () => {
    if (micActive) return;
    if (audioEngineRef.current?.getIsAgentSpeaking()) {
      handleBargeIn('voice');
    }
    const micStarted = await startMicCaptureImmediate();
    if (micStarted && status !== 'connected' && status !== 'connecting') {
      await connect(false);
    }
  }, [connect, handleBargeIn, micActive, startMicCaptureImmediate, status]);

  const stopPushToTalk = useCallback(() => {
    if (!micActive) return;
    stopMicrophone();
  }, [micActive, stopMicrophone]);

  const changeMicDevice = useCallback(
    async (newDeviceId: string) => {
      setSelectedDeviceId(newDeviceId);
      selectedDeviceIdRef.current = newDeviceId;
      if (micActive) {
        await startMicCaptureImmediate(newDeviceId);
      }
    },
    [micActive, startMicCaptureImmediate]
  );

  const selectAgentVoice = useCallback(
    (newVoiceId: string, overrideProfiles?: RegisteredVoice[]) => {
      setVoiceName(newVoiceId);
      voiceNameRef.current = newVoiceId;

      const list = overrideProfiles ?? registeredVoicesRef.current;
      const custom = list.find((v) => v.id === newVoiceId) || null;
      const resolvedBase = custom ? custom.baseGeminiVoice : newVoiceId;
      const displayName = custom ? custom.name : newVoiceId;

      if (wsReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'set_voice',
            voiceName: resolvedBase,
            voiceProfile: custom,
          })
        );
        appendTranscript(
          'system',
          `Agent voice switched to ${displayName}${custom?.mode === 'cloned' ? ' (Cloned Timbre)' : custom ? ` (${custom.baseGeminiVoice} match)` : ''}.`
        );
      }
    },
    [appendTranscript]
  );

  const registerCustomVoice = useCallback(
    async (params: {
      voiceId?: string;
      name: string;
      mimeType?: string;
      audioBase64?: string;
      useSampleAsset?: boolean;
      elevenLabsVoiceId?: string;
    }): Promise<{ voice: RegisteredVoice; elevenLabsWarning?: string }> => {
      const response = await fetch('/api/voices/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });

      const data = await response.json();
      if (!response.ok || !data?.voice) {
        throw new Error(data?.error || 'Failed to register voice.');
      }

      const created = data.voice as RegisteredVoice;
      try {
        if (created.id === DEFAULT_NITISH_VOICE.id) {
          localStorage.removeItem(NITISH_VOICE_DELETED_KEY);
          localStorage.setItem(NITISH_VOICE_SEEDED_KEY, '1');
        }
      } catch {
        // Ignore storage errors
      }

      const existingIdx = registeredVoicesRef.current.findIndex((v) => v.id === created.id);
      const nextList =
        existingIdx >= 0
          ? registeredVoicesRef.current.map((v) => (v.id === created.id ? created : v))
          : [created, ...registeredVoicesRef.current];
      registeredVoicesRef.current = nextList;
      setRegisteredVoices(nextList);

      selectAgentVoice(created.id, nextList);
      appendTranscript(
        'system',
        `Registered voice "${created.name}" (${created.mode === 'cloned' ? 'Cloned Timbre' : `Gemini ${created.baseGeminiVoice} Match · ${created.detectedLanguage}`}).`
      );

      return {
        voice: created,
        elevenLabsWarning: typeof data.elevenLabsWarning === 'string' ? data.elevenLabsWarning : undefined,
      };
    },
    [appendTranscript, selectAgentVoice]
  );

  const deleteRegisteredVoice = useCallback(
    async (voiceId: string) => {
      const target = registeredVoicesRef.current.find((v) => v.id === voiceId);
      const nextList = registeredVoicesRef.current.filter((v) => v.id !== voiceId);
      registeredVoicesRef.current = nextList;
      setRegisteredVoices(nextList);

      if (voiceId === DEFAULT_NITISH_VOICE.id) {
        try {
          localStorage.setItem(NITISH_VOICE_DELETED_KEY, '1');
        } catch {
          // Ignore storage errors
        }
      }

      if (target?.elevenLabsVoiceId) {
        void fetch(`/api/voices/${encodeURIComponent(target.elevenLabsVoiceId)}`, {
          method: 'DELETE',
        }).catch(() => {});
      }

      if (voiceNameRef.current === voiceId) {
        selectAgentVoice('Fenrir', nextList);
      }
    },
    [selectAgentVoice]
  );

  const changeLanguagePreference = useCallback(
    (newLang: string) => {
      setLanguagePreference(newLang);
      languagePreferenceRef.current = newLang;
      if (wsReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'set_language',
            languagePreference: newLang,
          })
        );
        appendTranscript('system', `Agent spoken language switched to ${newLang}.`);
      }
    },
    [appendTranscript]
  );

  const sendTextPrompt = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const engine = ensureAudioEngine();
      engine.unlockAudio();

      if (status !== 'connected' || wsRef.current?.readyState !== WebSocket.OPEN) {
        queuedPromptRef.current = trimmed;
        if (status === 'disconnected' || status === 'error') {
          void connect(false);
        }
        return;
      }

      if (engine.getIsAgentSpeaking()) {
        handleBargeIn('manual');
      }
      ignoreAudioUntilNextTurnRef.current = false;

      activeTechIdRef.current = null;
      activeAgentIdRef.current = null;
      turnStartPerfRef.current = performance.now();
      firstAudioRecordedRef.current = false;
      turnInputBytesRef.current = trimmed.length * 40;
      turnOutputBytesRef.current = 0;

      appendTranscript('technician', trimmed, 'Text / Prompt Chip');
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
    },
    [appendTranscript, connect, ensureAudioEngine, handleBargeIn, status]
  );

  const streamDecodedFileRef = useRef<((file: File) => Promise<void>) | null>(null);

  const streamDecodedFile = useCallback(
    async (file: File) => {
      const engine = ensureAudioEngine();
      engine.unlockAudio();

      if (engine.getIsAgentSpeaking()) {
        handleBargeIn('manual');
      }
      ignoreAudioUntilNextTurnRef.current = false;
      uploadCancelRef.current = false;
      setIsUploadingAudio(true);

      try {
        const { chunks, durationSec } = await decodeAudioFileToPcm16kChunks(file);
        appendTranscript(
          'technician',
          `Uploaded voice clip: ${file.name} (${durationSec.toFixed(1)}s)`,
          'Audio Upload · 16 kHz PCM'
        );

        turnStartPerfRef.current = performance.now();
        firstAudioRecordedRef.current = false;
        turnInputBytesRef.current = 0;
        turnOutputBytesRef.current = 0;

        for (let i = 0; i < chunks.length; i++) {
          if (uploadCancelRef.current || !wsReadyRef.current || wsRef.current?.readyState !== WebSocket.OPEN) {
            break;
          }
          const chunk = chunks[i];
          wsRef.current.send(JSON.stringify({ type: 'audio', data: chunk }));
          turnInputBytesRef.current += Math.floor((chunk.length * 3) / 4);
          setInputLevel(0.45 + ((i % 4) * 0.12));
          await new Promise((r) => setTimeout(r, 40));
        }

        if (wsReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'audio_stream_end' }));
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Unable to decode audio file: ${err.message}`
            : 'Unsupported audio file format.'
        );
      } finally {
        setInputLevel(0);
        setIsUploadingAudio(false);
      }
    },
    [appendTranscript, ensureAudioEngine, handleBargeIn]
  );

  useEffect(() => {
    streamDecodedFileRef.current = streamDecodedFile;
  }, [streamDecodedFile]);

  const uploadAudioFile = useCallback(
    async (file: File) => {
      const engine = ensureAudioEngine();
      engine.unlockAudio();

      if (status !== 'connected' || !wsReadyRef.current || wsRef.current?.readyState !== WebSocket.OPEN) {
        queuedAudioFileRef.current = file;
        if (status === 'disconnected' || status === 'error') {
          void connect(false);
        }
        return;
      }

      await streamDecodedFile(file);
    },
    [connect, ensureAudioEngine, status, streamDecodedFile]
  );

  const cancelAudioUpload = useCallback(() => {
    uploadCancelRef.current = true;
    setIsUploadingAudio(false);
    setInputLevel(0);
  }, []);

  const manualConfirmPending = useCallback(() => {
    const active = pendingRef.current;
    if (!active) return;

    const { createdTicket } = commitConfirmedRecord(active, 'Manual Control');
    appendTranscript(
      'tool',
      `Manual Confirm & Execute (${active.confirmationId}) → ${createdTicket ? createdTicket.id : 'Inventory updated'}`,
      'Operator Override Confirmed'
    );

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'text',
          text: `[System Confirmation Notice: The operator manually clicked Confirm & Execute on ${active.confirmationId} (${active.title}). It is already executed and logged as ${createdTicket?.id || 'completed'}. Briefly acknowledge completion in one short sentence without calling execute_confirmed_action again.]`,
        })
      );
    }
  }, [appendTranscript, commitConfirmedRecord]);

  const manualCancelPending = useCallback(() => {
    const active = pendingRef.current;
    if (!active) return;

    setPendingConfirmation(null);
    pendingRef.current = null;
    appendTranscript('tool', `Cancelled staged action ${active.confirmationId} (${active.title}).`);

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'text',
          text: `[System Cancellation Notice: The operator clicked Cancel on ${active.confirmationId}. Briefly acknowledge cancellation.]`,
        })
      );
    }
  }, [appendTranscript]);

  const addManualFieldKnowledge = useCallback(
    (topic: string, rawNote: string, language: string) => {
      const newDoc = structureFieldKnowledgeNote({
        topic,
        raw_note: rawNote,
        language,
        existingCount: knowledgeRef.current.filter((d) => d.id.startsWith('FIELD-')).length,
      });
      setKnowledgeBase((prev) => [newDoc, ...prev]);
      setCitations((prev) => [
        {
          id: newDoc.id,
          title: newDoc.title,
          category: newDoc.category,
          equipment: newDoc.equipment,
          matchedTerms: newDoc.keywords.slice(0, 5),
          snippet: newDoc.content,
          score: 99,
          retrievedAt: nowTimeLabel(),
        },
        ...prev.slice(0, 3),
      ]);
      appendTranscript('tool', `Captured & Indexed Field Knowledge ${newDoc.id}: "${newDoc.title}"`);
      return newDoc;
    },
    [appendTranscript]
  );

  const resetWorkspaceData = useCallback(() => {
    setKnowledgeBase(INITIAL_KNOWLEDGE_BASE);
    setInventory(INITIAL_INVENTORY);
    setTickets(INITIAL_TICKETS);
    setCitations([]);
    setHighlightedSkus([]);
    setPendingConfirmation(null);
    setTelemetry((prev) => ({
      ...prev,
      confirmedActionsCount: 0,
    }));
    localStorage.removeItem(STORAGE_KEYS.knowledge);
    localStorage.removeItem(STORAGE_KEYS.inventory);
    localStorage.removeItem(STORAGE_KEYS.tickets);
    localStorage.removeItem(STORAGE_KEYS.confirmedCount);
    appendTranscript('system', 'Plant Knowledge Base, Inventory, and Operations Ledger reset to baseline.');
  }, [appendTranscript]);

  useEffect(() => {
    return () => {
      audioEngineRef.current?.dispose();
      wsRef.current?.close();
    };
  }, []);

  return {
    status,
    errorMsg,
    micActive,
    voiceMode,
    setVoiceMode,
    audioDevices,
    selectedDeviceId,
    changeMicDevice,
    voiceName,
    setVoiceName: selectAgentVoice,
    registeredVoices,
    hasElevenLabsKey,
    registerCustomVoice,
    deleteRegisteredVoice,
    languagePreference,
    changeLanguagePreference,
    isUploadingAudio,
    uploadAudioFile,
    cancelAudioUpload,
    inputLevel,
    outputLevel,
    knowledgeBase,
    inventory,
    tickets,
    citations,
    highlightedSkus,
    pendingConfirmation,
    transcript,
    telemetry,
    connect,
    disconnect,
    toggleMic,
    startPushToTalk,
    stopPushToTalk,
    handleBargeIn,
    sendTextPrompt,
    manualConfirmPending,
    manualCancelPending,
    addManualFieldKnowledge,
    resetWorkspaceData,
  };
}
