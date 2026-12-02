import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Mic,
  MicOff,
  Radio,
  Send,
  Square,
  Upload,
  UserPlus,
} from 'lucide-react';
import { AudioSpectrum } from './components/AudioSpectrum';
import { ConfirmationGateCard } from './components/ConfirmationGateCard';
import { FieldCapturePanel } from './components/FieldCapturePanel';
import { GroundedSourcesPanel } from './components/GroundedSourcesPanel';
import { OperationsLedger } from './components/OperationsLedger';
import { RegisterVoiceModal } from './components/RegisterVoiceModal';
import { useVaniOpsLive } from './hooks/useVaniOpsLive';

const SAMPLE_PROMPTS = [
  {
    label: 'Hinglish: CNC-Line-2 Garam / E-402',
    prompt: 'CNC-Line-2 mein spindle bahut garam ho raha hai aur error E-402 aa raha hai, kya karun aur kya part stock mein hai?',
  },
  {
    label: 'English: Cold Room B Alarm',
    prompt: 'Cold Room B temperature alarm just crossed 4.5 degrees C. What is the protocol and escalation rule?',
  },
  {
    label: 'Hinglish: Packaging Line 3 Jam',
    prompt: 'Packaging Line 3 conveyor jam ho gaya hai, purane ticket check karo aur PE-09 sensor aur belt stock batao.',
  },
  {
    label: 'Stage Work Order + Deduct SKU',
    prompt: 'Create a HIGH priority maintenance work order for CNC-Line-2 SV-12 solenoid replacement and deduct 1 unit of SKU VLV-24V-NC.',
  },
  {
    label: 'Confirm Staged Action',
    prompt: 'Confirm, execute the staged action now.',
  },
];

const VOICE_OPTIONS = ['Fenrir', 'Zephyr', 'Kore', 'Puck', 'Charon'];

const LANGUAGE_OPTIONS = [
  { value: 'Auto-Match', label: 'Lang: Auto-Match' },
  { value: 'Hindi', label: 'Lang: Hindi (हिन्दी)' },
  { value: 'Hinglish', label: 'Lang: Hinglish' },
  { value: 'English', label: 'Lang: English' },
  { value: 'Marathi', label: 'Lang: Marathi (मराठी)' },
  { value: 'Tamil', label: 'Lang: Tamil (தமிழ்)' },
  { value: 'Telugu', label: 'Lang: Telugu (తెలుగు)' },
  { value: 'Gujarati', label: 'Lang: Gujarati (ગુજરાતી)' },
  { value: 'Bengali', label: 'Lang: Bengali (বাংলা)' },
  { value: 'Kannada', label: 'Lang: Kannada (ಕನ್ನಡ)' },
  { value: 'Punjabi', label: 'Lang: Punjabi (ਪੰਜਾਬੀ)' },
];

