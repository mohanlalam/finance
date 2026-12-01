import React, { useState, useEffect, useRef, Suspense } from 'react';
import { TrendingUp, RefreshCw, Bell, X, Landmark, Shield, Activity, Sun, Moon, LockKeyhole, Eye, EyeOff, FileText, CheckCircle2, Settings, ChevronRight } from './icons/AppIcons';
import { APP_SHORT_NAME } from '../shared/constants';
import { FetchStatus } from '../types/portfolio';
import { Portfolio } from '../types/portfolio';
import type { ImportRow } from './ExportPanel';
import { Alert } from '../hooks/useAlerts';
import { IconButton } from './ui/IconButton';
import { useIsMobile } from '../hooks/useIsMobile';
import { usePrivacy } from '../contexts/PrivacyContext';

const ExportPanel = React.lazy(() => import('./ExportPanel'));

interface HeaderProps {
  totalCurrentValue?: number;
  totalPnL?: number;
  totalPnLPercent?: number;
  status: FetchStatus;
  lastUpdated: Date | null;
  onRefresh: () => void;
  portfolios: Portfolio[];
  onImportCSV: (rows: ImportRow[], portfolioName: string) => Promise<void>;
  portfolioOptions: { name: string; label: string }[];
  alerts: Alert[];
  onDismissAlert: (id: string) => void;
  onDismissAll: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  activePortfolioLabel?: string;
  activeAssetLabel?: string;
  isPriceStale?: boolean;
  isUsingCachedData?: boolean;
  onChangePinClick?: () => void;
  onOpenSmartImport?: () => void;
  onOpenMobileAlerts?: () => void;
}

const ALERTS_TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string; bg: string; border: string }> = {
  fd_maturity: {
    icon: <Landmark size={14} />,
    color: 'text-[var(--text-primary)]',
    bg: 'bg-[var(--surface-secondary)]',
    border: 'border-[var(--border-subtle)]',
  },
  rd_maturity: {
    icon: <Landmark size={14} />,
    color: 'text-[var(--accent-blue)]',
    bg: 'bg-[var(--accent-blue-soft)]',
    border: 'border-[var(--accent-blue)]/30',
  },
  insurance_renewal: {
    icon: <Shield size={14} />,
    color: 'text-[var(--negative)]',
    bg: 'bg-[var(--negative-soft)]',
    border: 'border-[var(--negative)]/30',
  },
  portfolio_swing: {
    icon: <Activity size={14} />,
    color: 'text-[var(--accent-blue)]',
    bg: 'bg-[var(--accent-blue-soft)]',
    border: 'border-[var(--border-subtle)]',
  },
  document_expiry: {
    icon: <FileText size={14} />,
    color: 'text-[var(--text-secondary)]',
    bg: 'bg-[var(--surface-secondary)]',
    border: 'border-[var(--border-subtle)]',
  },
};

