import React from 'react';

interface AudioSpectrumProps {
  inputLevel: number;
  outputLevel: number;
  micActive: boolean;
  isConnected: boolean;
}

const BAR_WEIGHTS = [0.35, 0.55, 0.78, 0.95, 1.0, 0.88, 0.92, 0.72, 0.84, 0.62, 0.48, 0.3];

export const AudioSpectrum: React.FC<AudioSpectrumProps> = ({
  inputLevel,
  outputLevel,
  micActive,
  isConnected,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#0D131F] border border-slate-800/90">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-300 truncate">
            Technician Mic Stream
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
            16 kHz PCM · {micActive ? 'Capturing' : 'Muted'}
          </div>
        </div>
        <div className="flex items-end gap-1 h-7 shrink-0" aria-hidden="true">
          {BAR_WEIGHTS.map((weight, idx) => {
            const activeHeight = micActive
              ? Math.max(14, Math.min(100, Math.round(inputLevel * weight * 115)))
              : 12;
            return (
              <span
                key={`in-${idx}`}
                className={`w-1 rounded-xs transition-all duration-75 ${
                  micActive && inputLevel > 0.05 ? 'bg-emerald-400' : 'bg-slate-700'
                }`}
                style={{ height: `${activeHeight}%` }}
              />
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 sm:border-l sm:border-slate-800 sm:pl-4">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-300 truncate">
            Agent Voice Output
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
            24 kHz PCM · {outputLevel > 0.03 ? 'Speaking' : isConnected ? 'Standby' : 'Offline'}
          </div>
        </div>
        <div className="flex items-end gap-1 h-7 shrink-0" aria-hidden="true">
          {BAR_WEIGHTS.map((weight, idx) => {
            const activeHeight =
              outputLevel > 0.02
                ? Math.max(14, Math.min(100, Math.round(outputLevel * weight * 115)))
                : 12;
            return (
              <span
                key={`out-${idx}`}
                className={`w-1 rounded-xs transition-all duration-75 ${
                  outputLevel > 0.02 ? 'bg-amber-400' : 'bg-slate-700'
                }`}
                style={{ height: `${activeHeight}%` }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
