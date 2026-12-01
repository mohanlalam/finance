import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  DocumentMetadata,
  Portfolio,
  PortfolioName,
  FixedDeposit,
  GoldHolding,
  RealEstate,
  Insurance,
  Holding,
  DocumentPayload,
} from '../../types/portfolio';
import { useDocumentStorage } from '../../hooks/useDocumentStorage';
import { Upload, Trash2, FileText, Folder, FolderOpen, ExternalLink, Paperclip, Shield, Plus, AlertTriangle } from '../icons/AppIcons';
import ConfirmModal from '../ConfirmModal';
import { DocumentUploadModal } from './DocumentUploadModal';
import { useIsMutating } from '../../contexts/PortfolioContext';
import { useToastActions } from '../../contexts/ToastContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import MobileAssetRegistry from '../ui/MobileAssetRegistry';
import AppBadge from '../ui/AppBadge';
import { FixedSizeList as List } from 'react-window';
import AssetCardSkeleton from '../AssetCardSkeleton';
import EmptyState from '../EmptyState';
import { sortPortfolios } from '../../domains/portfolio/calculations/portfolioOrdering';
import { getFamilyMemberConfig } from '../../utils/familyMemberConfig';

type AssetType = 'general' | 'stock' | 'fd' | 'rd' | 'sip' | 'gold' | 'real_estate' | 'insurance';

interface PortfolioOption {
  name: string;
  label: string;
}

interface DocumentVaultViewProps {
  portfolio: Portfolio;
  portfolioName: PortfolioName;
  portfolioOptions: PortfolioOption[];
  portfolios: Portfolio[];
  onAdd: (assetType: string, portfolioName: string, payload: DocumentPayload | Record<string, unknown>) => Promise<unknown>;
  onDelete: (assetType: string, id: string) => Promise<void>;
  autoOpenAddModal?: boolean;
}

const FOLDERS: { key: AssetType; label: string }[] = [
  { key: 'general', label: 'General' },
  { key: 'stock', label: 'Stocks' },
  { key: 'fd', label: 'Fixed Deposits' },
  { key: 'rd', label: 'Recurring Deposits' },
  { key: 'sip', label: 'Mutual Funds / SIP' },
  { key: 'gold', label: 'Gold' },
  { key: 'real_estate', label: 'Real Estate' },
  { key: 'insurance', label: 'Insurance' },
];

