import React, { useState, useEffect, useMemo, useCallback, Suspense, useRef } from 'react';
import { WifiOff, AlertCircle, RefreshCw, TrendingUp } from '../components/icons/AppIcons';


import Header from '../components/Header';
import SummaryCards from '../components/SummaryCards';
import FamilyTabBar from '../components/FamilyTabBar';
import SectionErrorBoundary from '../components/SectionErrorBoundary';
import MobileStatusBar from '../components/MobileStatusBar';

import { useIsMobile } from '../hooks/useIsMobile';
import { useModalState } from '../hooks/useModalState';

// Viewport and route-specific lazy loaded layouts to minimize initial AppShell chunk size and LCP
const DesktopSidebar = React.lazy(() => import('./DesktopSidebar'));
const MobileHomeSummary = React.lazy(() => import('../components/MobileHomeSummary'));
const MobileBottomNav = React.lazy(() => import('../components/MobileBottomNav'));
const FloatingAddMenu = React.lazy(() => import('../components/FloatingAddMenu'));
const AssetTabContent = React.lazy(() => import('../components/AssetTabContent'));
const DashboardWidgets = React.lazy(() => import('../components/DashboardWidgets'));
const AppShellModals = React.lazy(() => import('./AppShellModals'));

import type { ImportRow } from '../components/ExportPanel'; // type-only: erased at build time
import { AddHoldingPayload } from '../components/AddHoldingModal';

const HomeDashboardWidgets = React.lazy(() => import('./HomeDashboardWidgets'));
// Lazy-loaded: only fetched when activeTab === 'all' renders it on screen
const InsightsPanel = React.lazy(() => import('../components/InsightsPanel'));
import { InsightsSkeleton } from '../components/ui/ChartSkeleton';

import { useParams, useNavigate } from 'react-router-dom';
import { formatINR, formatPercent } from '../utils/formatters';
import { usePortfolioEntities, usePortfolioStatus, usePortfolioActions } from '../contexts/PortfolioContext';
import { useToastActions } from '../contexts/ToastContext';
import { useTheme } from '../contexts/ThemeContext';
import { usePortfolioInsights } from '../hooks/usePortfolioInsights';
import { useDismissibleAlerts } from '../hooks/useAlerts';
import { useSwipeNavigation } from '../hooks/useSwipeNavigation';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { getBreakdownSlices } from '../utils/chartHelpers';
import { estimateTodayPnL } from '../domains/portfolio/calculations/portfolioTotals';
import { classBreakdown } from '../domains/portfolio/calculations/allocation';
import { AssetTab } from '../types/portfolio';