export default function App() {
  const {
    status,
    errorMsg,
    micActive,
    voiceMode,
    setVoiceMode,
    audioDevices,
    selectedDeviceId,
    changeMicDevice,
    voiceName,
    setVoiceName,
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
  } = useVaniOpsLive();

  const [textInput, setTextInput] = useState('');
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [transcript]);

  // Spacebar Push-to-Talk support when in 'ptt' mode and not typing in a field
  useEffect(() => {
    if (voiceMode !== 'ptt') return;

    const isInputElement = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !isInputElement(e.target)) {
        e.preventDefault();
        void startPushToTalk();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isInputElement(e.target)) {
        e.preventDefault();
        stopPushToTalk();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [voiceMode, startPushToTalk, stopPushToTalk]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    sendTextPrompt(textInput);
    setTextInput('');
  };

  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  const statusLabel = micActive
    ? 'Mic Active · Listening'
    : isConnected
    ? 'Live Connected'
    : isConnecting
    ? 'Connecting...'
    : status === 'error'
    ? 'Connection Error'
    : 'Disconnected';

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#voice-console"
            className="text-lg font-display font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            VaniOps Live
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <a
              href="#voice-console"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Voice Console
            </a>
            <a
              href="#grounded-sources"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Grounded Sources
            </a>
            <a
              href="#field-capture"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Field Capture
            </a>
            <a
              href="#operations-ledger"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Operations Ledger
            </a>
          </nav>

          <div className="shrink-0">
            {isConnected ? (
              <button
                type="button"
                onClick={disconnect}
                className="px-4 py-2 min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                End Session
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void connect(false)}
                disabled={isConnecting}
                className="px-4 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isConnecting ? 'Connecting...' : 'Connect Live'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Live Telemetry & Commercial Viability KPI Strip */}
        <section
          aria-label="Live Voice Telemetry and Commercial Impact"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
        >
          <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
            <div className="text-xs font-medium text-slate-400">
              Audio-to-First-Byte Latency
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">
                {telemetry.lastLatencyMs !== null ? `${telemetry.lastLatencyMs} ms` : '— ms'}
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {telemetry.avgLatencyMs !== null ? `Avg ${telemetry.avgLatencyMs} ms` : 'Awaiting turn'}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
            <div className="text-xs font-medium text-slate-400">
              Est. Turn Audio Cost
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">
                ${telemetry.lastTurnCostUsd.toFixed(4)}
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                Session ${telemetry.totalSessionCostUsd.toFixed(4)}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
            <div className="text-xs font-medium text-slate-400">
              Est. Time Saved per Query
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums">
                {telemetry.timeSavedPerQueryMin.toFixed(1)} min
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                Total {(telemetry.queriesAnswered * telemetry.timeSavedPerQueryMin).toFixed(1)} min saved
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
            <div className="text-xs font-medium text-slate-400">
              Confirmed Backend Actions
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-mono font-semibold text-amber-400 tabular-nums">
                {telemetry.confirmedActionsCount}
              </span>
              <span className="text-xs font-mono text-slate-500">
                Read-back gate verified
              </span>
            </div>
          </div>
        </section>

        {/* Primary 2-Column Control Room Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: Voice Console, Safety Confirmation Gate, Transcript, Prompts */}
          <section
            id="voice-console"
            className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5 flex flex-col gap-4"
          >
            {/* Console Header & Controls */}
            <div className="flex flex-col gap-3 pb-3.5 border-b border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-lg font-semibold text-slate-100">
                      Plant Floor Voice Console
                    </h1>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300">
                      {(isConnected || micActive) && (
                        <span
                          className={`w-2 h-2 rounded-full ${
                            micActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={
                          micActive
                            ? 'text-emerald-400'
                            : isConnected
                            ? 'text-amber-400'
                            : status === 'error'
                            ? 'text-red-400'
                            : 'text-slate-400'
                        }
                      >
                        {statusLabel}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Speak in your own voice (English, Hindi, or Hinglish) · Automatic mid-sentence barge-in enabled
                  </p>
                </div>

                {/* Hands-Free vs Hold-to-Talk Mode Switch */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0F17] border border-slate-800 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (micActive) stopPushToTalk();
                      setVoiceMode('handsfree');
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      voiceMode === 'handsfree'
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Hands-Free Mic
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (micActive) stopPushToTalk();
                      setVoiceMode('ptt');
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      voiceMode === 'ptt'
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Hold to Talk
                  </button>
                </div>
              </div>

              {/* Voice & Microphone Hardware Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {audioDevices.length > 0 && (
                    <div className="min-w-0">
                      <label htmlFor="mic-device-select" className="sr-only">
                        Microphone Input Device
                      </label>
                      <select
                        id="mic-device-select"
                        value={selectedDeviceId}
                        onChange={(e) => void changeMicDevice(e.target.value)}
                        className="max-w-[210px] truncate px-2.5 py-2 min-h-[40px] rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
                      >
                        <option value="default">Mic: System Default</option>
                        {audioDevices.map((dev) => (
                          <option key={dev.deviceId} value={dev.deviceId}>
                            Mic: {dev.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <label htmlFor="voice-select" className="sr-only">
                    Agent Voice
                  </label>
                  <select
                    id="voice-select"
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    disabled={isConnecting}
                    title="Select studio voice or your registered custom agent voice"
                    className="max-w-[200px] truncate px-2.5 py-2 min-h-[40px] rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-200 disabled:opacity-50 focus:outline-none focus:border-amber-500/60"
                  >
                    {registeredVoices.length > 0 && (
                      <optgroup label="Registered Voices">
                        {registeredVoices.map((rv) => (
                          <option key={rv.id} value={rv.id}>
                            Agent: {rv.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Studio Voices">
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v} value={v}>
                          Agent: {v}
                        </option>
                      ))}
                    </optgroup>
                  </select>

                  <button
                    type="button"
                    onClick={() => setVoiceModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-medium text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register My Voice</span>
                  </button>

                  <label htmlFor="language-select" className="sr-only">
                    Agent Language
                  </label>
                  <select
                    id="language-select"
                    value={languagePreference}
                    onChange={(e) => changeLanguagePreference(e.target.value)}
                    title="Select language for agent spoken replies"
                    className="px-2.5 py-2 min-h-[40px] rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-medium text-amber-300 focus:outline-none focus:border-amber-500/60"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {voiceMode === 'handsfree' ? (
                    <button
                      type="button"
                      onClick={() => void toggleMic()}
                      className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        micActive
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/25'
                      }`}
                    >
                      {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{micActive ? 'Mic Live · Mute' : 'Speak with My Voice'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onPointerDown={() => void startPushToTalk()}
                      onPointerUp={stopPushToTalk}
                      onPointerLeave={stopPushToTalk}
                      onPointerCancel={stopPushToTalk}
                      className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors select-none whitespace-nowrap shrink-0 cursor-pointer ${
                        micActive
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/25'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>{micActive ? 'Listening... Release to Send' : 'Hold to Speak (or Space)'}</span>
                    </button>
                  )}

                  <input
                    ref={audioFileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void uploadAudioFile(file);
                      }
                      e.target.value = '';
                    }}
                  />

                  {isUploadingAudio ? (
                    <button
                      type="button"
                      onClick={cancelAudioUpload}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Streaming Audio · Stop</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => audioFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-700 bg-[#0B0F17] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-amber-400" />
                      <span>Upload Audio (.mp3/.wav)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleBargeIn('manual')}
                    disabled={!isConnected}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-red-500/40 bg-red-950/30 hover:bg-red-950/60 disabled:opacity-40 text-xs font-semibold text-red-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Interrupt / Barge-In</span>
                  </button>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-950/25 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-red-200"
              >
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Live Dual Audio Meter */}
            <AudioSpectrum
              inputLevel={inputLevel}
              outputLevel={outputLevel}
              micActive={micActive}
              isConnected={isConnected}
            />

            {/* Two-Step Spoken Read-Back Safety Confirmation Gate */}
            <ConfirmationGateCard
              pending={pendingConfirmation}
              onConfirm={manualConfirmPending}
              onCancel={manualCancelPending}
            />

            {/* Live Scrolling Transcript */}
            <div className="flex-1 min-h-[260px] max-h-[340px] overflow-y-auto rounded-lg border border-slate-800 bg-[#0B0F17] p-3.5 space-y-3">
              {transcript.map((entry) => (
                <div
                  key={entry.id}
                  className={`flex flex-col gap-1 ${
                    entry.speaker === 'technician' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 tabular-nums">
                    <span
                      className={
                        entry.speaker === 'technician'
                          ? 'text-emerald-400 font-semibold'
                          : entry.speaker === 'agent'
                          ? 'text-amber-400 font-semibold'
                          : entry.speaker === 'tool'
                          ? 'text-sky-400 font-semibold'
                          : 'text-slate-400'
                      }
                    >
                      {entry.speaker === 'technician'
                        ? 'Technician'
                        : entry.speaker === 'agent'
                        ? 'VaniOps Agent'
                        : entry.speaker === 'tool'
                        ? 'Tool Execution'
                        : 'Console'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.timestamp}</span>
                    {entry.meta && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-400">{entry.meta}</span>
                      </>
                    )}
                  </div>

                  <div
                    className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed border ${
                      entry.speaker === 'technician'
                        ? 'bg-emerald-950/25 border-emerald-500/25 text-slate-100'
                        : entry.speaker === 'agent'
                        ? 'bg-[#111827] border-slate-800 text-slate-100'
                        : entry.speaker === 'tool'
                        ? 'bg-sky-950/20 border-sky-500/25 text-sky-200 font-mono text-[11px]'
                        : 'bg-[#0D131F] border-slate-800/70 text-slate-400'
                    }`}
                  >
                    {entry.text}
                    {entry.isStreaming && (
                      <span className="inline-block w-1.5 h-3 ml-1 bg-amber-400 animate-pulse align-middle" />
                    )}
                  </div>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>

            {/* Text Input + Sample Prompt Chips */}
            <div className="space-y-3 pt-1">
              <form onSubmit={handleFormSubmit} className="flex items-center gap-2.5">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Type an English or Hinglish shop-floor query (auto-connects if offline)..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Turn</span>
                </button>
              </form>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Radio className="w-3 h-3 text-amber-400" />
                  <span>One-Click Floor Test Prompts (Hinglish &amp; English):</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_PROMPTS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => sendTextPrompt(sample.prompt)}
                      className="px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0B0F17] hover:bg-slate-800 hover:border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Right Column: Grounded Sources & Quick Field Knowledge Capture */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <GroundedSourcesPanel
              citations={citations}
              knowledgeBase={knowledgeBase}
            />
            <FieldCapturePanel
              onCapture={addManualFieldKnowledge}
              onDictateVoice={() => void toggleMic()}
              micActive={micActive}
            />
          </div>
        </div>

        {/* Bottom Full-Width Section: Live Backend Tables */}
        <OperationsLedger
          tickets={tickets}
          inventory={inventory}
          highlightedSkus={highlightedSkus}
          onReset={resetWorkspaceData}
        />
      </main>

      <RegisterVoiceModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        selectedDeviceId={selectedDeviceId}
        activeVoiceId={voiceName}
        registeredVoices={registeredVoices}
        hasElevenLabsKey={hasElevenLabsKey}
        onRegister={registerCustomVoice}
        onSelectVoice={(id) => setVoiceName(id)}
        onDeleteVoice={deleteRegisteredVoice}
      />
    </div>
  );
}