export default React.memo(function DocumentVaultView({
  portfolio,
  portfolioName,
  portfolioOptions,
  portfolios,
  onAdd,
  onDelete,
  autoOpenAddModal,
}: DocumentVaultViewProps) {
  const isMobile = useIsMobile();
  const isMutating = useIsMutating();
  const { addToast } = useToastActions();
  const {
    uploadFile: uploadDocumentFile,
    removeFiles: removeDocumentFiles,
    openDocument: openSecureDocument,
    generateStoragePath: generateDocumentStoragePath,
  } = useDocumentStorage();

  const [selectedMember, setSelectedMember] = useState<string>(portfolioName || 'all');

  useEffect(() => {
    setSelectedMember(portfolioName || 'all');
  }, [portfolioName]);

  // Aggregate all documents across all family members
  const allFamilyDocs = useMemo(() => {
    return portfolios.flatMap((p) =>
      (p.documents || []).map((doc) => ({
        ...doc,
        portfolioName: p.name,
        portfolioLabel: p.label || p.name,
      }))
    );
  }, [portfolios]);

  // Family Document Summary
  const familyDocSummary = useMemo(() => {
    let totalDocs = 0;
    let linkedDocs = 0;
    let generalDocs = 0;
    let expiringSoonCount = 0;

    const ordered = sortPortfolios(portfolios || []);
    const memberBreakdown = ordered.map((p) => {
      const pDocs = p.documents || [];
      const memberCount = pDocs.length;
      totalDocs += memberCount;

      for (const d of pDocs) {
        if (d.asset_type === 'general') {
          generalDocs++;
        } else {
          linkedDocs++;
        }
        if (d.expiry_date) {
          const daysLeft = Math.ceil((new Date(d.expiry_date).getTime() - Date.now()) / (1000 * 3600 * 24));
          if (daysLeft >= 0 && daysLeft <= 30) {
            expiringSoonCount++;
          }
        }
      }

      return {
        name: p.name,
        label: p.label || p.name,
        count: memberCount,
      };
    });

    return {
      totalDocs,
      linkedDocs,
      generalDocs,
      expiringSoonCount,
      memberBreakdown,
    };
  }, [portfolios]);

  const assetLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of portfolios) {
      (p.holdings || []).forEach((h) => {
        if (h.id) map.set(h.id, `${h.ticker} · ${h.stockName}`);
      });
      (p.fixedDeposits || []).forEach((f) => {
        if (f.id) map.set(f.id, f.bank_name);
      });
      (p.goldHoldings || []).forEach((g) => {
        if (g.id) map.set(g.id, g.item_name);
      });
      (p.realEstate || []).forEach((r) => {
        if (r.id) map.set(r.id, r.property_name);
      });
      (p.insurances || []).forEach((i) => {
        if (i.id) map.set(i.id, `${i.provider} · ${i.policy_name}`);
      });
    }
    return map;
  }, [portfolios]);

  const [activeFolder, setActiveFolder] = useState<AssetType>('general');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [formPortfolio, setFormPortfolio] = useState(() => (portfolioName === 'all' ? (portfolios[0]?.name || 'personal') : portfolioName));
  const [linkedAssetId, setLinkedAssetId] = useState<string>('');
  const [documentName, setDocumentName] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DocumentMetadata | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [openingDocId, setOpeningDocId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (selectedMember !== 'all') {
      setFormPortfolio(selectedMember);
    }
  }, [selectedMember]);

  useEffect(() => {
    if (autoOpenAddModal) {
      fileInputRef.current?.click();
    }
  }, [autoOpenAddModal]);

  const selectedPortfolioObj = useMemo(() => {
    return portfolios.find((p) => p.name === formPortfolio) || portfolio;
  }, [portfolios, formPortfolio, portfolio]);

  function renderExpiryBadge(expiryDateStr?: string) {
    if (!expiryDateStr) return null;
    const daysLeft = Math.ceil((new Date(expiryDateStr).getTime() - Date.now()) / (1000 * 3600 * 24));
    const isExpired = daysLeft < 0;
    const isExpiringSoon = daysLeft >= 0 && daysLeft <= 30;

    let badgeColor = "bg-[var(--surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]";
    let text = `Expires ${new Date(expiryDateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;

    if (isExpired) {
      badgeColor = "bg-[var(--negative-soft)] text-[var(--negative)] border border-[var(--negative)]/30";
      text += " (Expired)";
    } else if (isExpiringSoon) {
      badgeColor = "bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning)]/30";
      text += ` (${daysLeft}d left)`;
    } else {
      badgeColor = "bg-[var(--surface-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)]";
    }

    return (
      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-[var(--radius-small)] flex items-center gap-1 ${badgeColor}`}>
        {text}
      </span>
    );
  }

  const assetOptions = useMemo<{ id: string; label: string }[]>(() => {
    if (activeFolder === 'stock') {
      return selectedPortfolioObj.holdings.filter((h): h is Holding & { id: string } => !!h.id).map((h) => ({ id: h.id, label: `${h.ticker} — ${h.stockName}` }));
    }
    if (activeFolder === 'fd') {
      return selectedPortfolioObj.fixedDeposits.map((f: FixedDeposit) => ({ id: f.id, label: f.bank_name }));
    }
    if (activeFolder === 'rd') {
      return (selectedPortfolioObj.rdAccounts || []).map((r) => ({ id: r.id, label: `${r.bank_name} (₹${r.monthly_deposit}/mo)` }));
    }
    if (activeFolder === 'sip') {
      return (selectedPortfolioObj.sipAccounts || []).map((s) => ({ id: s.id, label: s.fund_name }));
    }
    if (activeFolder === 'gold') {
      return selectedPortfolioObj.goldHoldings.map((g: GoldHolding) => ({ id: g.id, label: g.item_name }));
    }
    if (activeFolder === 'real_estate') {
      return selectedPortfolioObj.realEstate.map((r: RealEstate) => ({ id: r.id, label: r.property_name }));
    }
    if (activeFolder === 'insurance') {
      return selectedPortfolioObj.insurances.map((i: Insurance) => ({ id: i.id, label: `${i.provider} — ${i.policy_name}` }));
    }
    return [];
  }, [activeFolder, selectedPortfolioObj]);

  const folderDocs = useMemo(() => {
    const docs = allFamilyDocs.filter((d) => {
      const matchFolder = d.asset_type === activeFolder;
      const matchMember = selectedMember === 'all' || d.portfolioName === selectedMember;
      return matchFolder && matchMember;
    });

    return [...docs].sort((a, b) => {
      if (a.expiry_date && b.expiry_date) {
        return new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime();
      }
      if (a.expiry_date) return -1;
      if (b.expiry_date) return 1;
      return 0;
    });
  }, [allFamilyDocs, activeFolder, selectedMember]);

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      addToast('File too large (max 10MB)', 'error');
      return;
    }

    setPendingFile(file);
    setDocumentName(file.name.replace(/\.[^/.]+$/, ''));
    setLinkedAssetId('');
    setExpiryDate('');
    setUploadError('');
    setShowLinkModal(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingFile) return;
    setUploading(true);
    setUploadError('');
    try {
      const storagePath = generateDocumentStoragePath(formPortfolio, activeFolder, pendingFile.name);

      const uploadRes = await uploadDocumentFile('investment-documents', storagePath, pendingFile);
      const finalPath = uploadRes?.path || storagePath;

      await onAdd('document', formPortfolio, {
        name: documentName || pendingFile.name,
        filePath: finalPath,
        fileType: pendingFile.type,
        linkedAssetType: activeFolder,
        linkedAssetId: activeFolder === 'general' ? null : linkedAssetId || null,
        expiryDate: expiryDate || null,
      });

      addToast('Document uploaded successfully', 'success');
      setShowLinkModal(false);
      setPendingFile(null);
      setDocumentName('');
      setLinkedAssetId('');
      setExpiryDate('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
      addToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc: DocumentMetadata) {
    setDeleteTarget(doc);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (!deleteTarget.file_path.startsWith('http')) {
        await removeDocumentFiles('investment-documents', [deleteTarget.file_path]);
      }
      await onDelete('document', deleteTarget.id);
      addToast('Document deleted successfully', 'success');
      setDeleteTarget(null);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setIsDeleting(false);
    }
  }

  const [mobileSearch, setMobileSearch] = useState('');

  const mobileFilteredDocs = useMemo(() => {
    let docs = selectedMember === 'all'
      ? allFamilyDocs
      : allFamilyDocs.filter((d) => d.portfolioName === selectedMember);
    if (mobileSearch.trim()) {
      const q = mobileSearch.toLowerCase();
      docs = docs.filter((d) =>
        d.name.toLowerCase().includes(q) ||
        (d.file_type && d.file_type.toLowerCase().includes(q)) ||
        (d.asset_id && (assetLabelMap.get(d.asset_id) || '').toLowerCase().includes(q))
      );
    }
    return docs;
  }, [allFamilyDocs, selectedMember, mobileSearch, assetLabelMap]);

  if (isMobile) {
    const activeMember = selectedMember === 'all' ? null : familyDocSummary.memberBreakdown.find((m) => m.name === selectedMember);
    const displayDocs = mobileFilteredDocs;

    const filterOptions = [
      { id: 'all', label: 'All Family', count: familyDocSummary.totalDocs },
      ...familyDocSummary.memberBreakdown.map((m) => ({
        id: m.name,
        label: m.label,
        count: m.count,
      })),
    ];

    return (
      <>
        <input
          id="vault-file-upload-mobile"
          ref={fileInputRef}
          type="file"
          className="sr-only"
          onChange={handleFilePick}
          accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.csv"
        />
        <MobileAssetRegistry
          title={selectedMember === 'all' ? 'Document Vault' : `${activeMember?.label || ''} Documents`}
          question="Are our records safe and current?"
          heroValue={`${displayDocs.length} ${displayDocs.length === 1 ? 'Record' : 'Records'}`}
          heroSubtitle="Zero-knowledge AES-GCM-256 encrypted records"
          icon={<FileText size={16} />}
          primaryBadge={
            familyDocSummary.expiringSoonCount > 0 ? (
              <AppBadge variant="urgency" isPulsing>
                {familyDocSummary.expiringSoonCount} Expiring
              </AppBadge>
            ) : (
              <AppBadge variant="encrypted">
                AES-256 Encrypted
              </AppBadge>
            )
          }
          secondaryMetrics={[
            { label: 'Asset Linked', value: `${familyDocSummary.linkedDocs} Files` },
            {
              label: 'General Records',
              value: `${familyDocSummary.generalDocs} Files`,
            },
          ]}
          filterOptions={filterOptions}
          selectedFilter={selectedMember}
          onSelectFilter={setSelectedMember}
          searchPlaceholder="Search documents or linked assets..."
          searchValue={mobileSearch}
          onSearchChange={setMobileSearch}
          isEmpty={displayDocs.length === 0}
          emptyState={
            <EmptyState
              type="documents"
              title="No documents found"
              description={selectedMember === 'all' ? 'Upload deeds, insurance policies, or tax statements.' : `No documents found for ${activeMember?.label}.`}
              actionButton={
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-[var(--accent-blue)] to-[var(--accent-cyan)] text-white text-xs font-semibold px-3 py-1.5 rounded-[var(--radius-small)] ios-press cursor-pointer"
                >
                  <Plus size={13} />
                  Upload Document
                </button>
              }
            />
          }
        >
          <div className="bg-[var(--surface)] rounded-[var(--radius-large)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] shadow-sm">
            {displayDocs.map((doc) => {
              const linkedLabel = doc.asset_id ? assetLabelMap.get(doc.asset_id) || null : null;
              const isOpening = openingDocId === doc.id;

              return (
                <div
                  key={doc.id}
                  className="p-3.5 flex items-center justify-between gap-2 min-h-[56px] hover:bg-[var(--surface-secondary)]/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenDocument(doc)}
                    disabled={isOpening}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left ios-press cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] rounded-[var(--radius-small)]"
                  >
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[var(--surface-secondary)] text-[var(--accent-blue)]">
                      {isOpening ? (
                        <span className="w-4 h-4 border-2 border-[var(--accent-blue)] border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <FileText size={18} aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-[var(--text-primary)] truncate leading-tight">
                        {doc.name}
                      </h4>
                      <p className="text-xs text-[var(--text-tertiary)] font-medium mt-0.5 truncate">
                        {doc.file_type?.toUpperCase() || 'DOCUMENT'}
                        {linkedLabel ? ` • ${linkedLabel}` : ' • General'}
                        {doc.expiry_date && ` • Exp: ${doc.expiry_date}`}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenDocument(doc)}
                      disabled={isOpening}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-2 min-h-[44px] rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--accent-blue)] hover:bg-[var(--accent-blue)]/10 transition-colors ios-press cursor-pointer touch-manipulation"
                      title="Secure Preview"
                    >
                      {isOpening ? (
                        <span className="w-3.5 h-3.5 border-2 border-[var(--accent-blue)] border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <ExternalLink size={13} aria-hidden="true" />
                      )}
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc)}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--negative)] hover:bg-[var(--negative-soft)] transition-colors ios-press cursor-pointer touch-manipulation"
                      title="Delete Document"
                      aria-label={`Delete ${doc.name}`}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </MobileAssetRegistry>

        <DocumentUploadModal
          isOpen={showLinkModal && !!pendingFile}
          onClose={() => setShowLinkModal(false)}
          folderLabel={FOLDERS.find((f) => f.key === activeFolder)?.label || 'Folder'}
          activeFolder={activeFolder}
          pendingFile={pendingFile}
          portfolioOptions={portfolioOptions}
          assetOptions={assetOptions}
          formPortfolio={formPortfolio}
          setFormPortfolio={setFormPortfolio}
          documentName={documentName}
          setDocumentName={setDocumentName}
          expiryDate={expiryDate}
          setExpiryDate={setExpiryDate}
          linkedAssetId={linkedAssetId}
          setLinkedAssetId={setLinkedAssetId}
          uploadError={uploadError}
          uploading={uploading}
          onUpload={handleUpload}
        />

        <ConfirmModal
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
          title="Delete Document"
          message={`Delete "${deleteTarget?.name}"? This removes the storage file and the record.`}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          variant="danger"
          isLoading={isDeleting}
        />
      </>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-4 pb-2 sm:pb-6">
      {/* Unified Family Document Vault Banner */}
      <div className="apple-card p-2.5 sm:p-3.5 bg-[var(--surface)] border border-[var(--border-subtle)] space-y-2 sm:space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 border-b border-[var(--border-subtle)] pb-2 sm:pb-2.5">
          {/* Left: Title & Subtitle */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
              <FileText size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                  Total Family Document Vault
                </h3>
                <span className="text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 sm:py-0.5 rounded-[var(--radius-pill)] bg-[var(--surface-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] uppercase tracking-wider shrink-0">
                  Combined
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 sm:py-0.5 rounded-[var(--radius-pill)] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 tracking-wider shrink-0 flex items-center gap-1">
                  <Shield size={9} />
                  <span>AES-GCM-256 Encrypted</span>
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-[var(--text-tertiary)] truncate">
                Secure encrypted storage for financial records, deeds &amp; certificates
              </p>
            </div>
          </div>
        </div>

        {/* Row 2: 4 Summary Metrics Ribbon */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 text-xs">
          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-[var(--border-subtle)]">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider block truncate">Total Documents</span>
            <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tnum mt-0.5 block truncate">
              {familyDocSummary.totalDocs} Files
            </span>
          </div>

          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-[var(--border-subtle)]">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider block truncate">Attached to Assets</span>
            <span className="text-xs sm:text-sm font-bold text-[var(--positive)] tnum mt-0.5 block truncate">
              {familyDocSummary.linkedDocs} Files
            </span>
          </div>

          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-[var(--border-subtle)]">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider block truncate">General Records</span>
            <span className="text-xs sm:text-sm font-bold text-[var(--text-secondary)] tnum mt-0.5 block truncate">
              {familyDocSummary.generalDocs} Files
            </span>
          </div>

          <div className="p-1.5 sm:p-2 rounded-[var(--radius-small)] bg-[var(--surface-secondary)]/50 border border-[var(--border-subtle)]">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider block truncate">Expiring / Due Soon</span>
            <span className={`text-xs sm:text-sm font-bold tnum mt-0.5 inline-flex items-center gap-1 truncate ${familyDocSummary.expiringSoonCount > 0 ? 'text-[var(--negative)]' : 'text-[var(--positive)]'}`}>
              {familyDocSummary.expiringSoonCount > 0 ? (
                <>
                  <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
                  <span>{familyDocSummary.expiringSoonCount} Due Soon</span>
                </>
              ) : (
                'All Current'
              )}
            </span>
          </div>
        </div>

        {/* Row 3: Family Members Breakdown: 3 compact columns on mobile */}
        {familyDocSummary.memberBreakdown.length > 0 && (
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
                  {familyDocSummary.totalDocs} Documents
                </span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
              {familyDocSummary.memberBreakdown.map((m) => {
                const config = getFamilyMemberConfig(m.name);
                const isSelected = selectedMember === m.name;
                return (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setSelectedMember((prev) => (prev === m.name ? 'all' : m.name))}
                    className={`flex flex-col sm:flex-row sm:items-center sm:justify-between p-1.5 sm:p-2 min-h-[44px] justify-center rounded-[var(--radius-small)] border transition-all cursor-pointer text-left ios-press min-w-0 ${
                      isSelected
                        ? 'bg-[var(--surface-secondary)] border-[var(--accent-blue)] ring-1 ring-[var(--accent-blue)]/30 shadow-sm'
                        : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--accent-blue)]/40'
                    }`}
                    title={`Click to filter ${m.label}'s documents`}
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
                            <span className="hidden xs:inline text-[8px] font-bold px-1 rounded bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[var(--text-tertiary)] hidden sm:block">
                          Vault files
                        </p>
                      </div>
                    </div>
                    <div className="text-left sm:text-right shrink-0 mt-1 sm:mt-0">
                      {m.count === 0 ? (
                        <span className="text-xs text-[var(--text-tertiary)] font-normal block">—</span>
                      ) : (
                        <p className="text-xs font-bold text-[var(--text-primary)] tnum truncate">
                          {m.count} file{m.count === 1 ? '' : 's'}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Document Vault Content Card */}
      <div className="apple-card overflow-hidden">
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-secondary)] flex items-center justify-between flex-wrap gap-2.5">
          <div className="scroll-fade-container max-w-full">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none max-w-full pb-1 sm:pb-0 pr-6">
              {FOLDERS.map((f) => {
                const count = allFamilyDocs.filter((d) => {
                  const matchFolder = d.asset_type === f.key;
                  const matchMember = selectedMember === 'all' || d.portfolioName === selectedMember;
                  return matchFolder && matchMember;
                }).length;
                const isActive = activeFolder === f.key;
                return (
                  <button
                    key={f.key}
                    onClick={() => setActiveFolder(f.key)}
                    className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-[var(--radius-small)] border transition-all ios-press shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-[var(--accent-blue)] to-[var(--accent-cyan)] text-white border-transparent shadow-[0_2px_10px_rgba(2,132,199,0.25)] scale-[1.02]'
                        : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--text-tertiary)] hover:scale-[1.01]'
                    }`}
                  >
                    {isActive ? <FolderOpen size={12} /> : <Folder size={12} />}
                    <span>{f.label}</span>
                    {count > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--surface-secondary)] text-[var(--text-tertiary)]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="shrink-0">
            <input
              id="vault-file-upload-input"
              ref={fileInputRef}
              type="file"
              className="sr-only"
              onChange={handleFilePick}
              accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.csv"
            />
            <label
              htmlFor="vault-file-upload-input"
              className="flex items-center gap-1.5 bg-gradient-to-r from-[var(--accent-blue)] to-[var(--accent-cyan)] hover:opacity-95 text-white text-xs font-semibold px-3 py-1.5 rounded-[var(--radius-small)] transition-all shadow-[0_2px_10px_rgba(2,132,199,0.25)] hover:shadow-[0_4px_14px_rgba(2,132,199,0.35)] cursor-pointer select-none ios-press"
            >
              <Upload size={12} />
              <span>Upload to {FOLDERS.find((f) => f.key === activeFolder)?.label}</span>
            </label>
          </div>
        </div>

        {selectedMember !== 'all' && (
          <div className="px-3.5 sm:px-4 py-2 bg-[var(--surface-secondary)]/40 flex items-center justify-between border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Showing {portfolioOptions.find((p) => p.name === selectedMember)?.label || selectedMember}&apos;s Documents
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                {folderDocs.length}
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
        )}

        {isMutating ? (
          <div className="p-4">
            <AssetCardSkeleton count={Math.max(1, folderDocs.length || 3)} />
          </div>
        ) : folderDocs.length === 0 ? (
          <div className="p-4 sm:p-8 pb-12 sm:pb-8">
            <EmptyState
              type="documents"
              title="No Documents in This Folder"
              description="Upload PDFs, receipts, or policy documents to keep a secure digital record of your assets."
              actionButton={
                <label
                  htmlFor="vault-file-upload-input"
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-[var(--accent-blue)] to-[var(--accent-cyan)] hover:opacity-95 text-white text-xs font-bold px-5 py-2.5 rounded-[var(--radius-medium)] transition-all shadow-[0_4px_14px_rgba(2,132,199,0.25)] hover:shadow-[0_6px_18px_rgba(2,132,199,0.35)] cursor-pointer select-none ios-press active:scale-[0.98]"
                >
                  <Upload size={15} />
                  <span>Upload Your First Document</span>
                </label>
              }
            />
          </div>
        ) : folderDocs.length > 10 ? (
          <List
            height={Math.min(folderDocs.length * (isMobile ? 80 : 72), isMobile ? 420 : 540)}
            itemCount={folderDocs.length}
            itemSize={isMobile ? 80 : 72}
            width="100%"
          >
            {({ index, style }) => {
              const doc = folderDocs[index];
              const linkedLabel = doc.asset_id ? assetLabelMap.get(doc.asset_id) || null : null;
              const memberConfig = getFamilyMemberConfig(doc.portfolioName);
              return (
                <div style={style} className="border-b border-[var(--border-subtle)] last:border-b-0">
                  <div className="px-3.5 sm:px-4 py-3 hover:bg-[var(--surface-secondary)]/50 transition-colors flex items-center justify-between gap-3 h-full">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                        <FileText size={15} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate" title={doc.name}>{doc.name}</p>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          {selectedMember === 'all' && (
                            <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${memberConfig.bg} ${memberConfig.text} flex items-center gap-1`}>
                              {memberConfig.icon}
                              {doc.portfolioLabel}
                            </span>
                          )}
                          {doc.file_type && (
                            <span className="text-[10px] text-[var(--text-tertiary)] font-mono">{doc.file_type}</span>
                          )}
                          {linkedLabel && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-small)] bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] border border-[var(--accent-blue)]/30 flex items-center gap-1">
                              <Paperclip size={9} />
                              {linkedLabel}
                            </span>
                          )}
                          {renderExpiryBadge(doc.expiry_date)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenDocument(doc)}
                        disabled={openingDocId === doc.id}
                        className="w-8 h-8 rounded-[var(--radius-small)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--accent-blue)] hover:bg-[var(--surface-secondary)] transition-colors ios-press cursor-pointer disabled:opacity-50"
                        title="Open document"
                        aria-label={`Open document: ${doc.name}`}
                      >
                        {openingDocId === doc.id ? (
                          <span className="w-2.5 h-2.5 border-2 border-[var(--accent-blue)] border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <ExternalLink size={13} />
                        )}
                      </button>
                      <button
                        onClick={() => handleDelete(doc)}
                        className="w-8 h-8 rounded-[var(--radius-small)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--negative)] hover:bg-[var(--negative-soft)] transition-colors ios-press cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            }}
          </List>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {folderDocs.map((doc) => {
              const linkedLabel = doc.asset_id ? assetLabelMap.get(doc.asset_id) || null : null;
              const memberConfig = getFamilyMemberConfig(doc.portfolioName);
              return (
                <div key={doc.id} className="mobile-asset-card px-3.5 sm:px-4 py-3 hover:bg-[var(--surface-secondary)]/50 transition-colors flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-[var(--radius-small)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                      <FileText size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text-primary)] truncate" title={doc.name}>{doc.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        {selectedMember === 'all' && (
                          <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${memberConfig.bg} ${memberConfig.text} flex items-center gap-1`}>
                            {memberConfig.icon}
                            {doc.portfolioLabel}
                          </span>
                        )}
                        {doc.file_type && (
                          <span className="text-[10px] text-[var(--text-tertiary)] font-mono">{doc.file_type}</span>
                        )}
                        {linkedLabel && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-small)] bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] border border-[var(--accent-blue)]/30 flex items-center gap-1">
                            <Paperclip size={9} />
                            {linkedLabel}
                          </span>
                        )}
                        {renderExpiryBadge(doc.expiry_date)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenDocument(doc)}
                      disabled={openingDocId === doc.id}
                      className="w-8 h-8 rounded-[var(--radius-small)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--accent-blue)] hover:bg-[var(--surface-secondary)] transition-colors ios-press cursor-pointer disabled:opacity-50"
                      title="Open document"
                      aria-label={`Open document: ${doc.name}`}
                    >
                      {openingDocId === doc.id ? (
                        <span className="w-2.5 h-2.5 border-2 border-[var(--accent-blue)] border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <ExternalLink size={13} />
                      )}
                    </button>
                    <button
                      onClick={() => handleDelete(doc)}
                      className="w-8 h-8 rounded-[var(--radius-small)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--negative)] hover:bg-[var(--negative-soft)] transition-colors ios-press cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <DocumentUploadModal
        isOpen={showLinkModal && !!pendingFile}
        onClose={() => setShowLinkModal(false)}
        folderLabel={FOLDERS.find((f) => f.key === activeFolder)?.label || 'Folder'}
        activeFolder={activeFolder}
        pendingFile={pendingFile}
        portfolioOptions={portfolioOptions}
        assetOptions={assetOptions}
        formPortfolio={formPortfolio}
        setFormPortfolio={setFormPortfolio}
        documentName={documentName}
        setDocumentName={setDocumentName}
        expiryDate={expiryDate}
        setExpiryDate={setExpiryDate}
        linkedAssetId={linkedAssetId}
        setLinkedAssetId={setLinkedAssetId}
        uploadError={uploadError}
        uploading={uploading}
        onUpload={handleUpload}
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Document"
        message={`Delete "${deleteTarget?.name}"? This removes the storage file and the record.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
});