export default function AppShell() {
  // Fine-grained context consumption: entities (portfolios, tabs) and status
  // (prices, load state) are split so a price tick only re-renders consumers
  // of PortfolioStatusContext, not the entire AppShell tree.
  const {
    portfolios,
    activeTab,
    activePortfolio,
    portfolioOptionsForModal,
    netWorthHistory,
  } = usePortfolioEntities();

  const {
    priceStatus,
    lastUpdated,
    failedSymbols,
    isUsingCachedData,
    cacheUpdatedAt,
    isPriceStale,
  } = usePortfolioStatus();

  const {
    setActiveTab, load, refreshPrices,
    addPortfolio, renamePortfolio, deletePortfolio,
    addAsset, updateAsset, deleteAsset,
  } = usePortfolioActions();
  const { darkMode, toggleDarkMode } = useTheme();
  const { addToast } = useToastActions();

  const { family, asset } = useParams<{ family: string; asset: string }>();
  const navigate = useNavigate();

  // Declared early so it can be used in activeAsset derivation below without
  // reading window.innerWidth (which forces a layout reflow) on every render
  const isMobile = useIsMobile();

  const activeAsset = (asset as AssetTab) || 'home';
  const assetTabSectionRef = useRef<HTMLDivElement>(null);

  const setActiveAsset = useCallback((newAsset: AssetTab) => {
    navigate(`/${family || 'all'}/${newAsset}`);
    window.scrollTo(0, 0);
  }, [navigate, family]);
  const {
    quickAddTarget, setQuickAddTarget, clearQuickAddTarget,
    showAddModal, openAddModal, closeAddModal,
    showAddFamily, openAddFamily, closeAddFamily,
    renameTarget, openRenameModal, closeRenameModal,
    deleteTarget, openDeleteModal, closeDeleteModal,
    isDeleting, setIsDeleting,
    showMobileAlerts, openMobileAlerts, closeMobileAlerts,
    showChangePinModal, openChangePinModal, closeChangePinModal,
    showSmartImport, openSmartImport, closeSmartImport,
    isAnyModalOpen,
  } = useModalState();
  const [isMoreDrawerOpen, setIsMoreDrawerOpen] = useState(false);

  // Idle prefetch primary registry view chunks to eliminate loading skeletons on tab switch
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefetchViews = () => {
      import('../components/stocks/StocksView');
      import('../components/PortfolioTable');
      import('../components/fd/FixedDepositView');
      import('../components/sip/SIPView');
      import('../components/gold/GoldHoldingView');
      import('../components/realestate/RealEstateView');
      import('../components/insurance/InsuranceView');
      import('../components/documents/DocumentVaultView');
      import('../components/tax/TaxHarvestingView');
    };
    if ('requestIdleCallback' in window) {
      const handle = (window as unknown as { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(prefetchViews);
      return () => (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(handle);
    } else {
      const timer = setTimeout(prefetchViews, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  // Persist active asset tab
  useEffect(() => {
    try { localStorage.setItem('finance_last_asset_tab', activeAsset); } catch { /* ignore */ }
  }, [activeAsset]);

  // Full refresh: reload Supabase data + live stock prices
  const handleFullRefresh = useCallback(() => {
    load().catch(() => {});
    refreshPrices().catch(() => {});
  }, [load, refreshPrices]);

  // Keyboard shortcuts
  useKeyboardShortcuts(useCallback(() => refreshPrices(), [refreshPrices]));

  // Swipe tab navigation
  const swipeNav = useSwipeNavigation({
    activeAsset,
    setActiveAsset,
  });

  const ptr = usePullToRefresh({
    onRefresh: refreshPrices,
  });

  const handleCombinedTouchStart = useCallback((e: React.TouchEvent) => {
    swipeNav.handleTouchStart(e);
    ptr.handleTouchStart(e);
  }, [swipeNav, ptr]);

  const handleCombinedTouchMove = useCallback((e: React.TouchEvent) => {
    swipeNav.handleTouchMove(e);
    ptr.handleTouchMove(e);
  }, [swipeNav, ptr]);

  const handleCombinedTouchEnd = useCallback((e: React.TouchEvent) => {
    swipeNav.handleTouchEnd(e);
    ptr.handleTouchEnd();
  }, [swipeNav, ptr]);

  const handleCombinedTouchCancel = useCallback(() => {
    swipeNav.handleTouchCancel();
    ptr.handleTouchCancel();
  }, [swipeNav, ptr]);


  const portfolio = activePortfolio;


  // Imperatively toggle a body class on scroll instead of calling setState.
  // This prevents AppShell (and all its children) from re-rendering on every
  // scroll RAF callback — the previous isScrollingDown state was never
  // consumed in JSX and was causing pure re-render overhead.
  const lastScrollY = useRef(0);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;
          if (currentScrollY > 120 && currentScrollY > lastScrollY.current + 15) {
            document.body.classList.add('is-scrolling-down');
          } else if (currentScrollY < lastScrollY.current - 15 || currentScrollY <= 60) {
            document.body.classList.remove('is-scrolling-down');
          }
          lastScrollY.current = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.body.classList.remove('is-scrolling-down');
    };
  }, []);

  const handleSidebarTabChange = useCallback((tabId: string) => {
    setActiveAsset(tabId as AssetTab);
  }, [setActiveAsset]);

  const handleFloatingAddAsset = useCallback((type: AssetTab) => {
    setActiveAsset(type);
    if (type !== 'home' && type !== 'widgets' && type !== 'tax') {
      setQuickAddTarget(type);
    }
  }, [setQuickAddTarget, setActiveAsset]);

  // Gate: insights, breakdown, and chart data are only needed on the Home view.
  // Skipping these on Stocks/FD/RD/Gold/etc. tabs eliminates ~3-5 pure-JS
  // computation passes on every portfolio tick when the user isn't on Home.
  const isHome = activeAsset === 'home';

  const insights = usePortfolioInsights(isHome ? portfolios : []);

  const { visibleAlerts, handleDismissAlert, handleDismissAll } = useDismissibleAlerts(portfolios);

  // Proactive background notification check for upcoming maturities & renewals
  useEffect(() => {
    if (portfolios.length > 0) {
      import('../utils/notifications').then(({ checkAndNotifyMaturities }) => {
        checkAndNotifyMaturities(portfolios);
      });
    }
  }, [portfolios]);

  const isLoadingPrices = priceStatus === 'loading';
  const isLoading = isLoadingPrices; // alias for SummaryCards prop

  const liveTotals = useMemo(() => {
    const totalInvested = portfolios.reduce((s, p) => s + p.totalInvested, 0);
    const totalCurrentValue = portfolios.reduce((s, p) => s + p.totalCurrentValue, 0);
    const totalPnL = totalCurrentValue - totalInvested;
    const totalPnLPercent = totalInvested > 0 ? (totalPnL / totalInvested) * 100 : 0;
    
    return { totalInvested, totalCurrentValue, totalPnL, totalPnLPercent };
  }, [portfolios]);

  const summaryData = useMemo(() => {
    if (portfolio) {
      return {
        totalInvested: portfolio.totalInvested,
        totalCurrentValue: portfolio.totalCurrentValue,
        totalPnL: portfolio.totalPnL,
        totalPnLPercent: portfolio.totalInvested > 0 ? (portfolio.totalPnL / portfolio.totalInvested) * 100 : 0,
        label: portfolio.label
      };
    } else {
      return {
        totalInvested: liveTotals.totalInvested,
        totalCurrentValue: liveTotals.totalCurrentValue,
        totalPnL: liveTotals.totalPnL,
        totalPnLPercent: liveTotals.totalPnLPercent,
        label: 'Family'
      };
    }
  }, [portfolio, liveTotals]);

  // breakdown / chart data: only compute when on the Home view
  const breakdown = useMemo(
    () => isHome ? classBreakdown(portfolios, portfolio) : { stocks: 0, fd: 0, rd: 0, sip: 0, gold: 0, realEstate: 0, insuranceCover: 0, insurancePremium: 0 },
    [isHome, portfolios, portfolio]
  );
  const breakdownSlices = useMemo(() => isHome ? getBreakdownSlices(breakdown) : [], [isHome, breakdown]);
  const todayPnL = useMemo(() => isHome ? estimateTodayPnL(portfolio, portfolios) : 0, [isHome, portfolio, portfolios]);
  const todayPnLPercent = useMemo(() => {
    if (!isHome) return 0;
    const totalCurrentStocks = portfolio ? (portfolio.stocksValue || 0) : breakdown.stocks;
    const prevCurrentStocks = totalCurrentStocks - todayPnL;
    return prevCurrentStocks > 0 ? (todayPnL / prevCurrentStocks) * 100 : 0;
  }, [isHome, portfolio, breakdown.stocks, todayPnL]);

  const barChartPortfolios = useMemo(
    () => (activeTab === 'all' ? portfolios : (portfolio ? [portfolio] : [])),
    [activeTab, portfolios, portfolio]
  );

  const handleSliceClick = useCallback((label: string) => {
    const map: Record<string, AssetTab> = {
      'Stocks': 'stocks',
      'FD': 'fd',
      'RD': 'rd',
      'SIP': 'sip',
      'Gold': 'gold',
      'Realty': 'real_estate',
    };
    const target = map[label];
    if (target) {
      setActiveAsset(target);
    }
  }, [setActiveAsset]);




  const handleImportCSV = useCallback(async (rows: ImportRow[], portfolioName: string) => {
    // Parallelize in batches of 5 for performance
    const BATCH_SIZE = 5;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE);
      await Promise.all(batch.map(row =>
        addAsset('stock', portfolioName, {
          stockName: row.stock_name,
          ticker: row.ticker.toUpperCase(),
          yahooSymbol: row.yahoo_symbol,
          qty: row.qty,
          avgPrice: row.avg_price,
          amountInvested: row.qty * row.avg_price,
          weekLow52: 0,
          weekHigh52: 0,
        }, { reload: false })
      ));
    }
    await load();
  }, [addAsset, load]);

  const tableDeleteHandler = useCallback((holdingId: string) => deleteAsset('stock', holdingId), [deleteAsset]);
  const tableUpdateHandler = useCallback((holdingId: string, qty: number, avgPrice: number) => {
    const amountInvested = qty * avgPrice;
    return updateAsset('stock', holdingId, { qty, avgPrice, amountInvested });
  }, [updateAsset]);

  const handleAddFamilySubmit = useCallback(async (label: string, name: string) => {
    await addPortfolio(name, label);
  }, [addPortfolio]);

  const handleRenameSubmit = useCallback(async (id: string, label: string) => {
    await renamePortfolio(id, label);
  }, [renamePortfolio]);

  const handleTabChange = useCallback((tab: string) => {
    if (tab === 'all') {
      navigate('/all/home');
      window.scrollTo(0, 0);
    } else {
      navigate(`/${tab}/${activeAsset}`);
      window.scrollTo(0, 0);
    }
  }, [navigate, activeAsset]);

  const handleAddFamilyClick = openAddFamily;
  const handleRenameClick = openRenameModal;
  const handleDeletePortfolio = openDeleteModal;

  const handleConfirmDeletePortfolio = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deletePortfolio(deleteTarget.id);
      if (activeTab === deleteTarget.name) {
        setActiveTab('all');
      }
      addToast('Family member deleted successfully', 'success');
      closeDeleteModal();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete family member', 'error');
    } finally {
      setIsDeleting(false);
    }
  }, [deletePortfolio, deleteTarget, activeTab, setActiveTab, addToast, closeDeleteModal, setIsDeleting]);

  const handleAddHolding = useCallback(async (data: AddHoldingPayload) => {
    const { portfolioName, ...payload } = data;
    await addAsset('stock', portfolioName, payload);
  }, [addAsset]);

  const assetLabels: Record<AssetTab, string> = {
    home: '',
    stocks: 'Stocks & ETFs',
    fd: 'Fixed Deposits',
    rd: 'Recurring Deposits',
    sip: 'SIP Mutual Funds',
    gold: 'Gold Holdings',
    real_estate: 'Real Estate',
    insurance: 'Insurance Cover',
    documents: 'Document Vault',
    widgets: 'Widgets',
    tax: 'Tax Harvesting',
  };
  const activeAssetLabel = isMobile ? (assetLabels[activeAsset] || '') : '';

  const visiblePortfolio = portfolio;

  if (activeAsset === 'widgets') {
    return (
      <Suspense fallback={<div className="min-h-[100dvh] bg-[var(--app-background)]" />}>
        <DashboardWidgets portfolios={portfolios} activePortfolio={portfolio} />
      </Suspense>
    );
  }

  return (
    <div
      onTouchStart={handleCombinedTouchStart}
      onTouchMove={handleCombinedTouchMove}
      onTouchEnd={handleCombinedTouchEnd}
      onTouchCancel={handleCombinedTouchCancel}
      className="min-h-[100dvh] bg-[var(--app-background)] md:pb-0 text-[var(--text-primary)] transition-colors relative overflow-x-hidden"
    >
      {/* 🌌 Antigravity Cosmic Ambient Atmosphere */}
      <div className="antigravity-bg" aria-hidden="true" />
      {/* Pull to refresh indicator — positioned below sticky header so it never clips */}
      {(ptr.pullDistance > 0 || ptr.isRefreshing) && (
        <div className="fixed top-16 left-0 right-0 flex justify-center z-[var(--z-overlay)] pointer-events-none">
          <div 
            className="w-10 h-10 rounded-full flex items-center justify-center shadow-[var(--shadow-floating)] bg-[var(--surface)] border border-[var(--border-subtle)] backdrop-blur-md"
            style={{ 
              transform: ptr.isRefreshing ? 'translateY(12px)' : `translateY(${Math.min(ptr.pullDistance, 48)}px)`,
              transition: ptr.isRefreshing ? 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' : 'none'
            }}
          >
            <div
              style={{
                transform: ptr.isRefreshing ? 'none' : `rotate(${ptr.pullDistance * 2}deg)`,
                transition: ptr.isRefreshing ? 'none' : 'transform 0.1s linear'
              }}
            >
              <RefreshCw 
                size={18} 
                className={`text-[var(--accent-blue)] ${ptr.isRefreshing ? 'animate-spin' : ''}`}
              />
            </div>
          </div>
        </div>
      )}
      {/* Print-only report header */}
      <div className="print-report-header hidden items-center justify-between px-8 py-6 border-b-2 border-[var(--border-subtle)] mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Family Wealth Report</h1>
          <p className="text-sm text-[var(--text-tertiary)] mt-0.5">Generated on {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-[var(--text-primary)]">{formatINR(summaryData.totalCurrentValue)}</p>
          <p className={`text-sm font-semibold ${summaryData.totalPnL >= 0 ? 'text-[var(--positive)]' : 'text-[var(--negative)]'}`}>
            {summaryData.totalPnL >= 0 ? '+' : ''}{formatINR(summaryData.totalPnL)} ({formatPercent(summaryData.totalPnLPercent)})
          </p>
        </div>
      </div>

      <Header
        totalCurrentValue={summaryData.totalCurrentValue}
        totalPnLPercent={summaryData.totalPnLPercent}
        totalPnL={summaryData.totalPnL}
        status={priceStatus}
        lastUpdated={lastUpdated}
        onRefresh={handleFullRefresh}
        portfolios={portfolios}
        onImportCSV={handleImportCSV}
        portfolioOptions={portfolioOptionsForModal}
        alerts={visibleAlerts}
        onDismissAlert={handleDismissAlert}
        onDismissAll={handleDismissAll}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        activePortfolioLabel={summaryData.label}
        activeAssetLabel={activeAssetLabel}
        isPriceStale={isPriceStale}
        isUsingCachedData={isUsingCachedData}
        onChangePinClick={openChangePinModal}
        onOpenSmartImport={openSmartImport}
        onOpenMobileAlerts={openMobileAlerts}
      />

      <div className="max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 py-3.5 sm:py-6 space-y-3.5 sm:space-y-6 pb-[calc(env(safe-area-inset-bottom,0px)+7rem)] sm:pb-8">
        {isUsingCachedData && (
          <div className="flex flex-col gap-2 rounded-[var(--radius-medium)] border border-[var(--accent-blue)]/30 bg-[var(--accent-blue-soft)] px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm text-[var(--accent-blue)] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <WifiOff size={15} className="shrink-0 text-[var(--accent-blue)]" />
              <span className="leading-snug truncate sm:whitespace-normal">
                Showing saved data (offline cache).
                {cacheUpdatedAt ? ` Saved at ${cacheUpdatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.` : ''}
              </span>
            </div>
            <button
              onClick={load}
              className="self-start sm:self-auto rounded-[var(--radius-small)] border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-blue)] hover:bg-[var(--surface-secondary)] transition-colors ios-press shrink-0"
            >
              Retry sync
            </button>
          </div>
        )}

        {(activeAsset === 'stocks' || activeAsset === 'home') && priceStatus === 'error' && (
          <div className="flex items-center gap-2.5 bg-[var(--warning-soft)] border border-[var(--warning)]/30 text-[var(--warning)] rounded-[var(--radius-medium)] px-3.5 sm:px-4 py-2 text-xs sm:text-sm stale-price-banner">
            <AlertCircle size={15} className="shrink-0 text-[var(--warning)]" />
            <span className="leading-snug">Could not reach quote provider. Showing last known market data.</span>
          </div>
        )}

        {(activeAsset === 'stocks' || activeAsset === 'home') && isPriceStale && priceStatus !== 'error' && (
          <div className="flex items-center justify-between gap-2.5 stale-price-banner rounded-[var(--radius-medium)] px-3.5 sm:px-4 py-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle size={15} className="shrink-0 text-[var(--warning)]" />
              <span className="leading-snug font-medium">
                {isMobile ? 'Stock prices may be outdated. Pull down or tap Sync to refresh.' : 'Stock prices may be outdated. Press Ctrl+Shift+R or click ↻ to refresh.'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleFullRefresh}
              className="text-xs font-bold text-[var(--warning)] hover:underline shrink-0 ml-2 cursor-pointer"
              title="Refresh prices"
            >
              Sync
            </button>
          </div>
        )}

        {(activeAsset === 'stocks' || activeAsset === 'home') && priceStatus === 'success' && failedSymbols.length > 0 && (
          <div className="flex items-center gap-2.5 bg-[var(--surface-secondary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] rounded-[var(--radius-medium)] px-3.5 sm:px-4 py-2 text-xs sm:text-sm">
            <AlertCircle size={15} className="shrink-0 text-[var(--text-tertiary)]" />
            <span className="leading-snug">
              Some symbols did not resolve on quote provider and show avg price instead:{' '}
              <span className="font-semibold">{failedSymbols.join(', ')}</span>
            </span>
          </div>
        )}

        {isMobile ? (
          <main id="main-content" className="space-y-4 overflow-x-hidden">
            {/* Family Tabs Row on Mobile */}
            <FamilyTabBar
              portfolios={portfolios}
              activeTab={activeTab}
              onTabChange={handleTabChange}
              onAddFamilyClick={handleAddFamilyClick}
              onRenameClick={handleRenameClick}
              onDeleteClick={handleDeletePortfolio}
            />

            {activeAsset === 'home' ? (
              <div className="space-y-4">
                <Suspense fallback={
                  <div className="space-y-3" aria-hidden="true">
                    <div className="h-44 border border-[var(--border-subtle)] rounded-[var(--radius-large)] animate-shimmer" />
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="h-24 border border-[var(--border-subtle)] rounded-[var(--radius-large)] animate-shimmer" />
                      <div className="h-24 border border-[var(--border-subtle)] rounded-[var(--radius-large)] animate-shimmer" />
                      <div className="h-24 border border-[var(--border-subtle)] rounded-[var(--radius-large)] animate-shimmer" />
                      <div className="h-24 border border-[var(--border-subtle)] rounded-[var(--radius-large)] animate-shimmer" />
                    </div>
                  </div>
                }>
                  <MobileHomeSummary
                    summaryData={summaryData}
                    todayPnL={todayPnL}
                    todayPnLPercent={todayPnLPercent}
                    breakdown={breakdown}
                    alertCount={visibleAlerts.length}
                    alerts={visibleAlerts}
                    lastUpdated={lastUpdated}
                    priceStatus={priceStatus}
                    onRefresh={refreshPrices}
                    isLoadingPrices={isLoadingPrices}
                    onNavigateAsset={setActiveAsset}
                    onOpenAlerts={openMobileAlerts}
                    onNavigateMember={handleTabChange}
                    portfolios={portfolios}
                    activePortfolio={portfolio}
                    netWorthHistory={netWorthHistory}
                  />
                </Suspense>

                {activeTab === 'all' && (
                  <div className="mobile-section">
                    <SectionErrorBoundary sectionName="Portfolio Insights">
                      <Suspense fallback={<InsightsSkeleton />}>
                        <InsightsPanel
                          insights={insights}
                          portfolios={portfolios}
                          activePortfolio={portfolio}
                          onNavigateAsset={setActiveAsset}
                          onRefreshPrices={refreshPrices}
                          isLoadingPrices={isLoadingPrices}
                          isPriceStale={isPriceStale}
                          priceStatus={priceStatus}
                        />
                      </Suspense>
                    </SectionErrorBoundary>
                  </div>
                )}

                {/* Charts & AI Dashboard Widgets in Home after Assets */}
                <div className="space-y-4 pt-1">
                  <Suspense fallback={<div className="h-[300px] rounded-xl animate-pulse" />}>
                    <HomeDashboardWidgets
                      isMobile={true}
                      netWorthHistory={netWorthHistory}
                      summaryLabel={summaryData.label}
                      breakdown={breakdown}
                      breakdownSlices={breakdownSlices}
                      barChartPortfolios={barChartPortfolios}
                      portfolios={portfolios}
                      onSliceClick={handleSliceClick}
                      onSelectAsset={handleSidebarTabChange}
                    />
                  </Suspense>
                </div>
              </div>
            ) : (
              <div className="space-y-4 overflow-hidden">
                {/* Sticky Mini Refresh Status Bar */}
                <MobileStatusBar
                  priceStatus={priceStatus}
                  lastUpdated={lastUpdated}
                  isLoadingPrices={isLoadingPrices}
                  onRefresh={refreshPrices}
                />

                <SectionErrorBoundary sectionName="Asset Tab Content">
                  <Suspense fallback={<div className="space-y-4 py-2"><div className="h-44 rounded-2xl animate-shimmer border border-[var(--border-subtle)]" /></div>}>
                    <AssetTabContent
                      activeAsset={activeAsset}
                      visiblePortfolio={visiblePortfolio}
                      portfolios={portfolios}
                      priceStatus={priceStatus}
                      onAddHoldingClick={openAddModal}
                      onDeleteStock={tableDeleteHandler}
                      onUpdateStock={tableUpdateHandler}
                      onAddAsset={addAsset}
                      onUpdateAsset={updateAsset}
                      onDeleteAsset={deleteAsset}
                      quickAddTarget={quickAddTarget}
                      onQuickAddComplete={clearQuickAddTarget}
                      portfolioOptions={portfolioOptionsForModal}
                    />
                  </Suspense>
                </SectionErrorBoundary>
              </div>
            )}
          </main>
        ) : (
          <>
            {/* Desktop layout: sidebar + main content area */}
            <div className="flex gap-0">
              <Suspense fallback={<div className="hidden md:block w-60 shrink-0 pr-4 mr-4" aria-hidden="true" />}>
                <DesktopSidebar
                  activeTab={activeAsset}
                  onTabChange={handleSidebarTabChange}
                  portfolios={portfolios}
                  selectedPortfolioId={activeTab}
                  onSelectPortfolio={handleTabChange}
                  onOpenAddFamily={openAddFamily}
                  onOpenRename={openRenameModal}
                  onOpenDelete={openDeleteModal}
                  onOpenSmartImport={openSmartImport}
                />
              </Suspense>

              {/* Main content area */}
              <main id="main-content" className="flex-1 min-w-0 space-y-6">
                {activeAsset === 'home' ? (
                  <div className="space-y-6">
                    {/* Summary metrics */}
                    <SummaryCards
                      totalInvested={summaryData.totalInvested}
                      totalCurrentValue={summaryData.totalCurrentValue}
                      totalPnL={summaryData.totalPnL}
                      totalPnLPercent={summaryData.totalPnLPercent}
                      todayPnL={todayPnL}
                      label={summaryData.label}
                      isLoading={isLoading}
                      portfolios={portfolios}
                      activePortfolio={portfolio}
                      netWorthHistory={netWorthHistory}
                    />

                    {/* Wealth Mosaic — asset class totals */}
                    {activeTab === 'all' && (
                      <div className="apple-card rounded-[var(--radius-large)] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-card)] p-3 sm:p-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-3">
                          {[
                            { label: 'Stocks', value: breakdown.stocks, id: 'stocks', color: 'var(--accent-blue)' },
                            { label: 'FDs', value: breakdown.fd, id: 'fd', color: 'var(--asset-fd)' },
                            { label: 'RDs', value: breakdown.rd, id: 'rd', color: 'var(--asset-rd)' },
                            { label: 'SIPs', value: breakdown.sip, id: 'sip', color: 'var(--asset-sip)' },
                            { label: 'Gold', value: breakdown.gold, id: 'gold', color: 'var(--asset-gold)' },
                            { label: 'Real Estate', value: breakdown.realEstate, id: 'real_estate', color: 'var(--asset-realestate)' },
                          ].map((item) => (
                            <button
                              key={item.label}
                              onClick={() => setActiveAsset(item.id as AssetTab)}
                              style={{ borderLeftColor: item.color }}
                              className={`p-3 rounded-[var(--radius-medium)] border-l-[3px] bg-[var(--surface-secondary)]/40 hover:bg-[var(--surface-secondary)]/90 border border-t-[var(--border-subtle)]/50 border-r-[var(--border-subtle)]/50 border-b-[var(--border-subtle)]/50 flex flex-col justify-between text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)] ios-press touch-manipulation active:scale-[0.97] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)] group ${item.value > 0 ? 'opacity-100' : 'opacity-75 hover:opacity-100'}`}
                            >
                              <div className="flex items-center justify-between w-full">
                                <span className="text-[10px] font-bold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] uppercase tracking-wider transition-colors">{item.label}</span>
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                              </div>
                              <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] mt-1 tnum truncate">{formatINR(item.value)}</p>
                            </button>
                          ))}
                          <button
                            onClick={() => setActiveAsset('insurance')}
                            style={{ borderLeftColor: 'var(--asset-insurance)' }}
                            className={`p-3 rounded-[var(--radius-medium)] border-l-[3px] bg-[var(--surface-secondary)]/40 hover:bg-[var(--surface-secondary)]/90 border border-t-[var(--border-subtle)]/50 border-r-[var(--border-subtle)]/50 border-b-[var(--border-subtle)]/50 flex flex-col justify-between text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)] ios-press touch-manipulation active:scale-[0.97] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)] group min-h-[78px] ${breakdown.insuranceCover > 0 ? 'opacity-100' : 'opacity-75 hover:opacity-100'}`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span className="text-[10px] font-bold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] uppercase tracking-wider transition-colors">Insurance</span>
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--asset-insurance)]" />
                            </div>
                            <div>
                              <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] mt-1 tnum truncate">{formatINR(breakdown.insuranceCover)}</p>
                              <p className="text-[10px] text-[var(--text-tertiary)] mt-0.5 tnum">{formatINR(breakdown.insurancePremium)}/yr premium</p>
                            </div>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Insights Panel — only on family overview */}
                    {activeTab === 'all' && (
                      <SectionErrorBoundary sectionName="Portfolio Insights">
                        <Suspense fallback={<div className="h-40 rounded-2xl animate-shimmer border border-[var(--border-subtle)]" />}>
                          <InsightsPanel
                            insights={insights}
                            portfolios={portfolios}
                            activePortfolio={portfolio}
                            onNavigateAsset={setActiveAsset}
                            onRefreshPrices={refreshPrices}
                            isLoadingPrices={isLoadingPrices}
                            isPriceStale={isPriceStale}
                            priceStatus={priceStatus}
                          />
                        </Suspense>
                      </SectionErrorBoundary>
                    )}

                    {/* Dashboard charts — only on family overview */}
                    {activeTab === 'all' && (
                      <Suspense fallback={<div className="h-[420px] rounded-xl animate-shimmer border border-[var(--border-subtle)]" />}>
                        <HomeDashboardWidgets
                          isMobile={false}
                          netWorthHistory={netWorthHistory}
                          summaryLabel={summaryData.label}
                          breakdown={breakdown}
                          breakdownSlices={breakdownSlices}
                          barChartPortfolios={barChartPortfolios}
                          portfolios={portfolios}
                          onSliceClick={handleSliceClick}
                          onSelectAsset={handleSidebarTabChange}
                        />
                      </Suspense>
                    )}
                  </div>
                ) : (
                  /* Dedicated Asset Registry View — starts right at the top */
                  <div ref={assetTabSectionRef} id="asset-tab-content" className="scroll-mt-24">
                    <SectionErrorBoundary sectionName="Asset Tab Content">
                      <Suspense fallback={<div className="space-y-4 py-2"><div className="h-64 rounded-2xl animate-shimmer border border-[var(--border-subtle)]" /></div>}>
                        <AssetTabContent
                          activeAsset={activeAsset}
                          visiblePortfolio={visiblePortfolio}
                          portfolios={portfolios}
                          priceStatus={priceStatus}
                          onAddHoldingClick={openAddModal}
                          onDeleteStock={tableDeleteHandler}
                          onUpdateStock={tableUpdateHandler}
                          onAddAsset={addAsset}
                          onUpdateAsset={updateAsset}
                          onDeleteAsset={deleteAsset}
                          quickAddTarget={quickAddTarget}
                          onQuickAddComplete={clearQuickAddTarget}
                          portfolioOptions={portfolioOptionsForModal}
                        />
                      </Suspense>
                    </SectionErrorBoundary>
                  </div>
                )}
              </main>
            </div>
          </>
        )}
      </div>

      <footer className="mt-12 border-t border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-xl hidden md:block">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-[var(--radius-small)] bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white text-[10px] font-bold shadow-sm">
              <TrendingUp size={11} aria-hidden="true" />
            </span>
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Family Wealth Tracker
              {lastUpdated && (
                <span className="ml-2 text-[var(--text-secondary)] font-normal tnum">
                  — Last updated: {lastUpdated.toLocaleTimeString('en-IN')}
                </span>
              )}
            </p>
          </div>
          <button
            onClick={refreshPrices}
            disabled={isLoading}
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-tertiary)] hover:text-[var(--accent-blue)] transition-colors disabled:opacity-40 cursor-pointer ios-press"
          >
            <RefreshCw size={12} className={isLoadingPrices ? 'animate-spin' : ''} />
            Refresh prices
          </button>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <Suspense fallback={null}>
        <MobileBottomNav
          activeAsset={activeAsset}
          onChangeAsset={setActiveAsset}
          alertCount={visibleAlerts.length}
          onOpenSmartImport={openSmartImport}
          onDrawerStateChange={setIsMoreDrawerOpen}
        />
      </Suspense>

      {/* Floating Add Menu (FAB) */}
      <Suspense fallback={null}>
        <FloatingAddMenu
          isHidden={isAnyModalOpen || isMoreDrawerOpen || activeAsset === 'tax'}
          onAddStock={openAddModal}
          onAddAsset={handleFloatingAddAsset}
          onOpenSmartImport={openSmartImport}
        />
      </Suspense>

      <Suspense fallback={null}>
        <AppShellModals
          showSmartImport={showSmartImport}
          closeSmartImport={closeSmartImport}
          showAddModal={showAddModal}
          closeAddModal={closeAddModal}
          handleAddHolding={handleAddHolding}
          portfolioOptionsForModal={portfolioOptionsForModal}
          activeTab={activeTab}
          showAddFamily={showAddFamily}
          closeAddFamily={closeAddFamily}
          handleAddFamilySubmit={handleAddFamilySubmit}
          renameTarget={renameTarget}
          closeRenameModal={closeRenameModal}
          handleRenameSubmit={handleRenameSubmit}
          showChangePinModal={showChangePinModal}
          closeChangePinModal={closeChangePinModal}
          onPinChangeSuccess={() => {
            closeChangePinModal();
            addToast('PIN changed successfully', 'success');
          }}
          showMobileAlerts={showMobileAlerts}
          closeMobileAlerts={closeMobileAlerts}
          visibleAlerts={visibleAlerts}
          handleDismissAlert={handleDismissAlert}
          handleDismissAll={handleDismissAll}
          deleteTarget={deleteTarget}
          closeDeleteModal={closeDeleteModal}
          handleConfirmDeletePortfolio={handleConfirmDeletePortfolio}
          isDeleting={isDeleting}
        />
      </Suspense>
    </div>
  );
}
