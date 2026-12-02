function float32To16BitPcmBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function downsampleBuffer(buffer: Float32Array, inputRate: number, targetRate: number): Float32Array {
  if (inputRate === targetRate) return buffer;
  const ratio = inputRate / targetRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(low + 1, buffer.length - 1);
    const frac = srcIdx - low;
    result[i] = buffer[low] * (1 - frac) + buffer[high] * frac;
  }
  return result;
}

function base64ToFloat3224k(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export async function decodeAudioFileToPcm16kChunks(
  file: File
): Promise<{ chunks: string[]; durationSec: number; totalBytes: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const decodeCtx = new AudioContext();
  try {
    const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
    const numChannels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const mono = new Float32Array(length);

    for (let ch = 0; ch < numChannels; ch++) {
      const channelData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += channelData[i] / numChannels;
      }
    }

    const pcm16k = downsampleBuffer(mono, audioBuffer.sampleRate, 16000);
    const samplesPerChunk = 3200; // 200ms per chunk at 16 kHz
    const chunks: string[] = [];

    for (let offset = 0; offset < pcm16k.length; offset += samplesPerChunk) {
      const slice = pcm16k.subarray(offset, Math.min(offset + samplesPerChunk, pcm16k.length));
      chunks.push(float32To16BitPcmBase64(slice));
    }

    return {
      chunks,
      durationSec: audioBuffer.duration,
      totalBytes: pcm16k.length * 2,
    };
  } finally {
    await decodeCtx.close();
  }
}

export class LiveAudioEngine {
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private muteGain: GainNode | null = null;

  private outputAnalyser: AnalyserNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private isPlaying = false;
  private rafId: number | null = null;

  private onInputLevel?: (level: number) => void;
  private onOutputLevel?: (level: number) => void;
  private onSpeechStart?: () => void;
  private isUserSpeaking = false;
  private silenceFrames = 0;

  constructor(callbacks?: {
    onInputLevel?: (level: number) => void;
    onOutputLevel?: (level: number) => void;
    onSpeechStart?: () => void;
  }) {
    this.onInputLevel = callbacks?.onInputLevel;
    this.onOutputLevel = callbacks?.onOutputLevel;
    this.onSpeechStart = callbacks?.onSpeechStart;
  }

