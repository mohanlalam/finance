import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { GoldHolding, DocumentMetadata, PortfolioName, GoldPayload } from '../../types/portfolio';
import ConfirmModal from '../ConfirmModal';
import Modal from '../Modal';
import GoldHoldingCard from './GoldHoldingCard';
import GoldFormModal from './GoldFormModal';
import AssetRegistryContainer from '../ui/AssetRegistryContainer';
import RegistryToolbar, { SortOption } from '../ui/RegistryToolbar';
import { useIsMutating, usePortfolioEntities } from '../../contexts/PortfolioContext';
import { useToastActions } from '../../contexts/ToastContext';
import { useAssetModal } from '../../hooks/useAssetModal';
import { useAssetFilterSort } from '../../hooks/useAssetFilterSort';
import { RotateCw, Coins, Check, Plus, ChevronRight, Trash2, Pencil } from '../icons/AppIcons';
import { useIsMobile } from '../../hooks/useIsMobile';
import MobileAssetRegistry from '../ui/MobileAssetRegistry';
import AppBadge from '../ui/AppBadge';
import EmptyState from '../EmptyState';
import { 
  deriveGoldRates, 
  saveStoredGoldRate, 
  fetchLiveGoldRates, 
  clearCustomGoldRate,
  calculateGoldValuation
} from '../../utils/goldPricing';
import { formatINR, formatPercent, pnlColor } from '../../utils/formatters';
import { sortPortfolios } from '../../domains/portfolio/calculations/portfolioOrdering';
import { getFamilyMemberConfig } from '../../utils/familyMemberConfig';

interface PortfolioOption {
  name: string;
  label: string;
}

interface GoldHoldingViewProps {
  goldHoldings: GoldHolding[];
  documents: DocumentMetadata[];
  portfolioName: PortfolioName;
  portfolioOptions: PortfolioOption[];
  onAdd: (assetType: string, portfolioName: string, payload: GoldPayload | Record<string, unknown>) => Promise<{ id?: string; data?: { id?: string } } | void>;
  onUpdate: (assetType: string, id: string, payload: Partial<GoldPayload> | Record<string, unknown>) => Promise<void>;
  onDelete: (assetType: string, id: string) => Promise<void>;
  autoOpenAddModal?: boolean;
}

type GoldSortField = 'current_valuation' | 'weight_grams' | 'purchase_price' | 'item_name';

const GOLD_SORT_OPTIONS: SortOption<GoldSortField>[] = [
  { field: 'current_valuation', label: 'Value' },
  { field: 'weight_grams', label: 'Weight' },
  { field: 'purchase_price', label: 'Cost' },
  { field: 'item_name', label: 'Name' },
];

