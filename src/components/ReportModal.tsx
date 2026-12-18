import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ReportReason } from '../types/app';

interface ReportModalProps {
  open: boolean;
  targetType: 'profile' | 'message' | 'room';
  targetId: string;
  targetUserId?: string;
  roomId?: string;
  contentSnapshot?: string;
  targetLabel?: string;
  onClose: () => void;
}

const REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'harassment', label: 'Harassment or abusive behavior' },
  { value: 'spam', label: 'Spam or unsolicited promotion' },
  { value: 'inappropriate', label: 'Inappropriate or unsafe content' },
  { value: 'underage', label: 'Age-policy violation / minor safety' },
  { value: 'impersonation', label: 'Impersonation or fake identity' },
  { value: 'other', label: 'Other community guideline violation' },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  open,
  targetType,
  targetId,
  targetUserId,
  roomId,
  contentSnapshot,
  targetLabel,
  onClose,
}) => {
  const { submitReport, pushToast } = useApp();
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await submitReport({
        targetType,
        targetId,
        targetUserId,
        roomId,
        reason,
        details,
        contentSnapshot,
      });
      pushToast('Report submitted confidentially for moderator review.', 'success');
      setDetails('');
      onClose();
    } catch (err) {
      pushToast((err as Error).message || 'Could not submit report.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#081C16] p-6 text-[#F4FFF9] shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF607A]/15 text-[#FF607A]">
              <Flag className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold">Report {targetType}</h3>
              {targetLabel && <p className="text-xs text-[#91A89D] truncate max-w-[230px]">{targetLabel}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="rounded-lg p-1.5 text-[#91A89D] hover:bg-white/5 hover:text-[#F4FFF9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#91A89D] mb-2">Reason</label>
            <div className="space-y-2">
              {REASONS.map((r) => (
                <label
                  key={r.value}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                    reason === r.value
                      ? 'border-[#FF607A]/60 bg-[#FF607A]/10 text-[#F4FFF9]'
                      : 'border-white/10 bg-[#061510] text-[#91A89D] hover:text-[#F4FFF9]'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="accent-[#FF607A]"
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#91A89D] mb-1.5">
              Additional Context (optional)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share details that help moderators review this report..."
              className="w-full rounded-xl border border-white/10 bg-[#061510] px-3.5 py-2.5 text-sm text-[#F4FFF9] focus:border-[#FF607A] focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-[#91A89D] hover:text-[#F4FFF9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#FF607A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#e54d67] disabled:opacity-50"
            >
              {busy ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
