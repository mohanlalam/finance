import React, { useState, useEffect, useRef } from 'react';
import { Insurance, DocumentMetadata } from '../../types/portfolio';
import Modal from '../Modal';
import { DocumentAttachmentField, PendingDocument } from '../ui/DocumentAttachmentField';
import { useDocumentStorage } from '../../hooks/useDocumentStorage';
import { Trash2 } from '../icons/AppIcons';

interface PortfolioOption {
  name: string;
  label: string;
}

interface InsuranceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPolicy: Insurance | null;
  portfolioName: string;
  portfolioOptions: PortfolioOption[];
  documents?: DocumentMetadata[];
  onAdd: (assetType: string, portfolioName: string, payload: Record<string, unknown>) => Promise<{ id?: string; data?: { id?: string } } | void>;
  onUpdate: (assetType: string, id: string, payload: Record<string, unknown>) => Promise<void>;
  onDeleteDoc?: (assetType: string, id: string) => Promise<void>;
  onDelete?: (policy: Insurance) => void;
}

const TYPE_OPTIONS: Array<Insurance['insurance_type']> = ['health', 'term', 'life', 'motor', 'other'];

export const InsuranceFormModal = React.memo(function InsuranceFormModal({
  isOpen,
  onClose,
  editingPolicy,
  portfolioName,
  portfolioOptions,
  documents = [],
  onAdd,
  onUpdate,
  onDeleteDoc,
  onDelete,
}: InsuranceFormModalProps) {
  const { uploadFile: uploadDocumentFile, generateStoragePath: generateDocumentStoragePath } = useDocumentStorage();
  const [policyName, setPolicyName] = useState('');
  const [insuranceType, setInsuranceType] = useState<Insurance['insurance_type']>('health');
  const [provider, setProvider] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [sumAssured, setSumAssured] = useState('');
  const [premiumAmount, setPremiumAmount] = useState('');
  const [renewalDate, setRenewalDate] = useState('');
  const [notes, setNotes] = useState('');
  const defaultPortfolio = portfolioName === 'all' ? (portfolioOptions[0]?.name || 'rammohan') : portfolioName;
  const [targetPortfolio, setTargetPortfolio] = useState(defaultPortfolio);
  const [pendingFiles, setPendingFiles] = useState<PendingDocument[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const existingDocs = editingPolicy
    ? documents.filter((d) => d.asset_type === 'insurance' && d.asset_id === editingPolicy.id)
    : [];

  const createdAssetIdRef = useRef<string | null>(null);
  const hasInitializedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      hasInitializedRef.current = false;
      return;
    }
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    createdAssetIdRef.current = null;
    const initialPortfolio = portfolioName === 'all' ? (portfolioOptions[0]?.name || 'rammohan') : portfolioName;
    if (editingPolicy) {
      setPolicyName(editingPolicy.policy_name || '');
      setInsuranceType(editingPolicy.insurance_type || 'health');
      setProvider(editingPolicy.provider || '');
      setPolicyNumber(editingPolicy.policy_number || '');
      setSumAssured(editingPolicy.sum_assured ? String(editingPolicy.sum_assured) : '');
      setPremiumAmount(editingPolicy.premium_amount ? String(editingPolicy.premium_amount) : '');
      setRenewalDate(editingPolicy.renewal_date || '');
      setNotes(editingPolicy.notes || '');
      setTargetPortfolio(initialPortfolio);
    } else {
      setPolicyName('');
      setInsuranceType('health');
      setProvider('');
      setPolicyNumber('');
      setSumAssured('');
      setPremiumAmount('');
      setRenewalDate('');
      setNotes('');
      setTargetPortfolio(initialPortfolio);
    }
    setPendingFiles([]);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingPolicy, portfolioName, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyName.trim()) {
      setError('Policy name is required');
      return;
    }
    const sum = parseFloat(sumAssured);
    // 1 Crore = 10,000,000 (10^7). 100 Crore = 1,000,000,000 (10^9).
    if (isNaN(sum) || sum <= 0 || sum > 1_000_000_000) {
      setError('Please enter a valid sum assured up to ₹100 Crore');
      return;
    }

    const prem = premiumAmount ? parseFloat(premiumAmount) : undefined;
    if (prem !== undefined && (isNaN(prem) || prem < 0 || prem > 100_000_000)) {
      setError('Premium amount cannot exceed ₹10 Crore');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = {
        policy_name: policyName.trim(),
        insurance_type: insuranceType,
        provider: provider.trim() || undefined,
        policy_number: policyNumber.trim() || undefined,
        sum_assured: sum,
        premium_amount: prem,
        renewal_date: renewalDate || undefined,
        notes: notes.trim() || undefined,
      };

      const createdId = createdAssetIdRef.current || editingPolicy?.id;
      let assetId = createdId;

      if (createdId) {
        await onUpdate('insurance', createdId, payload);
      } else {
        const res = await onAdd('insurance', targetPortfolio, payload);
        assetId = res?.id || res?.data?.id;
        if (assetId) {
          createdAssetIdRef.current = assetId;
        }
      }

      // Upload and link all supporting documents (remove succeeded items to prevent duplicates on retry)
      if (pendingFiles.length > 0) {
        for (const doc of pendingFiles) {
          const storagePath = generateDocumentStoragePath(targetPortfolio, 'insurance', doc.file.name);
          const uploadRes = await uploadDocumentFile('investment-documents', storagePath, doc.file);
          const finalPath = uploadRes?.path || storagePath;
          await onAdd('document', targetPortfolio, {
            name: doc.name.trim() || doc.file.name,
            filePath: finalPath,
            fileType: doc.file.type,
            linkedAssetType: 'insurance',
            linkedAssetId: assetId || null,
            expiryDate: doc.expiryDate || renewalDate || null,
          });
          setPendingFiles((prev) => prev.filter((p) => p !== doc));
        }
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save policy');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingPolicy ? 'Edit Insurance Policy' : 'Add Insurance Policy'}
      preventClose={loading}
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3.5 sm:space-y-4 overflow-y-auto min-h-0 flex-1">
        {portfolioOptions.length > 1 && !editingPolicy && (
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Portfolio
            </label>
            <select
              value={targetPortfolio}
              onChange={(e) => setTargetPortfolio(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            >
              {portfolioOptions.map((p) => (
                <option key={p.name} value={p.name}>{p.label}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Policy Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Family Health Optima, Super Top Up"
            value={policyName}
            onChange={(e) => setPolicyName(e.target.value)}
            className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Policy Type
            </label>
            <select
              value={insuranceType}
              onChange={(e) => setInsuranceType(e.target.value as Insurance['insurance_type'])}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors capitalize"
            >
              {TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t === 'term' ? 'Term Life' : t.charAt(0).toUpperCase() + t.slice(1)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Insurer / Provider
            </label>
            <input
              type="text"
              placeholder="e.g. Star Health, HDFC ERGO"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Policy Number
            </label>
            <input
              type="text"
              placeholder="e.g. P/12345/01/2026"
              value={policyNumber}
              onChange={(e) => setPolicyNumber(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Sum Assured (₹) *
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              required
              placeholder="e.g. 1000000"
              value={sumAssured}
              onChange={(e) => setSumAssured(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors font-medium"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1 truncate">
              Premium Amount (₹)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              placeholder="e.g. 24000"
              value={premiumAmount}
              onChange={(e) => setPremiumAmount(e.target.value)}
              className="w-full h-10 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors font-medium"
            />
          </div>

          <div className="min-w-0 overflow-hidden">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1 truncate">
              Renewal Date
            </label>
            <input
              type="date"
              value={renewalDate}
              onChange={(e) => setRenewalDate(e.target.value)}
              className="w-full h-10 min-w-0 border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-2.5 sm:px-3 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Notes
          </label>
          <textarea
            rows={2}
            placeholder="e.g. TPA details, cashless card number, claim helpline"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors resize-none"
          />
        </div>

        {/* Supporting Document Attachment */}
        <DocumentAttachmentField
          files={pendingFiles}
          onFilesChange={setPendingFiles}
          showExpiryDate={true}
          expiryDateLabel="Policy Expiry / Renewal Date (optional)"
          existingDocuments={existingDocs}
          onDeleteExistingDoc={onDeleteDoc ? (docId) => onDeleteDoc('document', docId) : undefined}
          assetTypeLabel="policy"
          hintText="Upload policy bonds, health e-cards, premium receipts, or terms copies"
        />

        {error && (
          <p className="text-xs text-[var(--negative)] bg-[var(--negative-soft)] border border-[var(--negative)]/20 rounded-[var(--radius-medium)] px-3 py-2" role="alert">
            {error}
          </p>
        )}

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
            className="flex-1 bg-[var(--asset-insurance)] text-white font-semibold text-sm rounded-[var(--radius-medium)] h-11 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50 ios-press shadow-sm cursor-pointer"
          >
            {loading ? 'Saving...' : editingPolicy ? 'Save Changes' : 'Add Policy'}
          </button>
        </div>

        {editingPolicy && onDelete && (
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                onClose();
                onDelete(editingPolicy);
              }}
              className="w-full flex items-center justify-center gap-2 text-[var(--negative)] bg-[var(--negative-soft)] hover:bg-[var(--negative)]/15 font-semibold text-sm rounded-[var(--radius-medium)] h-11 py-2.5 transition-colors cursor-pointer border border-[var(--negative)]/30 ios-press disabled:opacity-50"
            >
              <Trash2 size={16} />
              Delete Policy
            </button>
          </div>
        )}
      </form>
    </Modal>
  );
});

export default InsuranceFormModal;
