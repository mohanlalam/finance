import React from 'react';
import { FixedDeposit, DocumentMetadata, FDPayload } from '../../types/portfolio';
import { formatINR, getFDEffectiveValue } from '../../utils/formatters';
import { useDocumentStorage } from '../../hooks/useDocumentStorage';
import { calculateDateDuration, formatDateDuration, toLocalDateString } from '../../utils/dateUtils';
import { CheckCircle, Landmark, FileText, Edit2, Trash2, Clock, StickyNote, Share2, Paperclip } from '../icons/AppIcons';
import { useLongPress } from '../../hooks/useLongPress';
import { useToastActions } from '../../contexts/ToastContext';
import { ContextMenu } from '../ui/ContextMenu';

interface ModeConfig {
  title: string;
  principalLabel: string;
  themeColor: string;
  iconBg: string;
  iconClass: React.ElementType;
}

interface DepositDetailsCardProps {
  fd?: FixedDeposit;
  deposit?: FixedDeposit;
  cfg?: ModeConfig;
  documents: DocumentMetadata[];
  onOpenEdit: (fd: FixedDeposit) => void;
  onConfirmDelete: (fd: FixedDeposit) => void;
  onUpdate?: (assetType: string, id: string, payload: Partial<FDPayload> | Record<string, unknown>) => Promise<void>;
}