export function GoldHoldingView({
  goldHoldings,
  documents,
  portfolioName,
  portfolioOptions,
  onAdd,
  onUpdate,
  onDelete,
  autoOpenAddModal,
}: GoldHoldingViewProps) {
  const isMutating = useIsMutating();
  const { addToast } = useToastActions();
  const { portfolios } = usePortfolioEntities();

  const [rateTick, setRateTick] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const rates = useMemo(() => {
    void rateTick;
    return deriveGoldRates();
  }, [rateTick]);

  const syncRates = useCallback(async (force = false) => {
    setIsSyncing(true);
    try {
      const fetched = await fetchLiveGoldRates(force);
      setRateTick((t) => t + 1);
      if (force) {
        addToast(`Updated 24K Gold rate to ${formatINR(fetched.rate24kPerGram)}/g`, 'success');
      }
    } catch {
      if (force) {
        addToast('Failed to refresh live gold rates', 'error');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [addToast]);

  // Automatic gold rate sync on mount
  useEffect(() => {
    syncRates(false);
  }, [syncRates]);

  // Auto-sync gold rates every 1 hour in the background
  useEffect(() => {
    const timer = setInterval(() => {
      syncRates(false);
    }, 3_600_000); // 1 hour
    return () => clearInterval(timer);
  }, [syncRates]);

  // Auto-heal corrupted gold valuations in Supabase in background
  useEffect(() => {
    for (const h of goldHoldings) {
      const w = Number(h.weight_grams) || 0;
      const curVal = Number(h.current_valuation) || 0;
      if (w > 0 && curVal > 0 && (curVal / w) < 2000 && h.id) {
        const liveVal = calculateGoldValuation(w, h.purity, rates.rate24kPerGram);
        if (liveVal > 0) {
          onUpdate('gold', h.id, {
            current_valuation: liveVal,
            currentValuation: liveVal,
          }).catch(() => {});
        }
      }
    }
  }, [goldHoldings, rates.rate24kPerGram, onUpdate]);

  // Aggregate Family Gold totals across all family members
  const familyGoldSummary = useMemo(() => {
    let totalGrams = 0;
    let totalInvested = 0;
    let totalValue = 0;

    const ordered = sortPortfolios(portfolios || []);
    const memberBreakdown = ordered.map((p) => {
      let memberGrams = 0;
      let memberInvested = 0;
      let memberValue = 0;

      for (const h of p.goldHoldings || []) {
        const w = Number(h.weight_grams) || 0;
        const rawVal = Number(h.current_valuation) || 0;
        const isCorrupt = w > 0 && rawVal > 0 && (rawVal / w) < 2000;
        const liveVal = w > 0 ? calculateGoldValuation(w, h.purity, rates.rate24kPerGram) : 0;
        const val = (isCorrupt || rawVal <= 0) ? liveVal : rawVal;

        memberGrams += w;
        memberInvested += Number(h.purchase_price) || 0;
        memberValue += val;
      }

      totalGrams += memberGrams;
      totalInvested += memberInvested;
      totalValue += memberValue;

      return {
        name: p.name,
        label: p.label || p.name,
        grams: memberGrams,
        tola: memberGrams / 11.6638,
        value: memberValue,
        invested: memberInvested,
        count: (p.goldHoldings || []).length,
      };
    });

    const totalGain = totalValue - totalInvested;
    const gainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;
    const totalTola = totalGrams / 11.6638;

    return {
      totalGrams,
      totalTola,
      totalValue,
      totalInvested,
      totalGain,
      gainPct,
      memberBreakdown,
    };
  }, [portfolios, rates.rate24kPerGram]);

  const [selectedMember, setSelectedMember] = useState<string>(portfolioName || 'all');

  useEffect(() => {
    setSelectedMember(portfolioName || 'all');
  }, [portfolioName]);

  const {
    showModal,
    editingItem,
    confirmDeleteItem,
    openAdd,
    openEdit,
    closeModal,
    setConfirmDeleteItem,
  } = useAssetModal<GoldHolding>(autoOpenAddModal);

  const [deleting, setDeleting] = useState(false);

  // Search & Sorting Hook
  const {
    items: filteredHoldings,
    searchQuery,
    setSearchQuery,
    sortField,
    sortOrder,
    toggleSort,
    filteredCount,
    totalCount,
  } = useAssetFilterSort<GoldHolding, GoldSortField>(goldHoldings, {
    searchFields: ['item_name', 'purity'],
    initialSortField: 'current_valuation',
    initialSortOrder: 'desc',
    sortComparators: {
      current_valuation: (a, b) => {
        const getVal = (h: GoldHolding) => {
          const w = Number(h.weight_grams) || 0;
          const rawVal = Number(h.current_valuation) || 0;
          const isCorrupt = w > 0 && rawVal > 0 && (rawVal / w) < 2000;
          const liveVal = w > 0 ? calculateGoldValuation(w, h.purity, rates.rate24kPerGram) : 0;
          return (isCorrupt || rawVal <= 0) ? liveVal : rawVal;
        };
        return getVal(a) - getVal(b);
      },
      weight_grams: (a, b) => (Number(a.weight_grams) || 0) - (Number(b.weight_grams) || 0),
      purchase_price: (a, b) => (Number(a.purchase_price) || 0) - (Number(b.purchase_price) || 0),
      item_name: (a, b) => (a.item_name || '').localeCompare(b.item_name || ''),
    },
    debounceMs: 150,
  });

  const displayHoldingsByMember = useMemo(() => {
    const ordered = sortPortfolios(portfolios || []);
    return ordered.map((p) => {
      const pId = p.id;
      const memberHoldings = filteredHoldings.filter(
        (h) => h.portfolio_id === pId || (!h.portfolio_id && (portfolioName !== 'all' ? p.name === portfolioName : p.id === (ordered[0]?.id)))
      );
      const memberGrams = memberHoldings.reduce((sum, h) => sum + (Number(h.weight_grams) || 0), 0);
      const memberVal = memberHoldings.reduce((sum, h) => {
        const w = Number(h.weight_grams) || 0;
        const rawVal = Number(h.current_valuation) || 0;
        const isCorrupt = w > 0 && rawVal > 0 && (rawVal / w) < 2000;
        const liveVal = w > 0 ? calculateGoldValuation(w, h.purity, rates.rate24kPerGram) : 0;
        return sum + ((isCorrupt || rawVal <= 0) ? liveVal : rawVal);
      }, 0);
      return {
        portfolio: p,
        holdings: memberHoldings,
        grams: memberGrams,
        val: memberVal,
      };
    });
  }, [portfolios, filteredHoldings, portfolioName, rates.rate24kPerGram]);

  const activeHoldingsForMember = useMemo(() => {
    if (selectedMember === 'all') return filteredHoldings;
    const found = displayHoldingsByMember.find((item) => item.portfolio.name === selectedMember);
    return found ? found.holdings : filteredHoldings;
  }, [selectedMember, filteredHoldings, displayHoldingsByMember]);

  const handleDelete = useCallback(async (id: string) => {
    setDeleting(true);
    try {
      await onDelete('gold', id);
      addToast('Gold holding deleted successfully', 'success');
      setConfirmDeleteItem(null);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete gold holding', 'error');
    } finally {
      setDeleting(false);
    }
  }, [onDelete, addToast, setConfirmDeleteItem]);

  const [isEditingRate, setIsEditingRate] = useState(false);
  const [tempRateInput, setTempRateInput] = useState('');

  const handleSaveRate = () => {
    let val = parseFloat(tempRateInput);
    if (isNaN(val) || val < 5000) {
      addToast('Please enter a valid rate greater than ₹5,000/g', 'error');
      return;
    }
    if (val > 50000) {
      val = Math.round(val / 10);
    }
    saveStoredGoldRate(val);
    setRateTick((t) => t + 1);
    addToast(`24K Gold rate calibrated to ${formatINR(val)}/g (${formatINR(val * 10)}/10g)`, 'success');
    setIsEditingRate(false);
  };

  const handleResetToLive = async () => {
    clearCustomGoldRate();
    setRateTick((t) => t + 1);
    await syncRates(true);
    addToast('Reverted to Live MCX & IBJA Bullion rates', 'success');
    setIsEditingRate(false);
  };

  const isMobile = useIsMobile();

  if (isMobile) {
    const activeMember = selectedMember === 'all' ? null : familyGoldSummary.memberBreakdown.find((m) => m.name === selectedMember);
    const displayValue = selectedMember === 'all' ? familyGoldSummary.totalValue : (activeMember?.value || 0);
    const displayInvested = selectedMember === 'all' ? familyGoldSummary.totalInvested : (activeMember?.invested || 0);
    const displayGrams = selectedMember === 'all' ? familyGoldSummary.totalGrams : (activeMember?.grams || 0);
    const displayGain = displayValue - displayInvested;
    const displayGainPct = displayInvested > 0 ? (displayGain / displayInvested) * 100 : 0;
    const displayHoldings = activeHoldingsForMember;

    const filterOptions = [
      { id: 'all', label: 'All Family', count: familyGoldSummary.memberBreakdown.reduce((sum, m) => sum + m.count, 0) },
      ...familyGoldSummary.memberBreakdown.map((m) => ({
        id: m.name,
        label: m.label,
        count: m.count,
      })),
    ];

    return (
      <>
        <MobileAssetRegistry
          title={selectedMember === 'all' ? 'Gold Holdings' : `${activeMember?.label || ''} Gold`}
          question="What is our bullion worth today?"
          heroValue={formatINR(displayValue)}
          heroSubtitle={`${displayGrams.toFixed(1)}g total bullion (${(displayGrams / 11.6638).toFixed(2)} tola)`}
          icon={<Coins size={16} />}
          primaryBadge={
            <AppBadge
              variant="warning"
              onClick={() => {
                setTempRateInput(String(rates.rate24kPerGram));
                setIsEditingRate(true);
              }}
            >
              <span className="inline-flex items-center gap-1">
                24K: {formatINR(rates.rate24kPerGram)}/g
                <Pencil size={10} aria-hidden="true" />
              </span>
            </AppBadge>
          }
          secondaryMetrics={[
            { label: 'Invested', value: formatINR(displayInvested) },
            {
              label: 'Total Gain',
              value: `${displayGain >= 0 ? '+' : ''}${formatINR(displayGain)} (${formatPercent(displayGainPct)})`,
              isPositive: displayGain >= 0,
            },
          ]}
          filterOptions={filterOptions}
          selectedFilter={selectedMember}
          onSelectFilter={setSelectedMember}
          searchPlaceholder="Search holdings by name or purity..."
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          isEmpty={displayHoldings.length === 0}
          emptyState={
            <EmptyState
              type="gold"
              title="No gold holdings"
              description={selectedMember === 'all' ? 'Track 24K bars, 22K jewelry, and bullion.' : `No gold recorded for ${activeMember?.label}.`}
              actionButton={
                <button
                  onClick={openAdd}
                  className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold px-3 py-1.5 rounded-[var(--radius-small)] ios-press cursor-pointer"
                >
                  <Plus size={13} />
                  Add Gold
                </button>
              }
            />
          }
        >
          <div className="bg-[var(--surface)] rounded-[var(--radius-large)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] shadow-sm">
            {displayHoldings.map((holding) => {
              const w = Number(holding.weight_grams) || 0;
              const rawVal = Number(holding.current_valuation) || 0;
              const isCorrupt = w > 0 && rawVal > 0 && (rawVal / w) < 2000;
              const liveVal = w > 0 ? calculateGoldValuation(w, holding.purity, rates.rate24kPerGram) : 0;
              const val = (isCorrupt || rawVal <= 0) ? liveVal : rawVal;
              const invested = Number(holding.purchase_price) || 0;
              const gain = val - invested;
              const gainPct = invested > 0 ? (gain / invested) * 100 : 0;

              return (
                <div
                  key={holding.id}
                  className="p-3.5 flex items-center justify-between gap-2 min-h-[56px] hover:bg-[var(--surface-secondary)]/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => openEdit(holding)}
                    className="flex items-center justify-between gap-3 min-w-0 flex-1 text-left ios-press cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] rounded-[var(--radius-small)]"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[var(--warning-soft)] text-[var(--warning)]">
                        <Coins size={18} aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-[var(--text-primary)] line-clamp-2 leading-tight">
                          {holding.item_name}
                        </h4>
                        <p className="text-xs text-[var(--text-tertiary)] font-medium mt-0.5 truncate">
                          {holding.purity} • {w}g ({(w / 11.6638).toFixed(2)} tola)
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-[var(--text-primary)] tnum">
                        {formatINR(val)}
                      </div>
                      {invested > 0 && (
                        <div className={`text-xs font-semibold tnum mt-0.5 ${pnlColor(gain)}`}>
                          {gain >= 0 ? '+' : ''}{formatINR(gain)} ({formatPercent(gainPct)})
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItem(holding)}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--negative)] hover:bg-[var(--negative-soft)] transition-colors shrink-0 ios-press cursor-pointer touch-manipulation"
                      title="Delete Gold Holding"
                      aria-label={`Delete ${holding.item_name}`}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                    <ChevronRight size={14} className="text-[var(--text-tertiary)] opacity-40 shrink-0 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>
              );
            })}
          </div>
        </MobileAssetRegistry>

        <GoldFormModal
          isOpen={showModal}
          onClose={closeModal}
          editingHolding={editingItem}
          portfolioName={selectedMember !== 'all' ? selectedMember : (portfolioName !== 'all' ? portfolioName : (portfolios?.[0]?.name || 'personal'))}
          portfolioOptions={portfolioOptions}
          onAdd={onAdd}
          onUpdate={onUpdate}
          onDelete={setConfirmDeleteItem}
        />

        <ConfirmModal
          isOpen={!!confirmDeleteItem}
          onClose={() => setConfirmDeleteItem(null)}
          onConfirm={() => { if (confirmDeleteItem) void handleDelete(confirmDeleteItem.id); }}
          title="Delete Gold Holding"
          message={confirmDeleteItem ? `Are you sure you want to delete "${confirmDeleteItem.item_name}"? This cannot be undone.` : ''}
          confirmLabel="Delete"
          variant="danger"
          isLoading={deleting}
        />

        {isEditingRate && (
          <Modal
            isOpen={isEditingRate}
            onClose={() => setIsEditingRate(false)}
            title="Calibrate Gold Spot Rates"
          >
            <div className="p-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Custom 24K Rate (₹ per gram)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--text-tertiary)]">₹</span>
                  <input
                    type="number"
                    step="1"
                    min={5000}
                    max={35000}
                    value={tempRateInput}
                    onChange={(e) => setTempRateInput(e.target.value)}
                    placeholder="e.g. 15408"
                    className="apple-input w-full pl-8 pr-12 py-2 text-sm font-bold text-[var(--text-primary)]"
                    autoFocus
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-tertiary)]">/g</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={handleResetToLive}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Reset to Live Spot
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingRate(false)}
                    className="px-3 py-1.5 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveRate}
                    className="px-3.5 py-1.5 rounded-[var(--radius-small)] bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors shadow-sm cursor-pointer"
                  >
                    Save Rate
                  </button>
                </div>
              </div>
            </div>
          </Modal>
        )}
      </>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Unified Family Gold & Live Bullion Banner */}
      <div className="apple-card p-2.5 sm:p-3.5 bg-[var(--surface)] border border-[var(--border-subtle)] space-y-2 sm:space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 border-b border-[var(--border-subtle)] pb-2 sm:pb-2.5">
          {/* Left: Title & Subtitle */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[var(--radius-small)] bg-amber-500/20 text-amber-500 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Coins size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                  Total Family Gold Holdings
                </h3>
                <span className="text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 sm:py-0.5 rounded-[var(--radius-pill)] bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 uppercase tracking-wider shrink-0">
                  Combined
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-[var(--text-tertiary)] truncate">
                Aggregated bullion weight &amp; value across all family vaults
              </p>
            </div>
          </div>

          {/* Center: Live Bullion Rates + Sync + Right Badges */}
          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap">
            {/* 24K Pure Gold */}
            <button
              type="button"
              onClick={() => {
                setTempRateInput(String(rates.rate24kPerGram));
                setIsEditingRate(true);
              }}
              title="Click to calibrate 24K spot rate"
              className="flex-1 sm:flex-initial flex flex-col justify-center px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] border border-amber-500/30 hover:border-amber-500/60 transition-colors cursor-pointer text-left ios-press"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] sm:text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400">24K (99.9%)</span>
                <Pencil size={9} className="text-[var(--text-tertiary)] shrink-0" aria-hidden="true" />
              </div>
              <p className="text-[11px] sm:text-xs font-bold text-[var(--text-primary)] tnum mt-0.2 sm:mt-0.5">
                {formatINR(rates.rate24kPerGram)}<span className="text-[9px] sm:text-[10px] font-normal text-[var(--text-tertiary)]">/g</span>
              </p>
            </button>

            {/* 22K Hallmark Gold */}
            <div className="flex-1 sm:flex-initial flex flex-col justify-center px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] border border-[var(--border-subtle)] text-left">
              <span className="text-[9px] sm:text-[10px] uppercase font-bold text-[var(--text-secondary)]">22K (91.6%)</span>
              <p className="text-[11px] sm:text-xs font-bold text-[var(--text-primary)] tnum mt-0.2 sm:mt-0.5">
                {formatINR(rates.rate22kPerGram)}<span className="text-[9px] sm:text-[10px] font-normal text-[var(--text-tertiary)]">/g</span>
              </p>
            </div>

            {/* Sync Now Button */}
            <button
              type="button"
              onClick={() => syncRates(true)}
              disabled={isSyncing}
              className="flex items-center gap-1 px-2 py-1.5 sm:px-2.5 sm:py-1.5 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] border border-[var(--border-subtle)] hover:bg-[var(--surface)] text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors ios-press cursor-pointer shrink-0"
              title="Refresh Live Bullion Rates"
              aria-label="Refresh Live Rates"
            >
              <RotateCw size={11} className={isSyncing ? 'animate-spin text-amber-500' : ''} />
              <span className="hidden xs:inline">{isSyncing ? 'Syncing...' : 'Sync'}</span>
            </button>

            {/* Add Gold Button (CC3 Standardized Placement) */}
            <button
              type="button"
              onClick={openAdd}
              className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold px-3 py-1.5 rounded-[var(--radius-small)] transition-colors shadow-sm ios-press cursor-pointer shrink-0"
            >
              <Plus size={13} />
              Add Gold
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 sm:gap-2 text-xs">
          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-[var(--border-subtle)]">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider block truncate">Family Invested</span>
            <span className="text-xs sm:text-sm font-bold text-[var(--text-secondary)] tnum mt-0.5 block truncate">
              {formatINR(familyGoldSummary.totalInvested)}
            </span>
          </div>

          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-[var(--border-subtle)]">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider block truncate">Current Value</span>
            <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tnum mt-0.5 block truncate">
              {formatINR(familyGoldSummary.totalValue)}
            </span>
          </div>

          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-amber-500/25">
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider block truncate">Family Weight</span>
            <span className="text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-400 tnum mt-0.5 block truncate">
              {familyGoldSummary.totalGrams.toFixed(1)} <span className="text-[10px] font-normal text-[var(--text-tertiary)]">g</span>
            </span>
          </div>

          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-amber-500/25">
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider block truncate">Weight in Tola</span>
            <span className="text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-400 tnum mt-0.5 block truncate">
              {familyGoldSummary.totalTola.toFixed(2)} <span className="text-[10px] font-normal text-[var(--text-tertiary)]">tola</span>
            </span>
          </div>

          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-[var(--border-subtle)] col-span-2 sm:col-span-1">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider block truncate">Overall Return</span>
            <span className={`text-xs sm:text-sm font-bold tnum mt-0.5 block truncate ${pnlColor(familyGoldSummary.totalGain)}`}>
              {familyGoldSummary.totalGain >= 0 ? '+' : ''}{formatINR(familyGoldSummary.totalGain)} ({formatPercent(familyGoldSummary.gainPct)})
            </span>
          </div>
        </div>

        {/* Member-by-Member Distribution Cards: 3 compact columns on mobile */}
        {familyGoldSummary.memberBreakdown.length > 0 && (
          <div className="pt-1.5 sm:pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between mb-1 sm:mb-1.5">
              <span className="text-[10px] uppercase font-bold text-[var(--text-tertiary)] tracking-wider">
                Family Members Breakdown
              </span>
              <div className="flex items-center gap-1.5">
                {selectedMember !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedMember('all')}
                    className="text-[10px] font-bold text-[var(--accent-blue)] hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                )}
                <span className="text-[10px] text-[var(--text-tertiary)]">
                  {familyGoldSummary.memberBreakdown.reduce((acc, m) => acc + m.count, 0)} Holdings
                </span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
              {familyGoldSummary.memberBreakdown.map((m) => {
                const config = getFamilyMemberConfig(m.name);
                const isSelected = selectedMember === m.name;
                return (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setSelectedMember((prev) => (prev === m.name ? 'all' : m.name))}
                    className={`flex flex-col sm:flex-row sm:items-center sm:justify-between p-1.5 sm:p-2 min-h-[44px] justify-center rounded-[var(--radius-small)] border transition-all cursor-pointer text-left ios-press min-w-0 ${
                      isSelected
                        ? 'bg-[var(--surface-secondary)] border-amber-500 ring-1 ring-amber-500/30 shadow-sm'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-amber-500/40'
                    }`}
                    title={`Click to filter ${m.label}'s gold holdings`}
                  >
                    <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                      <div className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full flex items-center justify-center shrink-0 ${config.bg} ${config.text}`}>
                        {config.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {m.label}
                          </p>
                          {isSelected && (
                            <span className="hidden xs:inline text-[8px] font-bold px-1 rounded bg-amber-500/20 text-amber-700 dark:text-amber-400">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[var(--text-tertiary)] hidden sm:block">
                          {m.count} holding{m.count === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left sm:text-right shrink-0 mt-1 sm:mt-0">
                      {m.count === 0 ? (
                        <>
                          <p className="text-xs font-medium text-[var(--text-tertiary)] opacity-60 tnum truncate">
                            0.0g <span className="text-[9px] font-normal text-[var(--text-tertiary)] opacity-60">(0.0T)</span>
                          </p>
                          <p className="text-[10px] font-medium text-[var(--text-tertiary)] opacity-60 tnum truncate">
                            ₹0
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-xs font-bold text-amber-700 dark:text-amber-400 tnum truncate">
                            {m.grams.toFixed(1)}g <span className="text-[9px] font-normal text-[var(--text-tertiary)]">({m.tola.toFixed(1)}T)</span>
                          </p>
                          <p className="text-[10px] font-semibold text-[var(--text-secondary)] tnum truncate">
                            {formatINR(m.value)}
                          </p>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Spot Rate Calibration Modal */}
      {isEditingRate && (
        <Modal
          isOpen={isEditingRate}
          onClose={() => setIsEditingRate(false)}
          ariaLabel="Calibrate 24K Gold Spot Rate"
          maxWidth="max-w-sm"
        >
          <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--surface-secondary)]">
            <div>
              <h3 className="text-card-title font-semibold text-[var(--text-primary)]">Calibrate 24K Gold Rate</h3>
              <p className="text-supporting mt-0.5">Custom jeweler or local bullion rate</p>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Enter the rate per gram for 24K pure gold in ₹ INR (e.g. 15840). 22K (91.6%) standard hallmark rate will automatically derive.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                24K Rate per gram (₹) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="1"
                value={tempRateInput}
                onChange={(e) => setTempRateInput(e.target.value)}
                className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface-secondary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-blue)] focus:border-[var(--accent-blue)]"
                placeholder="e.g. 15840"
                autoFocus
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
              {rates.isCustom ? (
                <button
                  type="button"
                  onClick={handleResetToLive}
                  className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-small)] text-[var(--accent-blue)] hover:bg-[var(--accent-blue-soft)] transition-colors"
                >
                  Reset to MCX Live
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEditingRate(false)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-small)] text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
                >
                  Cancel
                </button>
              )}
              <div className="flex gap-2">
                {rates.isCustom && (
                  <button
                    type="button"
                    onClick={() => setIsEditingRate(false)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-small)] text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveRate}
                  className="px-4 py-1.5 text-xs font-bold rounded-[var(--radius-small)] bg-[var(--warning)] hover:opacity-90 text-white shadow-sm transition-opacity flex items-center gap-1.5 ios-press cursor-pointer"
                >
                  <Check size={14} />
                  <span>Save Rate</span>
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      <AssetRegistryContainer
        title="Gold &amp; Precious Metals"
        createBtnLabel="Add Gold"
        themeColor="bg-[var(--warning)] hover:opacity-90"
        emptyType="gold"
        emptyTitle="No Gold Holdings Added"
        emptyDescription="Track physical gold coins, bars, jewelry, or Sovereign Gold Bonds in your portfolio."
        isLoading={isMutating}
        itemCount={goldHoldings.length}
        onOpenAdd={openAdd}
        toolbar={
          goldHoldings.length > 0 ? (
            <RegistryToolbar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search gold holdings by name, purity, location..."
              sortOptions={GOLD_SORT_OPTIONS}
              currentSortField={sortField}
              currentSortOrder={sortOrder}
              onToggleSort={toggleSort}
              filteredCount={filteredCount}
              totalCount={totalCount}
            />
          ) : undefined
        }
      >
        {selectedMember !== 'all' ? (
          <div>
            <div className="px-3.5 sm:px-4 py-2 bg-[var(--surface-secondary)]/60 flex items-center justify-between border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {portfolioOptions.find((p) => p.name === selectedMember)?.label || selectedMember}&apos;s Holdings
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                  {activeHoldingsForMember.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember('all')}
                className="text-xs text-[var(--accent-blue)] hover:underline font-semibold cursor-pointer"
              >
                Show All Family
              </button>
            </div>
            {activeHoldingsForMember.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-tertiary)] italic">
                No gold holdings recorded for this member.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {activeHoldingsForMember.map((holding) => (
                  <GoldHoldingCard
                    key={holding.id}
                    holding={holding}
                    documents={documents}
                    onOpenEdit={openEdit}
                    onConfirmDelete={setConfirmDeleteItem}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {displayHoldingsByMember.map((item) => {
              const config = getFamilyMemberConfig(item.portfolio.name);
              return (
                <div key={item.portfolio.name} className="border-b border-[var(--border-subtle)] last:border-b-0">
                  <div className="px-3.5 sm:px-4 py-2 bg-[var(--surface-secondary)]/60 flex items-center justify-between border-b border-[var(--border-subtle)]">
                    <div className="flex items-center gap-2">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${config.bg} ${config.text}`}>
                        {config.icon}
                      </div>
                      <span className="text-xs font-bold text-[var(--text-primary)]">{item.portfolio.label}&apos;s Gold Holdings</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                        {item.holdings.length}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-amber-500 tnum">
                      {item.grams.toFixed(2)} g <span className="text-[10px] font-normal text-[var(--text-tertiary)]">({(item.grams / 11.6638).toFixed(2)} tola)</span> {item.val > 0 ? `• ${formatINR(item.val)}` : ''}
                    </span>
                  </div>

                  {item.holdings.length === 0 ? (
                    <div className="p-4 sm:p-5 text-center bg-[var(--surface)]/40 rounded-b-[var(--radius-small)] border-t border-[var(--border-subtle)] flex flex-col items-center justify-center gap-1.5">
                      <div className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                        <Coins size={14} />
                      </div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">No gold holdings recorded for {item.portfolio.label}</p>
                      <button
                        type="button"
                        onClick={openAdd}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        <Plus size={12} /> Add gold for {item.portfolio.label}
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {item.holdings.map((holding) => (
                        <GoldHoldingCard
                          key={holding.id}
                          holding={holding}
                          documents={documents}
                          onOpenEdit={openEdit}
                          onConfirmDelete={setConfirmDeleteItem}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </AssetRegistryContainer>

      {/* Add / Edit Form Modal */}
      {showModal && (
        <GoldFormModal
          isOpen={showModal}
          onClose={closeModal}
          editingHolding={editingItem}
          portfolioName={selectedMember !== 'all' ? selectedMember : (portfolioName !== 'all' ? portfolioName : (portfolios?.[0]?.name || 'personal'))}
          portfolioOptions={portfolioOptions}
          documents={documents}
          onAdd={onAdd}
          onUpdate={onUpdate}
          onDeleteDoc={onDelete}
          onDelete={setConfirmDeleteItem}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteItem && (
        <ConfirmModal
          isOpen={!!confirmDeleteItem}
          title="Delete Gold Holding"
          message={`Are you sure you want to delete "${confirmDeleteItem.item_name}" (${confirmDeleteItem.weight_grams}g ${confirmDeleteItem.purity})? This action cannot be undone.`}
          confirmLabel="Delete Holding"
          variant="danger"
          isLoading={deleting}
          onConfirm={() => handleDelete(confirmDeleteItem.id)}
          onClose={() => setConfirmDeleteItem(null)}
        />
      )}

      {/* 24K Rate Calibration Modal */}
      {isEditingRate && (
        <Modal
          isOpen={isEditingRate}
          onClose={() => setIsEditingRate(false)}
          title="Calibrate 24K Gold Spot Rate"
        >
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)]">
              Adjust the 24K pure bullion benchmark rate (₹/gram) to match your jeweler or local spot price. All 22K, 18K, and 14K valuations will automatically update.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                24K Spot Rate (₹ / gram)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[var(--text-tertiary)] font-bold">₹</span>
                <input
                  type="number"
                  step="1"
                  min={5000}
                  max={35000}
                  value={tempRateInput}
                  onChange={(e) => setTempRateInput(e.target.value)}
                  placeholder="e.g. 15408"
                  className="apple-input w-full pl-8 pr-12 py-2 text-sm font-bold text-[var(--text-primary)]"
                  autoFocus
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-tertiary)]">/g</span>
              </div>
              <p className="text-[11px] text-[var(--text-tertiary)] mt-1">
                Equivalent 10g rate: {tempRateInput && !isNaN(Number(tempRateInput)) ? formatINR(Number(tempRateInput) > 50000 ? Number(tempRateInput) : Number(tempRateInput) * 10) : '—'}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={handleResetToLive}
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Reset to Live Spot
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingRate(false)}
                  className="px-3 py-1.5 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveRate}
                  className="px-3.5 py-1.5 rounded-[var(--radius-small)] bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors shadow-sm cursor-pointer"
                >
                  Save Rate
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default React.memo(GoldHoldingView);
