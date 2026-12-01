import React, { useState, useEffect, useRef } from 'react';
import { RealEstate, DocumentMetadata } from '../../types/portfolio';
import Modal from '../Modal';
import { DocumentAttachmentField, PendingDocument } from '../ui/DocumentAttachmentField';
import { useDocumentStorage } from '../../hooks/useDocumentStorage';
import { Trash2 } from '../icons/AppIcons';

interface PortfolioOption {
  name: string;
  label: string;
}

interface RealEstateFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingProperty: RealEstate | null;
  portfolioName: string;
  portfolioOptions: PortfolioOption[];
  documents?: DocumentMetadata[];
  onAdd: (assetType: string, portfolioName: string, payload: Record<string, unknown>) => Promise<{ id?: string; data?: { id?: string } } | void>;
  onUpdate: (assetType: string, id: string, payload: Record<string, unknown>) => Promise<void>;
  onDeleteDoc?: (assetType: string, id: string) => Promise<void>;
  onDelete?: (prop: RealEstate) => void;
}

const TYPE_OPTIONS: Array<RealEstate['property_type']> = ['apartment', 'house', 'plot', 'commercial'];

export const RealEstateFormModal = React.memo(function RealEstateFormModal({
  isOpen,
  onClose,
  editingProperty,
  portfolioName,
  portfolioOptions,
  documents = [],
  onAdd,
  onUpdate,
  onDeleteDoc,
  onDelete,
}: RealEstateFormModalProps) {
  const { uploadFile: uploadDocumentFile, generateStoragePath: generateDocumentStoragePath } = useDocumentStorage();
  const [propertyName, setPropertyName] = useState('');
  const [propertyType, setPropertyType] = useState<RealEstate['property_type']>('apartment');
  const [location, setLocation] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [currentValuation, setCurrentValuation] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [notes, setNotes] = useState('');
  const defaultPortfolio = portfolioName === 'all' ? (portfolioOptions[0]?.name || 'rammohan') : portfolioName;
  const [targetPortfolio, setTargetPortfolio] = useState(defaultPortfolio);
  const [pendingFiles, setPendingFiles] = useState<PendingDocument[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const existingDocs = editingProperty
    ? documents.filter((d) => d.asset_type === 'real_estate' && d.asset_id === editingProperty.id)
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
    if (editingProperty) {
      setPropertyName(editingProperty.property_name || '');
      setPropertyType(editingProperty.property_type || 'apartment');
      setLocation(editingProperty.location || '');
      setPurchasePrice(editingProperty.purchase_price ? String(editingProperty.purchase_price) : '');
      setCurrentValuation(editingProperty.current_valuation ? String(editingProperty.current_valuation) : '');
      setMonthlyRent(editingProperty.monthly_rent !== undefined && editingProperty.monthly_rent !== null ? String(editingProperty.monthly_rent) : '');
      setPurchaseDate(editingProperty.purchase_date || '');
      setNotes(editingProperty.notes || '');
      setTargetPortfolio(initialPortfolio);
    } else {
      setPropertyName('');
      setPropertyType('apartment');
      setLocation('');
      setPurchasePrice('');
      setCurrentValuation('');
      setMonthlyRent('');
      setPurchaseDate('');
      setNotes('');
      setTargetPortfolio(initialPortfolio);
    }
    setPendingFiles([]);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProperty, portfolioName, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyName.trim()) {
      setError('Property name is required');
      return;
    }

    const buyPrice = purchasePrice ? parseFloat(purchasePrice) : undefined;
    if (buyPrice !== undefined && (isNaN(buyPrice) || buyPrice < 0 || buyPrice > 5_000_000_000)) {
      setError('Purchase price cannot exceed ₹500 Crore');
      return;
    }

    const currVal = currentValuation ? parseFloat(currentValuation) : undefined;
    if (currVal !== undefined && (isNaN(currVal) || currVal < 0 || currVal > 5_000_000_000)) {
      setError('Current valuation cannot exceed ₹500 Crore');
      return;
    }

    const rent = monthlyRent !== '' ? parseFloat(monthlyRent) : undefined;
    if (rent !== undefined && (isNaN(rent) || rent < 0 || rent > 50_000_000)) {
      setError('Monthly rent cannot exceed ₹5 Crore');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const pPrice = purchasePrice ? parseFloat(purchasePrice) : 0;
      const cVal = currentValuation ? parseFloat(currentValuation) : pPrice;
      const payload = {
        propertyName: propertyName.trim(),
        property_name: propertyName.trim(),
        propertyType: propertyType,
        property_type: propertyType,
        location: location.trim() || undefined,
        purchasePrice: pPrice,
        purchase_price: pPrice,
        currentValuation: cVal,
        current_valuation: cVal,
        ...(rent !== undefined && { monthlyRent: rent, monthly_rent: rent }),
        purchaseDate: purchaseDate || undefined,
        purchase_date: purchaseDate || undefined,
        notes: notes.trim() || undefined,
      };

      const createdId = createdAssetIdRef.current || editingProperty?.id;
      let assetId = createdId;

      if (createdId) {
        await onUpdate('real_estate', createdId, payload);
      } else {
        const res = await onAdd('real_estate', targetPortfolio, payload);
        assetId = res?.id || res?.data?.id;
        if (assetId) {
          createdAssetIdRef.current = assetId;
        }
      }

      // Upload and link all supporting documents (remove succeeded items on progress)
      if (pendingFiles.length > 0) {
        for (const doc of pendingFiles) {
          const storagePath = generateDocumentStoragePath(targetPortfolio, 'real_estate', doc.file.name);
          const uploadRes = await uploadDocumentFile('investment-documents', storagePath, doc.file);
          const finalPath = uploadRes?.path || storagePath;
          await onAdd('document', targetPortfolio, {
            name: doc.name.trim() || doc.file.name,
            filePath: finalPath,
            fileType: doc.file.type,
            linkedAssetType: 'real_estate',
            linkedAssetId: assetId || null,
            expiryDate: doc.expiryDate || null,
          });
          setPendingFiles((prev) => prev.filter((p) => p !== doc));
        }
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save property');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingProperty ? 'Edit Property' : 'Add Property'}
      preventClose={loading}
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
        {portfolioOptions.length > 1 && !editingProperty && (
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
            Property Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. 3BHK Apartment, Green Acres Plot"
            value={propertyName}
            onChange={(e) => setPropertyName(e.target.value)}
            className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Property Type
            </label>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value as RealEstate['property_type'])}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors capitalize"
            >
              {TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              City / Location
            </label>
            <input
              type="text"
              placeholder="e.g. Bangalore, Whitefield"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Purchase Price (₹)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              placeholder="e.g. 7500000"
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors font-medium"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Current Valuation (₹)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              placeholder="e.g. 9200000"
              value={currentValuation}
              onChange={(e) => setCurrentValuation(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors font-medium"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Monthly Rental Income (₹) <span className="font-normal text-[var(--text-tertiary)]">(optional)</span>
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              placeholder="e.g. 25000"
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Purchase Date
            </label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full border border-[var(--border-subtle)] rounded-[var(--radius-medium)] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/30 focus:border-[var(--accent-blue)] transition-colors"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Notes
          </label>
          <textarea
            rows={2}
            placeholder="e.g. Tenant lease ends Dec 2026"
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
          expiryDateLabel="Agreement / Lease Expiry Date (optional)"
          existingDocuments={existingDocs}
          onDeleteExistingDoc={onDeleteDoc ? (docId) => onDeleteDoc('document', docId) : undefined}
          assetTypeLabel="property"
          hintText="Upload title deeds, sale agreements, registry copies, or tax receipts"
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
            className="flex-1 bg-[var(--positive)] text-white font-semibold text-sm rounded-[var(--radius-medium)] h-11 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50 ios-press shadow-sm cursor-pointer"
          >
            {loading ? 'Saving...' : editingProperty ? 'Save Changes' : 'Add Property'}
          </button>
        </div>

        {editingProperty && onDelete && (
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                onClose();
                onDelete(editingProperty);
              }}
              className="w-full flex items-center justify-center gap-2 text-[var(--negative)] bg-[var(--negative-soft)] hover:bg-[var(--negative)]/15 font-semibold text-sm rounded-[var(--radius-medium)] h-11 py-2.5 transition-colors cursor-pointer border border-[var(--negative)]/30 ios-press disabled:opacity-50"
            >
              <Trash2 size={16} />
              Delete Property
            </button>
          </div>
        )}
      </form>
    </Modal>
  );
});

export default RealEstateFormModal;