export function DepositDetailsCard({
  fd: itemFd,
  deposit: itemDeposit,
  cfg = { title: 'Fixed Deposit', principalLabel: 'Principal', themeColor: 'text-amber-600', iconBg: 'bg-amber-500/10 text-amber-600', iconClass: Landmark },
  documents,
  onOpenEdit,
  onConfirmDelete,
}: DepositDetailsCardProps) {
  const fd = itemFd || itemDeposit!;
  const { openDocument: openSecureDocument } = useDocumentStorage();
  const { addToast } = useToastActions();
  const [openingDocId, setOpeningDocId] = React.useState<string | null>(null);

  const handleOpenDocument = async (doc: DocumentMetadata) => {
    if (openingDocId) return;
    setOpeningDocId(doc.id);
    try {
      await openSecureDocument(doc.file_path);
    } catch (err) {
      console.error('Failed to open document:', err);
      const msg = err instanceof Error ? err.message : 'Failed to open document';
      addToast(`Could not open document: ${msg}`, 'error');
    } finally {
      setOpeningDocId(null);
    }
  };

  const IconComponent = cfg.iconClass;
  const [contextMenu, setContextMenu] = React.useState<{ isOpen: boolean; x: number; y: number }>({
    isOpen: false,
    x: 0,
    y: 0,
  });

  const handleLongPress = (e: React.TouchEvent | React.MouseEvent) => {
    let clientX = 0;
    let clientY = 0;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    setContextMenu({ isOpen: true, x: clientX, y: clientY });
    // Vibrate if supported
    if (navigator.vibrate) {
      navigator.vibrate(50);
    }
  };

  const longPressProps = useLongPress({ onLongPress: handleLongPress, delay: 500 });

  // Helper to compute progress bar percentage
  const getProgressPercent = (item: FixedDeposit) => {
    if (item.status === 'matured') return 100;
    if (!item.maturity_date) return 0;
    const start = new Date(item.start_date).getTime();
    const end = new Date(item.maturity_date).getTime();
    const now = Date.now();
    if (now >= end) return 100;
    if (now <= start) return 0;
    return Math.min(Math.max(((now - start) / (end - start)) * 100, 0), 100);
  };

  const progress = getProgressPercent(fd);
  const fdDocs = documents.filter((d) => d.asset_type === 'fd' && d.asset_id === fd.id);
  const isMatured = Boolean(fd.maturity_date && (fd.status === 'matured' || new Date(fd.maturity_date).getTime() <= Date.now()));

  const totalDuration = fd.maturity_date
    ? formatDateDuration(fd.start_date, fd.maturity_date)
    : formatDateDuration(fd.start_date);

  const remainingDurationObj = fd.maturity_date && !isMatured
    ? calculateDateDuration(toLocalDateString(), fd.maturity_date)
    : null;

  const durationSubtext = isMatured
    ? 'Matured'
    : remainingDurationObj
      ? `${remainingDurationObj.formatted} left`
      : 'Ongoing';

  return (
    <>
      <div 
        className="p-3.5 sm:p-4 hover:bg-[var(--surface-secondary)]/50 transition-colors select-none mobile-asset-card" 
        role="listitem"
        {...longPressProps}
      >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
          <div className={`w-8 h-8 rounded-[var(--radius-small)] flex items-center justify-center shrink-0 ${isMatured ? 'bg-[var(--positive-soft)] text-[var(--positive)]' : 'bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]'}`}>
            {isMatured ? <CheckCircle size={16} aria-hidden="true" /> : <IconComponent size={16} aria-hidden="true" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-[var(--text-primary)] truncate">{fd.bank_name}</h4>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-[var(--radius-pill)] shrink-0 ${isMatured ? 'bg-[var(--positive-soft)] text-[var(--positive)]' : 'bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]'}`}>
                {isMatured ? 'Matured' : `${fd.interest_rate}% p.a.`}
              </span>
              {fdDocs.length > 0 ? (
                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-[var(--radius-small)] bg-[var(--positive-soft)] text-[var(--positive)] border border-[var(--positive)]/30 shrink-0">
                  <Paperclip size={10} aria-hidden="true" />
                  <span>{fdDocs.length} Doc{fdDocs.length > 1 ? 's' : ''}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenEdit(fd)}
                  className="text-[9px] font-medium px-1.5 py-0.5 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-tertiary)] hover:text-[var(--accent-blue)] hover:border-[var(--accent-blue)]/40 border border-transparent transition-colors shrink-0 cursor-pointer"
                  title="No document attached — click to attach"
                  aria-label={`No document attached for ${fd.bank_name}. Click to attach.`}
                >
                  No Doc
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--text-tertiary)] mt-0.5 truncate">
              {fd.start_date} &rarr; {fd.maturity_date || 'Ongoing'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-6 md:text-right">
          <div className="min-w-0">
            <p className="text-xs text-[var(--text-tertiary)] truncate">{cfg.principalLabel.replace(' (₹)', '')}</p>
            <p className="text-sm font-bold text-[var(--text-primary)] truncate tnum">{formatINR(Number(fd.principal_amount))}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[var(--text-tertiary)] truncate">{isMatured ? 'Maturity Value' : 'Accrued Value'}</p>
            <p className="text-sm font-bold text-[var(--text-primary)] truncate tnum">{formatINR(getFDEffectiveValue(fd))}</p>
          </div>
          <div className="col-span-2 sm:col-span-1 flex items-center justify-start md:justify-end gap-2">
            {fdDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => handleOpenDocument(doc)}
                disabled={openingDocId === doc.id}
                className="w-8 h-8 rounded-[var(--radius-small)] border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-secondary)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--accent-blue)] hover:border-[var(--accent-blue)] ios-press transition-colors cursor-pointer disabled:opacity-50"
                title={doc.name}
                aria-label={`Open document: ${doc.name}`}
              >
                {openingDocId === doc.id ? (
                  <span className="w-2.5 h-2.5 border-2 border-[var(--accent-blue)] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <FileText size={13} aria-hidden="true" />
                )}
              </button>
            ))}
            <button
              onClick={() => onOpenEdit(fd)}
              className="w-8 h-8 rounded-[var(--radius-small)] border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-secondary)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--accent-blue)] hover:border-[var(--accent-blue)] ios-press transition-colors"
              title={`Edit ${cfg.title}`}
              aria-label={`Edit ${cfg.title} at ${fd.bank_name}`}
            >
              <Edit2 size={13} aria-hidden="true" />
            </button>
            <button
              onClick={() => onConfirmDelete(fd)}
              className="w-8 h-8 rounded-[var(--radius-small)] border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--negative-soft)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--negative)] hover:border-[var(--negative)] ios-press transition-colors"
              title={`Delete ${cfg.title}`}
              aria-label={`Delete ${cfg.title} at ${fd.bank_name}`}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <div className="flex items-center justify-between text-[10px] text-[var(--text-tertiary)] mb-1">
            <span className="flex items-center gap-1">
              <Clock size={10} aria-hidden="true" />
              Maturity Timeline
            </span>
            <span>{fd.maturity_date ? `${progress.toFixed(0)}% elapsed` : 'Ongoing accumulation'}</span>
          </div>
          {fd.maturity_date && (
            <div className="h-1.5 bg-[var(--surface-secondary)] rounded-full overflow-hidden" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Maturity timeline progress">
              <div
                className={`h-full rounded-full transition-all duration-300 ${isMatured ? 'bg-[var(--positive)]' : 'bg-[var(--accent-blue)]'}`}
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
          {totalDuration && (
            <div className="flex items-center justify-between text-[11px] text-[var(--text-tertiary)] mt-1.5">
              <span className="flex items-center gap-1">
                <span>Duration:</span>
                <strong className="text-[var(--text-primary)] font-semibold">{totalDuration}</strong>
              </span>
              <span className={`text-[10px] font-semibold ${isMatured ? 'text-[var(--positive)]' : 'text-[var(--text-secondary)]'}`}>
                {durationSubtext}
              </span>
            </div>
          )}
        </div>

        {fd.notes && (
          <p className="text-xs text-[var(--text-tertiary)] flex items-start gap-1.5">
            <StickyNote size={11} className="shrink-0 mt-0.5" />
            <span className="italic">{fd.notes}</span>
          </p>
        )}
      </div>
      </div>
      <ContextMenu
        isOpen={contextMenu.isOpen}
        position={{ x: contextMenu.x, y: contextMenu.y }}
        onClose={() => setContextMenu({ ...contextMenu, isOpen: false })}
        items={[
          {
            label: 'Edit Details',
            icon: <Edit2 size={16} />,
            onClick: () => onOpenEdit(fd),
          },
          {
            label: 'Share Summary',
            icon: <Share2 size={16} />,
            onClick: () => {
              const summary = `${cfg.title} at ${fd.bank_name}\nPrincipal: ${formatINR(Number(fd.principal_amount))}\nMaturity: ${fd.maturity_date || 'Ongoing'}`;
              if (navigator.share) {
                navigator.share({ title: `${cfg.title} Summary`, text: summary }).catch(() => {});
              } else {
                navigator.clipboard.writeText(summary);
                addToast('Summary copied to clipboard!', 'success');
              }
            },
          },
          {
            label: 'Delete Account',
            icon: <Trash2 size={16} />,
            onClick: () => onConfirmDelete(fd),
            danger: true,
          },
        ]}
      />
    </>
  );
}

export default React.memo(
  DepositDetailsCard,
  (prev, next) => {
    const pf = prev.fd || prev.deposit;
    const nf = next.fd || next.deposit;
    if (!pf || !nf) return false;
    return (
      pf.id === nf.id &&
      pf.status === nf.status &&
      pf.principal_amount === nf.principal_amount &&
      pf.interest_rate === nf.interest_rate &&
      pf.maturity_amount === nf.maturity_amount &&
      pf.start_date === nf.start_date &&
      pf.maturity_date === nf.maturity_date &&
      pf.notes === nf.notes &&
      prev.documents?.length === next.documents?.length
    );
  }
);
