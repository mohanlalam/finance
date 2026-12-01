import React, { useState, useEffect, useRef } from 'react';
import { X, Landmark, Shield, Activity, FileText, Bell, AlertTriangle, CheckCircle2 } from './icons/AppIcons';
import { Alert, AlertType, AlertSeverity } from '../hooks/useAlerts';
import { lockScroll, unlockScroll } from '../utils/scrollLock';

interface MobileAlertsViewProps {
  alerts: Alert[];
  onClose: () => void;
  onDismissAlert: (id: string) => void;
  onDismissAll: () => void;
}

type FilterTab = 'all' | 'due_soon' | 'deposits' | 'insurance' | 'documents';

const TYPE_CONFIG: Record<AlertType, { icon: React.ReactNode; color: string; bg: string; border: string }> = {
  fd_maturity: {
    icon: <Landmark size={16} />,
    color: 'text-[var(--accent-blue)]',
    bg: 'bg-[var(--accent-blue-soft)]',
    border: 'border-[var(--accent-blue)]/30',
  },
  rd_maturity: {
    icon: <Landmark size={16} />,
    color: 'text-[var(--accent-blue)]',
    bg: 'bg-[var(--accent-blue-soft)]',
    border: 'border-[var(--accent-blue)]/30',
  },
  insurance_renewal: {
    icon: <Shield size={16} />,
    color: 'text-[var(--negative)]',
    bg: 'bg-[var(--negative-soft)]',
    border: 'border-[var(--negative)]/30',
  },
  portfolio_swing: {
    icon: <Activity size={16} />,
    color: 'text-[var(--text-secondary)]',
    bg: 'bg-[var(--surface-secondary)]',
    border: 'border-[var(--border-subtle)]',
  },
  document_expiry: {
    icon: <FileText size={16} />,
    color: 'text-[var(--text-secondary)]',
    bg: 'bg-[var(--surface-secondary)]',
    border: 'border-[var(--border-subtle)]',
  },
};

const SEVERITY_STYLES: Record<AlertSeverity, { bg: string; text: string }> = {
  critical: { bg: 'bg-[var(--negative)] text-white', text: 'text-[var(--negative)]' },
  warning: { bg: 'bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning)]/30', text: 'text-[var(--warning)]' },
  info: { bg: 'bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] border border-[var(--accent-blue)]/30', text: 'text-[var(--accent-blue)]' },
};

