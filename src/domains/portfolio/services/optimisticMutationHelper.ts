import { AssetPayload, Portfolio } from '../../../types/portfolio';
import { portfolioCalculationService } from './portfolioCalculationService';

type PortfolioArrayKey =
  | 'holdings'
  | 'fixedDeposits'
  | 'rdAccounts'
  | 'sipAccounts'
  | 'goldHoldings'
  | 'realEstate'
  | 'insurances'
  | 'documents';

const ASSET_KEY_MAP: Record<string, PortfolioArrayKey> = {
  stock: 'holdings',
  stocks: 'holdings',
  holding: 'holdings',
  holdings: 'holdings',
  fd: 'fixedDeposits',
  fixed_deposit: 'fixedDeposits',
  fixed_deposits: 'fixedDeposits',
  rd: 'rdAccounts',
  rd_account: 'rdAccounts',
  rd_accounts: 'rdAccounts',
  sip: 'sipAccounts',
  sip_account: 'sipAccounts',
  sip_accounts: 'sipAccounts',
  gold: 'goldHoldings',
  gold_holding: 'goldHoldings',
  gold_holdings: 'goldHoldings',
  real_estate: 'realEstate',
  insurance: 'insurances',
  insurances: 'insurances',
  document: 'documents',
  documents: 'documents',
};

function resolveArrayKey(assetType: string): PortfolioArrayKey | null {
  return ASSET_KEY_MAP[assetType.toLowerCase()] ?? null;
}

export function applyOptimisticPortfolioRename(
  portfolios: Portfolio[],
  id: string,
  newLabel: string
): Portfolio[] {
  return portfolios.map((p) => (p.id === id ? { ...p, label: newLabel } : p));
}

export function applyOptimisticPortfolioDelete(portfolios: Portfolio[], id: string): Portfolio[] {
  return portfolios.filter((p) => p.id !== id);
}

export function applyOptimisticAssetUpdate(
  portfolios: Portfolio[],
  assetType: string,
  id: string,
  payload: Partial<AssetPayload>
): Portfolio[] {
  const key = resolveArrayKey(assetType);
  if (!key) return portfolios;

  let changedAny = false;
  const next = portfolios.map((p) => {
    const list = (p[key] as unknown as Array<{ id: string } & Record<string, unknown>>) || [];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return p;

    changedAny = true;
    const prevItem = list[idx];
    const merged: Record<string, unknown> = { ...prevItem, ...payload };

    if (key === 'holdings') {
      const qty = Number(merged.qty) || 0;
      const ltp = Number(merged.ltp) || Number(merged.avgPrice) || 0;
      const amountInvested = Number(merged.amountInvested) || qty * (Number(merged.avgPrice) || 0);
      const currentValue = qty * ltp;
      const unrealizedPnL = currentValue - amountInvested;
      const pnlPercent = amountInvested > 0 ? (unrealizedPnL / amountInvested) * 100 : 0;
      merged.amountInvested = amountInvested;
      merged.currentValue = currentValue;
      merged.unrealizedPnL = unrealizedPnL;
      merged.pnlPercent = pnlPercent;
    }

    const updatedList = [...list];
    updatedList[idx] = merged as unknown as { id: string } & Record<string, unknown>;
    return portfolioCalculationService.recalculateSinglePortfolio({
      ...p,
      [key]: updatedList,
    });
  });

  return changedAny ? next : portfolios;
}

export function applyOptimisticAssetDelete(
  portfolios: Portfolio[],
  assetType: string,
  id: string
): Portfolio[] {
  const key = resolveArrayKey(assetType);
  if (!key) return portfolios;

  let changedAny = false;
  const next = portfolios.map((p) => {
    const list = (p[key] as Array<{ id: string }>) || [];
    if (!list.some((item) => item.id === id)) return p;

    changedAny = true;
    const filtered = list.filter((item) => item.id !== id);
    return portfolioCalculationService.recalculateSinglePortfolio({
      ...p,
      [key]: filtered,
    });
  });

  return changedAny ? next : portfolios;
}