  private ensureOutputContext(): AudioContext {
    if (!this.outputCtx || this.outputCtx.state === 'closed') {
      this.outputCtx = new AudioContext({ sampleRate: 24000 });
      this.outputAnalyser = this.outputCtx.createAnalyser();
      this.outputAnalyser.fftSize = 256;
      this.outputAnalyser.connect(this.outputCtx.destination);
      this.startOutputMeterLoop();
    }
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }
    return this.outputCtx;
  }

  unlockAudio(): void {
    this.ensureOutputContext();
  }

  private startOutputMeterLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    const data = new Uint8Array(128);
    const tick = () => {
      if (this.outputAnalyser && this.activeSources.size > 0) {
        this.outputAnalyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sum / data.length) * 3.2);
        this.onOutputLevel?.(rms);
      } else {
        this.onOutputLevel?.(0);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  static async listAudioInputs(): Promise<Array<{ deviceId: string; label: string }>> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${idx + 1}`,
      }));
  }

  async startMicrophone(
    onAudioChunk: (base64Pcm16k: string, byteLength: number) => void,
    deviceId?: string
  ): Promise<void> {
    this.ensureOutputContext();

    if (this.micStream) {
      this.stopMicrophone();
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    };
    if (deviceId && deviceId !== 'default') {
      audioConstraints.deviceId = { exact: deviceId };
    }

    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
    });

    this.inputCtx = new AudioContext({ sampleRate: 16000 });
    if (this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume();
    }

    this.micSource = this.inputCtx.createMediaStreamSource(this.micStream);
    this.processor = this.inputCtx.createScriptProcessor(2048, 1, 1);
    this.muteGain = this.inputCtx.createGain();
    this.muteGain.gain.value = 0;

    this.processor.onaudioprocess = (event) => {
      const raw = event.inputBuffer.getChannelData(0);
      const resampled = downsampleBuffer(raw, this.inputCtx?.sampleRate || 16000, 16000);

      let sum = 0;
      for (let i = 0; i < resampled.length; i++) {
        sum += resampled[i] * resampled[i];
      }
      const rms = Math.min(1, Math.sqrt(sum / resampled.length) * 4.0);
      this.onInputLevel?.(rms);

      // Simple energy-based speech onset detection for latency & barge-in awareness
      if (rms > 0.08) {
        this.silenceFrames = 0;
        if (!this.isUserSpeaking) {
          this.isUserSpeaking = true;
          this.onSpeechStart?.();
        }
      } else {
        this.silenceFrames += 1;
        if (this.silenceFrames > 10) {
          this.isUserSpeaking = false;
        }
      }

      const base64 = float32To16BitPcmBase64(resampled);
      onAudioChunk(base64, resampled.length * 2);
    };

    this.micSource.connect(this.processor);
    this.processor.connect(this.muteGain);
    this.muteGain.connect(this.inputCtx.destination);
  }

  stopMicrophone(): void {
    this.isUserSpeaking = false;
    this.onInputLevel?.(0);

    try {
      this.processor?.disconnect();
      this.micSource?.disconnect();
      this.muteGain?.disconnect();
    } catch {
      // Ignore disconnect errors
    }

    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
    }

    if (this.inputCtx && this.inputCtx.state !== 'closed') {
      void this.inputCtx.close();
    }

    this.processor = null;
    this.micSource = null;
    this.muteGain = null;
    this.micStream = null;
    this.inputCtx = null;
  }

  enqueueOutputAudio(base64Pcm24k: string): number {
    const ctx = this.ensureOutputContext();
    const float32 = base64ToFloat3224k(base64Pcm24k);
    if (float32.length === 0) return 0;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    if (this.outputAnalyser) {
      source.connect(this.outputAnalyser);
    } else {
      source.connect(ctx.destination);
    }

    const startTime = Math.max(ctx.currentTime + 0.015, this.nextStartTime);
    source.start(startTime);
    this.nextStartTime = startTime + buffer.duration;
    this.isPlaying = true;
    this.activeSources.add(source);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.isPlaying = false;
      }
    };

    return float32.length * 2;
  }

  /**
   * Immediately halts all queued and currently playing 24kHz audio buffers for true barge-in.
   */
  stopPlayback(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    this.nextStartTime = this.outputCtx ? this.outputCtx.currentTime : 0;
    this.isPlaying = false;
    this.onOutputLevel?.(0);
  }

  getIsAgentSpeaking(): boolean {
    return this.isPlaying || this.activeSources.size > 0;
  }

  dispose(): void {
    this.stopMicrophone();
    this.stopPlayback();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.outputCtx && this.outputCtx.state !== 'closed') {
      void this.outputCtx.close();
    }
    this.outputCtx = null;
    this.outputAnalyser = null;
  }
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function fileToBase64(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  return uint8ArrayToBase64(new Uint8Array(buf));
}

function encodeFloat32ToWavBytes(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

export class VoiceSampleRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private muteGain: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private sampleRate = 16000;

  async start(deviceId?: string, onLevel?: (lvl: number) => void): Promise<void> {
    this.stopCleanup();
    this.chunks = [];

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    };
    if (deviceId && deviceId !== 'default') {
      audioConstraints.deviceId = { exact: deviceId };
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    this.ctx = new AudioContext({ sampleRate: 16000 });
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.sampleRate = this.ctx.sampleRate || 16000;

    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.processor = this.ctx.createScriptProcessor(2048, 1, 1);
    this.muteGain = this.ctx.createGain();
    this.muteGain.gain.value = 0;

    this.processor.onaudioprocess = (event) => {
      const raw = event.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(raw));
      if (onLevel) {
        let sum = 0;
        for (let i = 0; i < raw.length; i++) sum += raw[i] * raw[i];
        onLevel(Math.min(1, Math.sqrt(sum / raw.length) * 4.0));
      }
    };

    this.source.connect(this.processor);
    this.processor.connect(this.muteGain);
    this.muteGain.connect(this.ctx.destination);
  }

  stop(): { wavBlob: Blob; base64: string; durationSec: number; mimeType: string } {
    const totalLen = this.chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of this.chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    const rate = this.sampleRate;
    this.stopCleanup();

    const wavBytes = encodeFloat32ToWavBytes(merged, rate);
    const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    return {
      wavBlob,
      base64: uint8ArrayToBase64(wavBytes),
      durationSec: merged.length / rate,
      mimeType: 'audio/wav',
    };
  }

  stopCleanup(): void {
    try {
      this.processor?.disconnect();
      this.source?.disconnect();
      this.muteGain?.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.processor = null;
    this.source = null;
    this.muteGain = null;
    this.stream = null;
    this.ctx = null;
  }
}
