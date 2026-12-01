import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RDAccount, RDPayload } from '../../types/portfolio';
import { getRDEffectiveValue } from '../../domains/assets/rd/calculations/rdCompounding';
import { parseLocalDateObj } from '../../utils/dateUtils';
import Modal from '../Modal';
import { Trash2 } from '../icons/AppIcons';

interface PortfolioOption {
  name: string;
  label: string;
}

interface RDFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingAccount: RDAccount | null;
  portfolioName: string;
  portfolioOptions: PortfolioOption[];
  onAdd: (portfolioName: string, payload: RDPayload) => Promise<void>;
  onUpdate: (id: string, payload: Partial<RDPayload>) => Promise<void>;
  onDelete?: (account: RDAccount) => void;
}

export function RDFormModal({
  isOpen,
  onClose,
  editingAccount,
  portfolioName,
  portfolioOptions,
  onAdd,
  onUpdate,
  onDelete,
}: RDFormModalProps) {
  const defaultPortfolio = portfolioName === 'all' ? (portfolioOptions[0]?.name || 'rammohan') : portfolioName;
  const [formPortfolio, setFormPortfolio] = useState(() => defaultPortfolio);
  const [bankName, setBankName] = useState('');
  const [monthlyDeposit, setMonthlyDeposit] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [maturityDate, setMaturityDate] = useState('');
  const [maturityAmount, setMaturityAmount] = useState('');
  const [status, setStatus] = useState<'active' | 'matured'>('active');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const hasInitializedRef = useRef(false);

  // Auto-fill values when opening modal
  useEffect(() => {
    if (!isOpen) {
      hasInitializedRef.current = false;
      return;
    }
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    const initialPortfolio = portfolioName === 'all' ? (portfolioOptions[0]?.name || 'rammohan') : portfolioName;
    if (editingAccount) {
      setFormPortfolio(initialPortfolio);
      setBankName(editingAccount.bank_name);
      setMonthlyDeposit(editingAccount.monthly_deposit.toString());
      setInterestRate(editingAccount.interest_rate.toString());
      setStartDate(editingAccount.start_date);
      setMaturityDate(editingAccount.maturity_date);
      setMaturityAmount(editingAccount.maturity_amount.toString());
      setStatus(editingAccount.status);
      setNotes(editingAccount.notes ?? '');
    } else {
      setFormPortfolio(initialPortfolio);
      setBankName('');
      setMonthlyDeposit('');
      setInterestRate('');
      setStartDate('');
      setMaturityDate('');
      setMaturityAmount('');
      setStatus('active');
      setNotes('');
    }
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingAccount, isOpen, portfolioName]);

  const calculateMaturity = useCallback(() => {
    const p = parseFloat(monthlyDeposit);
    const r = parseFloat(interestRate);
    const s = parseLocalDateObj(startDate);
    const m = maturityDate ? parseLocalDateObj(maturityDate) : new Date();

    if (!isNaN(p) && !isNaN(r) && s && m && !isNaN(s.getTime()) && !isNaN(m.getTime())) {
      const tempAccount: RDAccount = {
        id: editingAccount?.id || '',
        portfolio_id: editingAccount?.portfolio_id || '',
        bank_name: '',
        monthly_deposit: p,
        interest_rate: r,
        start_date: startDate,
        maturity_date: maturityDate,
        maturity_amount: 0,
        status: 'active',
        contributions: editingAccount?.contributions || [],
      };
      const val = getRDEffectiveValue(tempAccount, m);
      setMaturityAmount(val.toFixed(2));
    }
  }, [monthlyDeposit, interestRate, startDate, maturityDate, editingAccount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!bankName || !monthlyDeposit || !interestRate || !startDate || !maturityDate) {
      setError('All fields are required.');
      return;
    }

    const p = parseFloat(monthlyDeposit);
    const r = parseFloat(interestRate);
    const matAmt = parseFloat(maturityAmount);

    if (isNaN(p) || p <= 0 || p > 50_000_000) {
      setError('Monthly deposit must be a positive number up to ₹5 Crore.');
      return;
    }

    if (isNaN(r) || r < 0 || r > 50) {
      setError('Interest rate must be between 0% and 50% p.a.');
      return;
    }

    if (maturityDate < startDate) {
      setError('Maturity date cannot be earlier than start date.');
      return;
    }

    setLoading(true);
    setError('');

    const payload: RDPayload = {
      bank_name: bankName,
      monthly_deposit: p,
      interest_rate: r,
      start_date: startDate,
      maturity_date: maturityDate,
      maturity_amount: isNaN(matAmt) ? 0 : matAmt,
      status,
      notes: notes || undefined,
      contributions: editingAccount?.contributions,
    };

    try {
      if (editingAccount) {
        await onUpdate(editingAccount.id, payload);
      } else {
        await onAdd(formPortfolio, payload);
      }
      onClose();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Operation failed';
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-lg"
      title={editingAccount ? 'Edit Recurring Deposit' : 'Create Recurring Deposit'}
      preventClose={loading}
    >
      <form onSubmit={handleSubmit} className="px-4 py-4 sm:px-6 sm:py-5 space-y-3.5 sm:space-y-4 overflow-y-auto min-h-0 flex-1">
        {/* Portfolio Select - only shown when adding and multiple options exist */}
        {!editingAccount && portfolioOptions.length > 1 && (
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">Portfolio Owner</label>
            <select
              value={formPortfolio}
              onChange={(e) => setFormPortfolio(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            >
              {portfolioOptions.map((o) => (
                <option key={o.name} value={o.name}>{o.label}</option>
              ))}
            </select>
          </div>
        )}

        {/* Bank / Post Office Name */}
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">Bank / Post Office Name</label>
          <input
            type="text"
            list="indian-bank-rd-suggestions"
            placeholder="e.g. HDFC Bank, SBI, Post Office"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            required
          />
            <datalist id="indian-bank-rd-suggestions">
              <option value="State Bank of India" />
              <option value="HDFC Bank" />
              <option value="ICICI Bank" />
              <option value="Axis Bank" />
              <option value="Kotak Mahindra Bank" />
              <option value="Bank of Baroda" />
              <option value="Punjab National Bank" />
              <option value="Canara Bank" />
              <option value="Post Office Recurring Deposit" />
            </datalist>
          </div>

          {/* Monthly Deposit & Interest Rate */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5 truncate">Monthly Deposit (₹)</label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="100"
                placeholder="0"
                value={monthlyDeposit}
                onChange={(e) => setMonthlyDeposit(e.target.value)}
                onBlur={calculateMaturity}
                className="w-full h-10 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors font-medium"
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5 truncate">Interest Rate (% p.a.)</label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max="50"
                step="0.05"
                placeholder="e.g. 6.80"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                onBlur={calculateMaturity}
                className="w-full h-10 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
                required
              />
            </div>
          </div>

          {/* Start Date & Maturity Date */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 overflow-hidden">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5 truncate">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                onBlur={calculateMaturity}
                className="w-full h-10 min-w-0 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-2.5 sm:px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
                required
              />
            </div>
            <div className="min-w-0 overflow-hidden">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5 truncate">Maturity Date</label>
              <input
                type="date"
                value={maturityDate}
                onChange={(e) => setMaturityDate(e.target.value)}
                onBlur={calculateMaturity}
                className="w-full h-10 min-w-0 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-2.5 sm:px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
                required
              />
            </div>
          </div>

          {/* Maturity Amount & Status */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5 truncate">Est. Maturity Amount (₹)</label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="Auto-computed"
                value={maturityAmount}
                onChange={(e) => setMaturityAmount(e.target.value)}
                className="w-full h-10 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors font-medium"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5 truncate">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'matured')}
                className="w-full h-10 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
              >
                <option value="active">Active</option>
                <option value="matured">Matured</option>
              </select>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">Notes <span className="font-normal text-[var(--text-tertiary)]">(optional)</span></label>
            <textarea
              rows={2}
              placeholder="e.g. Linked to child's education, Post office scheme"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors resize-none"
            />
          </div>

          {/* Error message */}
          {error && (
            <p className="text-xs text-[var(--negative)] bg-[var(--negative-soft)] border border-[var(--negative)]/30 rounded-[var(--radius-medium)] px-3 py-2" role="alert">
              {error}
            </p>
          )}

          {/* Action buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)] font-semibold text-sm rounded-[var(--radius-medium)] h-11 py-2.5 hover:bg-[var(--surface-secondary)] shadow-sm ios-press transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-[var(--asset-rd)] text-white font-semibold text-sm rounded-[var(--radius-medium)] h-11 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50 ios-press shadow-sm cursor-pointer"
            >
              {loading ? 'Saving...' : editingAccount ? 'Save Changes' : 'Create RD'}
            </button>
          </div>

          {editingAccount && onDelete && (
            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  onClose();
                  onDelete(editingAccount);
                }}
                className="w-full flex items-center justify-center gap-2 text-[var(--negative)] bg-[var(--negative-soft)] hover:bg-[var(--negative)]/15 font-semibold text-sm rounded-[var(--radius-medium)] h-11 py-2.5 transition-colors cursor-pointer border border-[var(--negative)]/30 ios-press disabled:opacity-50"
              >
                <Trash2 size={16} />
                Delete Recurring Deposit
              </button>
            </div>
          )}
        </form>
    </Modal>
  );
}