function Header({
  status,
  lastUpdated,
  onRefresh,
  portfolios,
  onImportCSV,
  portfolioOptions,
  alerts,
  onDismissAlert,
  onDismissAll,
  darkMode,
  onToggleDarkMode,
  activePortfolioLabel = 'Family',
  activeAssetLabel,
  onChangePinClick,
  onOpenMobileAlerts,
}: HeaderProps) {
  const isLoading = status === 'loading';
  const [openAlerts, setOpenAlerts] = useState(false);
  const [openMobileMenu, setOpenMobileMenu] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const { toggleHideBalances, isBalancesHidden } = usePrivacy();
  const isMobile = useIsMobile();
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Close alerts on Escape key
  useEffect(() => {
    if (!openAlerts) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenAlerts(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openAlerts]);

  // Close mobile menu on Escape key
  useEffect(() => {
    if (!openMobileMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMobileMenu(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openMobileMenu]);

  const visibleAlerts = alerts;

  const handleAlertsClick = () => {
    if (isMobile && onOpenMobileAlerts) {
      onOpenMobileAlerts();
    } else {
      setOpenAlerts((prev) => !prev);
    }
  };

  const handleMobileAlerts = () => {
    setOpenMobileMenu(false);
    if (onOpenMobileAlerts) {
      onOpenMobileAlerts();
    }
  };

  const handleMobilePrivacy = () => {
    setOpenMobileMenu(false);
    toggleHideBalances();
  };

  const handleMobileTheme = () => {
    setOpenMobileMenu(false);
    onToggleDarkMode();
  };

  const handleMobilePin = () => {
    setOpenMobileMenu(false);
    if (onChangePinClick) {
      onChangePinClick();
    }
  };

  return (
    <header className="sticky top-0 z-[var(--z-header)] bg-[var(--surface-glass)] backdrop-blur-2xl border-b border-[var(--border-subtle)] transition-colors pt-[env(safe-area-inset-top,0px)] shadow-[0_4px_24px_rgba(0,0,0,0.12)]">
      <div className="max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2">

          {/* Logo & title */}
          <a
            href="#/all/home"
            className="flex items-center gap-2 sm:gap-3 min-w-0 cursor-pointer group no-underline"
            title="Family Overview"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-[var(--radius-medium)] bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-[0_0_16px_rgba(6,182,212,0.35)] ring-1 ring-white/20 shrink-0 group-hover:scale-105 transition-transform">
              <TrendingUp size={16} className="sm:w-[18px] sm:h-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-[var(--text-primary)] tracking-tight leading-none truncate group-hover:text-[var(--accent-blue)] transition-colors">
                  {activeAssetLabel ? (
                    <>
                      <span className="sm:hidden">{activeAssetLabel}</span>
                      <span className="hidden sm:inline">{APP_SHORT_NAME}</span>
                    </>
                  ) : (
                    APP_SHORT_NAME
                  )}
                </h1>
                {activePortfolioLabel && (
                  <span className="hidden sm:inline text-label-micro font-semibold px-2 py-0.5 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                    {activePortfolioLabel}
                  </span>
                )}
                {activeAssetLabel && (
                  <span className="sm:hidden text-[9.5px] font-bold px-1.5 py-0.5 rounded-[var(--radius-small)] bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] border border-[var(--accent-blue)]/30 shrink-0">
                    {activePortfolioLabel || 'Family'}
                  </span>
                )}
              </div>
              <p className="text-label-micro text-[var(--text-tertiary)] flex items-center gap-1.5 mt-0.5">
                <span className="flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-[var(--positive)]' : 'bg-[var(--negative)]'}`} />
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </p>
            </div>
          </a>

          {/* ── Action icons section ── */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">

            {/* 🔄 Sync / Refresh Prices — ALWAYS visible on both mobile & desktop */}
            <IconButton
              icon={<RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />}
              title={isLoading ? 'Fetching prices...' : lastUpdated ? `Last updated: ${lastUpdated.toLocaleTimeString()}` : 'Sync prices'}
              onClick={onRefresh}
              disabled={isLoading}
            />

            {/* ── Desktop-only action buttons ── */}
            <div className="hidden sm:flex items-center gap-1.5">
              {/* Export Panel */}
              <Suspense fallback={<div className="w-8 h-8 rounded-[var(--radius-medium)] bg-[var(--surface-secondary)] animate-pulse" />}>
                <ExportPanel
                  portfolios={portfolios}
                  onImportCSV={onImportCSV}
                  portfolioOptions={portfolioOptions}
                />
              </Suspense>

              {/* Change PIN */}
              {onChangePinClick && (
                <IconButton
                  icon={<LockKeyhole size={14} />}
                  title="Change PIN"
                  onClick={onChangePinClick}
                />
              )}

              {/* Privacy toggle */}
              <IconButton
                icon={isBalancesHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                title={isBalancesHidden ? 'Show Balances' : 'Hide Balances'}
                onClick={toggleHideBalances}
              />

              {/* Theme toggle */}
              <IconButton
                icon={darkMode ? <Sun size={14} /> : <Moon size={14} />}
                title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={onToggleDarkMode}
              />

              {/* Alerts Bell */}
              <div className="relative">
                <IconButton
                  icon={<Bell size={14} />}
                  title={`Notifications (${visibleAlerts.length})`}
                  onClick={handleAlertsClick}
                  className={openAlerts ? 'bg-[var(--surface-secondary)] text-[var(--accent-blue)]' : ''}
                />
                {visibleAlerts.length > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 bg-[var(--negative)] rounded-full ring-2 ring-[var(--surface)]" />
                )}

                {openAlerts && (
                  <>
                    <div
                      className="fixed inset-0 z-[var(--z-overlay)]"
                      onClick={() => setOpenAlerts(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="region"
                      aria-label="Notifications panel"
                      className="absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-2rem)] bg-[var(--surface)] border border-[var(--border-subtle)] rounded-[var(--radius-large)] shadow-[var(--shadow-floating)] z-[var(--z-modal)] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-secondary)]/50 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Bell size={15} className="text-[var(--accent-blue)]" />
                          <h3 className="text-xs font-bold text-[var(--text-primary)]">Notifications &amp; Alerts</h3>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                            {visibleAlerts.length}
                          </span>
                        </div>
                        {visibleAlerts.length > 0 && (
                          <button
                            type="button"
                            onClick={onDismissAll}
                            className="text-[11px] font-semibold text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            Dismiss all
                          </button>
                        )}
                      </div>

                      <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                        {visibleAlerts.length === 0 ? (
                          <div className="p-8 text-center">
                            <div className="w-10 h-10 rounded-full bg-[var(--surface-secondary)] flex items-center justify-center text-[var(--positive)] mx-auto mb-2.5">
                              <CheckCircle2 size={18} />
                            </div>
                            <p className="text-xs font-bold text-[var(--text-primary)]">All Clear!</p>
                            <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">No upcoming maturities, renewals or alert triggers.</p>
                          </div>
                        ) : (
                          visibleAlerts.map((alert) => {
                            const config = ALERTS_TYPE_CONFIG[alert.type] || ALERTS_TYPE_CONFIG.portfolio_swing;
                            return (
                              <div key={alert.id} className="p-3 hover:bg-[var(--surface-secondary)]/40 transition-colors flex items-start justify-between gap-2.5 group">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div className={`w-7 h-7 rounded-[var(--radius-small)] ${config.bg} ${config.color} border ${config.border} flex items-center justify-center shrink-0 mt-0.5`}>
                                    {config.icon}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">{alert.title}</p>
                                      {alert.portfolioLabel && (
                                        <span className="text-[9px] font-semibold px-1 rounded bg-[var(--surface-secondary)] text-[var(--text-tertiary)] shrink-0">
                                          {alert.portfolioLabel}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">{alert.message}</p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onDismissAlert(alert.id)}
                                  className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)] p-1 rounded hover:bg-[var(--surface-secondary)] transition-colors opacity-60 sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 cursor-pointer shrink-0"
                                  title="Dismiss alert"
                                  aria-label="Dismiss alert"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* ── Mobile top-right menu trigger (placed right next to Refresh) ── */}
            <div className="relative sm:hidden" ref={mobileMenuRef}>
              <button
                type="button"
                onClick={() => setOpenMobileMenu((prev) => !prev)}
                aria-label="Settings"
                aria-expanded={openMobileMenu}
                className={`relative w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[var(--radius-medium)] border border-[var(--border-subtle)] bg-[var(--surface-secondary)] text-[var(--text-primary)] active:scale-95 transition-all duration-150 cursor-pointer touch-manipulation ${
                  openMobileMenu ? 'ring-2 ring-[var(--accent-blue)] text-[var(--accent-blue)] bg-[var(--surface)]' : ''
                }`}
              >
                <Settings size={17} />
                {visibleAlerts.some((a) => a.severity === 'critical') && (
                  <span className="absolute top-1 right-1 w-2 h-2 bg-[var(--negative)] rounded-full ring-2 ring-[var(--surface)] animate-pulse" />
                )}
              </button>

              {/* Mobile Action Popup Menu */}
              {openMobileMenu && (
                <>
                  {/* Backdrop */}
                  <div
                    className="fixed inset-0 z-[var(--z-overlay)] bg-black/20 backdrop-blur-[2px] animate-in fade-in duration-150"
                    onClick={() => setOpenMobileMenu(false)}
                    aria-hidden="true"
                  />

                  {/* Popup Menu Card */}
                  <div
                    role="menu"
                    aria-label="Header options"
                    className="fixed right-3 top-16 w-64 max-w-[calc(100vw-1.5rem)] bg-[var(--surface)] border border-[var(--border-subtle)] rounded-[var(--radius-large)] shadow-[var(--shadow-floating)] z-[var(--z-modal)] p-1.5 flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-150 origin-top-right"
                  >
                    {/* 1. Notifications & Alerts */}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleMobileAlerts}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-medium)] text-left hover:bg-[var(--surface-secondary)] active:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 border border-[var(--border-subtle)]">
                          <Bell size={15} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] leading-tight">Notifications</p>
                          <p className="text-[10px] text-[var(--text-tertiary)] mt-0.5">
                            {visibleAlerts.length > 0 ? `${visibleAlerts.length} pending alert${visibleAlerts.length > 1 ? 's' : ''}` : 'No active alerts'}
                          </p>
                        </div>
                      </div>
                      {visibleAlerts.length > 0 ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--negative)] text-white shrink-0">
                          {visibleAlerts.length}
                        </span>
                      ) : (
                        <ChevronRight size={14} className="text-[var(--text-tertiary)] shrink-0" />
                      )}
                    </button>

                    {/* 2. Hide / Show Balances (Privacy) */}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleMobilePrivacy}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-medium)] text-left hover:bg-[var(--surface-secondary)] active:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 border border-[var(--border-subtle)]">
                          {isBalancesHidden ? <EyeOff size={15} /> : <Eye size={15} />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] leading-tight">
                            {isBalancesHidden ? 'Show Balances' : 'Hide Balances'}
                          </p>
                          <p className="text-[10px] text-[var(--text-tertiary)] mt-0.5">
                            {isBalancesHidden ? 'Values are masked' : 'Values are visible'}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                        {isBalancesHidden ? 'Hidden' : 'Visible'}
                      </span>
                    </button>

                    {/* 3. Theme Toggle */}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleMobileTheme}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-medium)] text-left hover:bg-[var(--surface-secondary)] active:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 border border-[var(--border-subtle)]">
                          {darkMode ? <Sun size={15} /> : <Moon size={15} />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] leading-tight">Theme</p>
                          <p className="text-[10px] text-[var(--text-tertiary)] mt-0.5">
                            {darkMode ? 'Dark theme active' : 'Light theme active'}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                        {darkMode ? 'Dark' : 'Light'}
                      </span>
                    </button>

                    {/* 4. Change PIN */}
                    {onChangePinClick && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleMobilePin}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-medium)] text-left hover:bg-[var(--surface-secondary)] active:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 border border-[var(--border-subtle)]">
                            <LockKeyhole size={15} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-primary)] leading-tight">Security</p>
                            <p className="text-[10px] text-[var(--text-tertiary)] mt-0.5">Change 4-digit PIN</p>
                          </div>
                        </div>
                        <ChevronRight size={14} className="text-[var(--text-tertiary)] shrink-0" />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

          </div>
        </div>
      </div>
    </header>
  );
}

export default React.memo(Header);
