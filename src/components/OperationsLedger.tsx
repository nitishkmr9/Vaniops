import React, { useState } from 'react';
import { ClipboardList, Package, RotateCcw, Search } from 'lucide-react';
import type { InventoryItem, OperationsTicket } from '../types/plant';

interface OperationsLedgerProps {
  tickets: OperationsTicket[];
  inventory: InventoryItem[];
  highlightedSkus: string[];
  onReset: () => void;
}

export const OperationsLedger: React.FC<OperationsLedgerProps> = ({
  tickets,
  inventory,
  highlightedSkus,
  onReset,
}) => {
  const [activeTab, setActiveTab] = useState<'tickets' | 'inventory'>('tickets');
  const [searchQuery, setSearchQuery] = useState('');

  const q = searchQuery.trim().toLowerCase();

  const filteredTickets = tickets.filter((t) => {
    if (!q) return true;
    return (
      t.id.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.details.toLowerCase().includes(q) ||
      (t.relatedSku && t.relatedSku.toLowerCase().includes(q))
    );
  });

  const filteredInventory = inventory.filter((item) => {
    if (!q) return true;
    return (
      item.sku.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      item.bay.toLowerCase().includes(q) ||
      item.system.toLowerCase().includes(q)
    );
  });

  return (
    <section
      id="operations-ledger"
      className="rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0F17] border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'tickets'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Tickets &amp; Work Orders ({tickets.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Spare Parts Inventory ({inventory.length})</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'tickets'
                  ? 'Filter tickets, IDs, or SKUs...'
                  : 'Filter SKUs, bays, or systems...'
              }
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
            />
          </div>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border border-slate-800 bg-[#0B0F17] hover:bg-slate-800 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Baseline</span>
          </button>
        </div>
      </div>

      {activeTab === 'tickets' ? (
        <div className="overflow-x-auto border border-slate-800 rounded-lg bg-[#0B0F17]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-medium bg-[#0D131F]">
                <th className="py-2.5 px-3.5 whitespace-nowrap">Record ID</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Category</th>
                <th className="py-2.5 px-3.5">Summary &amp; Technical Notes</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Priority</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Part / Delta</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Gate Audit</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap text-right">Logged At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No matching work orders or incident tickets found.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="py-3 px-3.5 font-mono font-semibold text-amber-400 whitespace-nowrap">
                      {t.id}
                    </td>
                    <td className="py-3 px-3.5 text-slate-300 whitespace-nowrap">{t.type}</td>
                    <td className="py-3 px-3.5 max-w-md">
                      <div className="font-medium text-slate-100">{t.title}</div>
                      <div className="text-slate-400 mt-0.5 line-clamp-2">{t.details}</div>
                    </td>
                    <td className="py-3 px-3.5 font-mono whitespace-nowrap">
                      <span
                        className={
                          t.priority === 'CRITICAL'
                            ? 'text-red-400 font-semibold'
                            : t.priority === 'HIGH'
                            ? 'text-amber-400 font-semibold'
                            : 'text-slate-300'
                        }
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 font-mono text-slate-300 whitespace-nowrap tabular-nums">
                      {t.relatedSku ? (
                        <span>
                          {t.relatedSku}
                          {typeof t.quantityDelta === 'number' && t.quantityDelta !== 0
                            ? ` (${t.quantityDelta > 0 ? '+' : ''}${t.quantityDelta})`
                            : ''}
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3.5 font-mono whitespace-nowrap">
                      <span
                        className={
                          t.status === 'RESOLVED'
                            ? 'text-emerald-400'
                            : t.status === 'IN_PROGRESS'
                            ? 'text-amber-300'
                            : 'text-sky-400'
                        }
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-slate-400 whitespace-nowrap">
                      {t.confirmedVia}
                    </td>
                    <td className="py-3 px-3.5 font-mono text-slate-400 whitespace-nowrap text-right tabular-nums">
                      {t.createdAt}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-800 rounded-lg bg-[#0B0F17]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-medium bg-[#0D131F]">
                <th className="py-2.5 px-3.5 whitespace-nowrap">SKU Code</th>
                <th className="py-2.5 px-3.5">Spare Part Description</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Target System</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Warehouse Bay</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap text-right">On Hand</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">Stock State</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap text-right">Last Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredInventory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No spare parts match your filter.
                  </td>
                </tr>
              ) : (
                filteredInventory.map((item) => {
                  const isHighlighted = highlightedSkus.includes(item.sku);
                  const isLow = item.quantity <= item.reorderThreshold;
                  return (
                    <tr
                      key={item.sku}
                      className={`transition-colors ${
                        isHighlighted ? 'bg-amber-950/20' : 'hover:bg-slate-900/50'
                      }`}
                    >
                      <td className="py-3 px-3.5 font-mono font-semibold text-amber-400 whitespace-nowrap">
                        {item.sku}
                      </td>
                      <td className="py-3 px-3.5 text-slate-100 font-medium">{item.name}</td>
                      <td className="py-3 px-3.5 text-slate-300 whitespace-nowrap">{item.system}</td>
                      <td className="py-3 px-3.5 font-mono text-slate-200 whitespace-nowrap">
                        {item.bay}
                      </td>
                      <td className="py-3 px-3.5 font-mono text-slate-100 text-right whitespace-nowrap tabular-nums">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="py-3 px-3.5 font-mono whitespace-nowrap">
                        <span className={isLow ? 'text-red-400 font-semibold' : 'text-emerald-400'}>
                          {isLow ? 'LOW STOCK · REORDER' : 'NOMINAL'}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 font-mono text-slate-400 text-right whitespace-nowrap tabular-nums">
                        {item.lastUpdated}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
