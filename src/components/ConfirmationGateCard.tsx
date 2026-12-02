import React from 'react';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import type { PendingConfirmation } from '../types/plant';

interface ConfirmationGateCardProps {
  pending: PendingConfirmation | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmationGateCard: React.FC<ConfirmationGateCardProps> = ({
  pending,
  onConfirm,
  onCancel,
}) => {
  if (!pending) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#111827]/70 px-4 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-200">
            Two-Step Spoken Read-Back Safety Gate
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Write actions (work orders, incident tickets, spare part deductions) stage here for spoken or manual confirmation before execution.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400 whitespace-nowrap shrink-0">
          Gate Armed · Idle
        </span>
      </div>
    );
  }

  const actionLabel =
    pending.actionType === 'create_work_order'
      ? 'Maintenance Work Order'
      : pending.actionType === 'create_ticket'
      ? 'Incident Ticket'
      : 'Inventory Adjustment';

  return (
    <div
      role="region"
      aria-label="Pending Spoken Read-Back Confirmation"
      className="rounded-lg border border-amber-500/45 bg-[#19150E] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Pending Spoken Read-Back Confirmation</span>
          </div>
          <h3 className="text-base font-semibold text-slate-100 leading-snug">
            {pending.title}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
            <span>{pending.confirmationId}</span>
            <span aria-hidden="true">·</span>
            <span>{actionLabel}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                pending.priority === 'CRITICAL' || pending.priority === 'HIGH'
                  ? 'text-amber-300 font-semibold'
                  : 'text-slate-300'
              }
            >
              Priority: {pending.priority}
            </span>
            <span aria-hidden="true">·</span>
            <span>Staged {pending.stagedAt}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-amber-500 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Confirm &amp; Execute</span>
          </button>
        </div>
      </div>

      <div className="text-xs text-slate-300 leading-relaxed border-t border-amber-500/20 pt-2.5 space-y-1.5">
        <p>{pending.details}</p>
        {pending.sku && (
          <div className="font-mono text-amber-200/90 tabular-nums">
            Part SKU: {pending.sku} · Stock Delta:{' '}
            {typeof pending.deltaQuantity === 'number'
              ? `${pending.deltaQuantity > 0 ? '+' : ''}${pending.deltaQuantity}`
              : '0'}
          </div>
        )}
        <p className="text-slate-400 italic">
          Spoken read-back: &ldquo;{pending.readbackPrompt}&rdquo;
        </p>
      </div>
    </div>
  );
};
