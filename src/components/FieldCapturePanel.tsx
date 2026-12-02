import React, { useState } from 'react';
import { Check, FilePlus2, Mic } from 'lucide-react';
import type { KnowledgeDocument } from '../types/plant';

interface FieldCapturePanelProps {
  onCapture: (topic: string, rawNote: string, language: string) => KnowledgeDocument;
  onDictateVoice?: () => void;
  micActive?: boolean;
}

export const FieldCapturePanel: React.FC<FieldCapturePanelProps> = ({
  onCapture,
  onDictateVoice,
  micActive = false,
}) => {
  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState('Hinglish');
  const [rawNote, setRawNote] = useState('');
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !rawNote.trim()) return;
    const doc = onCapture(topic, rawNote, language);
    setLastSavedId(doc.id);
    setTopic('');
    setRawNote('');
    window.setTimeout(() => setLastSavedId(null), 4000);
  };

  return (
    <section
      id="field-capture"
      className="rounded-lg border border-slate-800 bg-[#111827] p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FilePlus2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-base font-semibold text-slate-100 truncate">
            Field Knowledge Capture
          </h2>
        </div>
        {onDictateVoice ? (
          <button
            type="button"
            onClick={onDictateVoice}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              micActive
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-[#0B0F17] border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Mic className="w-3 h-3" />
            <span>{micActive ? 'Listening for Note...' : 'Dictate via Voice'}</span>
          </button>
        ) : (
          <span className="text-xs font-mono text-slate-500 whitespace-nowrap shrink-0">
            Live Corpus Indexing
          </span>
        )}
      </div>

      <p className="text-xs text-slate-400 leading-relaxed">
        Log shop-floor observations or dictate them live during a call. Notes are structured and indexed immediately into <code className="text-slate-300">search_plant_knowledge</code>.
      </p>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label htmlFor="field-topic" className="block text-[11px] font-medium text-slate-400 mb-1">
              Machine / Topic
            </label>
            <input
              id="field-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. CNC-Line-2 Strainer Quick Flush"
              required
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
            />
          </div>
          <div>
            <label htmlFor="field-lang" className="block text-[11px] font-medium text-slate-400 mb-1">
              Language
            </label>
            <select
              id="field-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-amber-500/60"
            >
              <option value="Hinglish">Hinglish</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Marathi">Marathi</option>
              <option value="Tamil">Tamil</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="field-note" className="block text-[11px] font-medium text-slate-400 mb-1">
            Technician Tip or Observation
          </label>
          <textarea
            id="field-note"
            rows={3}
            value={rawNote}
            onChange={(e) => setRawNote(e.target.value)}
            placeholder="e.g. Agar CNC-Line-2 ka coolant pressure 2.4 bar se kam ho toh SV-12 valve tap karne se pehle suction strainer zaroor saaf karein."
            required
            className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60 resize-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          {lastSavedId ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              <span>Indexed {lastSavedId}</span>
            </span>
          ) : (
            <span className="text-[11px] text-slate-500">
              Persisted to local knowledge store
            </span>
          )}

          <button
            type="submit"
            className="px-4 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Index Field Tip
          </button>
        </div>
      </form>
    </section>
  );
};
