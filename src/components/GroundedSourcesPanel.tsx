import React, { useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import type { GroundedCitation, KnowledgeDocument } from '../types/plant';

interface GroundedSourcesPanelProps {
  citations: GroundedCitation[];
  knowledgeBase: KnowledgeDocument[];
}

export const GroundedSourcesPanel: React.FC<GroundedSourcesPanelProps> = ({
  citations,
  knowledgeBase,
}) => {
  const [tab, setTab] = useState<'citations' | 'corpus'>('citations');
  const [corpusFilter, setCorpusFilter] = useState('');

  const filteredCorpus = knowledgeBase.filter((doc) => {
    const q = corpusFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      doc.id.toLowerCase().includes(q) ||
      doc.title.toLowerCase().includes(q) ||
      doc.equipment.toLowerCase().includes(q) ||
      doc.content.toLowerCase().includes(q)
    );
  });

  return (
    <section
      id="grounded-sources"
      className="rounded-lg border border-slate-800 bg-[#111827] p-4 flex flex-col gap-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="text-base font-semibold text-slate-100 truncate">
            Grounded Sources
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0F17] border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setTab('citations')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'citations'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Active Citations ({citations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('corpus')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'corpus'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Plant Corpus ({knowledgeBase.length})
          </button>
        </div>
      </div>

      {tab === 'citations' ? (
        citations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 bg-[#0B0F17]/60 p-5 text-center space-y-1.5">
            <p className="text-sm font-medium text-slate-300">
              No grounded citations retrieved yet
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              Ask VaniOps Live about CNC fault E-402, Cold Room B alarms, Packaging Line 3 jams, or Boiler Feed Pump #1 to surface cited SOPs and wikis.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
            {citations.map((cite) => (
              <article
                key={cite.id}
                className="rounded-lg border border-slate-800 bg-[#0D131F] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
                  <span>
                    <strong className="text-amber-400 font-semibold">{cite.id}</strong>
                    {' · '}
                    {cite.category}
                    {' · '}
                    {cite.equipment}
                  </span>
                  <span className="text-slate-500 shrink-0">{cite.retrievedAt}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-100 leading-snug">
                  {cite.title}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {cite.snippet}
                </p>
                {cite.matchedTerms.length > 0 && (
                  <div className="text-[11px] font-mono text-emerald-400/90 pt-1">
                    Matched terms: {cite.matchedTerms.join(' · ')}
                  </div>
                )}
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={corpusFilter}
              onChange={(e) => setCorpusFilter(e.target.value)}
              placeholder="Filter SOPs, wikis, tickets, or field notes..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
            />
          </div>
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
            {filteredCorpus.map((doc) => (
              <article
                key={doc.id}
                className="rounded-lg border border-slate-800/90 bg-[#0D131F] p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                  <span>
                    <strong className="text-slate-200">{doc.id}</strong>
                    {' · '}
                    {doc.category}
                    {' · '}
                    {doc.equipment}
                  </span>
                  <span className="text-slate-500 shrink-0">{doc.updatedAt}</span>
                </div>
                <h3 className="text-xs font-semibold text-slate-100">{doc.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{doc.content}</p>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