export default function MobileAlertsView({ alerts, onClose, onDismissAlert, onDismissAll }: MobileAlertsViewProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prevFocused = document.activeElement as HTMLElement | null;
    lockScroll();

    const rafId = requestAnimationFrame(() => {
      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      unlockScroll();
      window.removeEventListener('keydown', handleKeyDown);
      prevFocused?.focus?.();
    };
  }, [onClose]);

  const tabs: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'due_soon', label: 'Due Soon' },
    { key: 'deposits', label: 'Deposits' },
    { key: 'insurance', label: 'Insurance' },
    { key: 'documents', label: 'Documents' },
  ];

  const filteredAlerts = alerts.filter((alert) => {
    switch (activeTab) {
      case 'due_soon':
        return alert.type === 'fd_maturity' || alert.type === 'rd_maturity' || alert.type === 'insurance_renewal' || alert.type === 'document_expiry';
      case 'deposits':
        return alert.type === 'fd_maturity' || alert.type === 'rd_maturity';
      case 'insurance':
        return alert.type === 'insurance_renewal';
      case 'documents':
        return alert.type === 'document_expiry';
      case 'all':
      default:
        return true;
    }
  });

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Active Portfolio Alerts"
      className="fixed inset-0 bg-[var(--backdrop-overlay)] backdrop-blur-[2px] z-50 flex flex-col md:hidden"
    >
      <div className="flex-1 mt-12 bg-[var(--surface)] rounded-t-2xl flex flex-col shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] flex items-center justify-center">
              <Bell size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Active Alerts</h2>
              <p className="text-xs text-[var(--text-tertiary)] mt-0.5">{alerts.length} action items require attention</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] sm:w-8 sm:h-8 rounded-full flex items-center justify-center bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] ios-press transition-colors touch-manipulation cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
            aria-label="Close alerts"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div role="tablist" aria-label="Alert categories" className="px-3 py-2 pb-3 border-b border-[var(--border-subtle)] flex gap-1.5 overflow-x-auto scrollbar-none shrink-0">
          {tabs.map((tab) => {
            const count = alerts.filter((a) => {
              if (tab.key === 'due_soon') return a.type === 'fd_maturity' || a.type === 'rd_maturity' || a.type === 'insurance_renewal' || a.type === 'document_expiry';
              if (tab.key === 'deposits') return a.type === 'fd_maturity' || a.type === 'rd_maturity';
              if (tab.key === 'insurance') return a.type === 'insurance_renewal';
              if (tab.key === 'documents') return a.type === 'document_expiry';
              return true;
            }).length;

            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="alerts-panel"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[var(--radius-small)] text-xs font-bold transition-all shrink-0 touch-manipulation outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:ring-offset-1 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--accent-blue)] text-white shadow-sm'
                    : 'bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                }`}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Alerts Content */}
        <div id="alerts-panel" role="tabpanel" aria-label="Alerts list" className="flex-1 overflow-y-auto p-4 space-y-3">
          {filteredAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-12 h-12 rounded-xl bg-[var(--positive-soft)] text-[var(--positive)] border border-[var(--positive)]/20 flex items-center justify-center mb-3">
                <CheckCircle2 size={24} aria-hidden="true" />
              </div>
              <h3 className="text-sm font-bold text-[var(--text-primary)] mb-1">All Clear!</h3>
              <p className="text-xs text-[var(--text-tertiary)] max-w-xs">
                No active notifications in this category. You're completely up to date.
              </p>
            </div>
          ) : (
            filteredAlerts.map((alert) => {
              const cfg = TYPE_CONFIG[alert.type] || {
                icon: <AlertTriangle size={16} />,
                color: 'text-[var(--text-secondary)]',
                bg: 'bg-[var(--surface-secondary)]',
                border: 'border-[var(--border-subtle)]',
              };
              const severity = SEVERITY_STYLES[alert.severity];

              return (
                <div
                  key={alert.id}
                  className={`flex flex-col rounded-xl border p-3.5 shadow-sm relative transition-all ${cfg.bg} ${cfg.border} ${cfg.color}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex gap-3">
                      <div className="mt-0.5 w-7 h-7 rounded-md bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center shadow-sm shrink-0">
                        {cfg.icon}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight text-[var(--text-primary)] break-words">{alert.title}</p>
                        <p className="text-xs font-medium opacity-90 mt-1 break-words">{alert.message}</p>
                        {alert.portfolioLabel && (
                          <span className="inline-block mt-2 text-[10px] font-bold uppercase bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] px-2 py-0.5 rounded">
                            Member: {alert.portfolioLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full whitespace-nowrap ${severity.bg}`}>
                        {alert.severity}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDismissAlert(alert.id);
                        }}
                        aria-label={`Dismiss ${alert.title}`}
                        className="w-8 h-8 rounded-lg bg-[var(--surface)]/80 hover:bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer actions */}
        <div className="p-3.5 pb-safe border-t border-[var(--border-subtle)] bg-[var(--surface)] flex gap-3">
          {alerts.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismissAll();
              }}
              className="flex-1 min-h-[44px] py-2.5 text-xs font-bold text-center bg-[var(--surface-secondary)] hover:bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-medium)] ios-press transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
            >
              Clear All ({alerts.length})
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] py-2.5 text-xs font-bold text-center bg-[var(--accent-blue)] hover:brightness-110 active:scale-95 text-white rounded-[var(--radius-medium)] ios-press transition-all shadow-sm cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
