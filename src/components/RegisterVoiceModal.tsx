import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { VoiceSampleRecorder, fileToBase64 } from '../lib/audioEngine';
import type { RegisteredVoice } from '../types/plant';

interface RegisterVoiceModalProps {
  open: boolean;
  onClose: () => void;
  selectedDeviceId: string;
  activeVoiceId: string;
  registeredVoices: RegisteredVoice[];
  hasElevenLabsKey: boolean;
  onRegister: (params: {
    voiceId?: string;
    name: string;
    mimeType?: string;
    audioBase64?: string;
    useSampleAsset?: boolean;
    elevenLabsVoiceId?: string;
  }) => Promise<{ voice: RegisteredVoice; elevenLabsWarning?: string }>;
  onSelectVoice: (voiceId: string) => void;
  onDeleteVoice: (voiceId: string) => Promise<void>;
}

export const RegisterVoiceModal: React.FC<RegisterVoiceModalProps> = ({
  open,
  onClose,
  selectedDeviceId,
  activeVoiceId,
  registeredVoices,
  hasElevenLabsKey,
  onRegister,
  onSelectVoice,
  onDeleteVoice,
}) => {
  const [voiceLabel, setVoiceLabel] = useState('Nitish (My Voice)');
  const [elevenVoiceId, setElevenVoiceId] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordLevel, setRecordLevel] = useState(0);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [sampleReady, setSampleReady] = useState<{
    label: string;
    mimeType?: string;
    audioBase64?: string;
    previewUrl?: string;
    useSampleAsset?: boolean;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const recorderRef = useRef<VoiceSampleRecorder | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      recorderRef.current?.stopCleanup();
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsRecording(false);
      setRecordLevel(0);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      recorderRef.current?.stopCleanup();
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const startRecording = async () => {
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const recorder = new VoiceSampleRecorder();
      recorderRef.current = recorder;
      await recorder.start(selectedDeviceId, (lvl) => setRecordLevel(lvl));
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Microphone unavailable: ${err.message}`
          : 'Unable to access microphone for voice registration.'
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setRecordLevel(0);
    if (!recorderRef.current) return;

    const result = recorderRef.current.stop();
    if (result.durationSec < 1.5) {
      setErrorMsg('Please record at least 2 seconds of clear speech.');
      return;
    }

    const previewUrl = URL.createObjectURL(result.wavBlob);
    setSampleReady({
      label: `Mic Recording (${result.durationSec.toFixed(1)}s WAV)`,
      mimeType: result.mimeType,
      audioBase64: result.base64,
      previewUrl,
    });
  };

  const handleFilePicked = async (file: File) => {
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const base64 = await fileToBase64(file);
      const previewUrl = URL.createObjectURL(file);
      setSampleReady({
        label: `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`,
        mimeType: file.type || (file.name.endsWith('.mp3') ? 'audio/mp3' : 'audio/wav'),
        audioBase64: base64,
        previewUrl,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read selected audio file.');
    }
  };

  const loadWorkspaceSample = () => {
    setErrorMsg(null);
    setStatusNotice(null);
    setSampleReady({
      label: 'Uploaded Clip: Nitish (lucky) voice sample',
      previewUrl:
        '/assets/aistudio/ElevenLabs_2026-11-17T11_01_43_Nitish_lucky__ivc_s50_sim75_v4_a79c0243.mp3',
      useSampleAsset: true,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sampleReady) {
      setErrorMsg('Record a short sample, upload an audio file, or load your uploaded clip first.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setStatusNotice(null);

    try {
      const result = await onRegister({
        name: voiceLabel.trim() || 'My Operator Voice',
        mimeType: sampleReady.mimeType,
        audioBase64: sampleReady.audioBase64,
        useSampleAsset: sampleReady.useSampleAsset,
        elevenLabsVoiceId: elevenVoiceId.trim() || undefined,
      });

      const modeText =
        result.voice.mode === 'cloned'
          ? 'Cloned vocal timbre registered and active.'
          : `Registered & active (matched Gemini ${result.voice.baseGeminiVoice} voice + your ${result.voice.detectedLanguage} cadence).`;
      setStatusNotice(
        result.elevenLabsWarning ? `${modeText} Note: ${result.elevenLabsWarning}` : modeText
      );
      setSampleReady(null);
      setElevenVoiceId('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Voice registration failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-voice-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-800 bg-[#111827] text-slate-100 overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div>
            <h2 id="register-voice-title" className="text-base font-semibold text-slate-100">
              My Agent Voice Studio
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {hasElevenLabsKey
                ? 'Analyze your voice for Gemini Live cadence matching, or link an ElevenLabs Voice ID for 1:1 cloned audio synthesis.'
                : 'Gemini audio profiling matches your vocal register, cadence, and language style directly from your recording or uploaded clip.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice registration"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="custom-voice-name" className="block text-xs font-medium text-slate-300">
                  Agent Voice Name
                </label>
                <input
                  id="custom-voice-name"
                  type="text"
                  value={voiceLabel}
                  onChange={(e) => setVoiceLabel(e.target.value)}
                  maxLength={60}
                  placeholder="e.g., Nitish (My Voice)"
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="eleven-voice-id" className="block text-xs font-medium text-slate-300">
                  ElevenLabs Voice ID (Optional)
                </label>
                <input
                  id="eleven-voice-id"
                  type="text"
                  value={elevenVoiceId}
                  onChange={(e) => setElevenVoiceId(e.target.value)}
                  maxLength={64}
                  placeholder="Paste Voice ID for exact clone TTS"
                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Provide a 5–15 Second Voice Sample
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {isRecording ? (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-red-500 hover:bg-red-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span className="font-mono tabular-nums">Stop Recording ({recordSeconds}s)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-emerald-500/15 border border-emerald-500/40 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Record My Voice</span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFilePicked(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isRecording}
                  className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-700 bg-[#0B0F17] hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-400" />
                  <span>Upload Audio (.mp3/.wav)</span>
                </button>

                <button
                  type="button"
                  onClick={loadWorkspaceSample}
                  disabled={isRecording}
                  className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-700 bg-[#0B0F17] hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Use Uploaded Nitish Clip</span>
                </button>
              </div>

              {isRecording && (
                <div className="rounded-lg border border-emerald-500/30 bg-[#0B0F17] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono text-emerald-400 tabular-nums">
                    <span>Recording microphone input... speak naturally in your language</span>
                    <span>{recordSeconds}s</span>
                  </div>
                  <div className="h-2 rounded bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-[width] duration-75"
                      style={{ width: `${Math.min(100, Math.round(recordLevel * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              {sampleReady && !isRecording && (
                <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200 truncate">{sampleReady.label}</span>
                    <button
                      type="button"
                      onClick={() => setSampleReady(null)}
                      className="text-slate-400 hover:text-slate-200 text-xs cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  {sampleReady.previewUrl && (
                    <audio controls src={sampleReady.previewUrl} className="w-full h-9" />
                  )}
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/25 px-3.5 py-2.5 text-xs text-red-200">
                {errorMsg}
              </div>
            )}

            {statusNotice && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/25 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{statusNotice}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 min-h-[40px] rounded-lg border border-slate-700 bg-[#0B0F17] hover:bg-slate-800 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isRecording || !sampleReady}
                className="px-4 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSubmitting ? 'Analyzing & Registering...' : 'Register as Agent Voice'}
              </button>
            </div>
          </form>

          {registeredVoices.length > 0 && (
            <div className="border-t border-slate-800 pt-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-300">
                Registered Agent Voices ({registeredVoices.length})
              </div>
              <div className="space-y-2">
                {registeredVoices.map((rv) => {
                  const isActive = rv.id === activeVoiceId;
                  return (
                    <div
                      key={rv.id}
                      className={`rounded-lg border p-3.5 space-y-2.5 ${
                        isActive
                          ? 'border-amber-500/50 bg-[#19150E]'
                          : 'border-slate-800 bg-[#0B0F17]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-slate-100">{rv.name}</span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="font-mono text-amber-400">
                              {rv.mode === 'cloned'
                                ? `Cloned Stream (${rv.elevenLabsVoiceId})`
                                : `Gemini ${rv.baseGeminiVoice} Match`}
                            </span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="text-slate-400">{rv.detectedLanguage}</span>
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            {rv.speakingStyle}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSelectVoice(rv.id)}
                            disabled={isActive}
                            className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              isActive
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                            }`}
                          >
                            {isActive ? 'Active Voice' : 'Use Voice'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteVoice(rv.id)}
                            aria-label={`Remove ${rv.name}`}
                            className="p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-red-400 hover:border-red-500/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {rv.isDefaultSample && (
                        <div className="pt-1 border-t border-slate-800/70">
                          <audio
                            controls
                            src="/assets/aistudio/ElevenLabs_2026-11-17T11_01_43_Nitish_lucky__ivc_s50_sim75_v4_a79c0243.mp3"
                            className="w-full h-8"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
