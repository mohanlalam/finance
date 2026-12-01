import React, { useState, useRef, useEffect } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Database,
  TrendingUp,
  Landmark,
  FolderOpen,
  ShieldCheck,
  Upload,
  Loader2,
} from '../icons/AppIcons';
import { Portfolio } from '../../types/portfolio';
import { downloadFile } from '../../utils/downloadHelper';

interface ExportDropdownProps {
  portfolios: Portfolio[];
  onOpenRestore: () => void;
  onOpenImport: () => void;
}

export const ExportDropdown: React.FC<ExportDropdownProps> = React.memo(({
  portfolios,
  onOpenRestore,
  onOpenImport,
}) => {
  const [open, setOpen] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function handleExportCSV() {
    const { allAssetsToCSV } = await import('../../domains/portfolio/export/exportSerializers');
    downloadFile(allAssetsToCSV(portfolios), `portfolio-export-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
    setOpen(false);
  }

  async function handleExportJSON() {
    const { portfoliosToJSON } = await import('../../domains/portfolio/export/exportSerializers');
    downloadFile(portfoliosToJSON(portfolios), `portfolio-backup-${new Date().toISOString().split('T')[0]}.json`, 'application/json');
    setOpen(false);
  }

  async function handleExportPDF() {
    setIsGeneratingPDF(true);
    try {
      const { openPDFReportInNewTab } = await import('../../utils/pdfReport');
      openPDFReportInNewTab(portfolios);
    } finally {
      setIsGeneratingPDF(false);
      setOpen(false);
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:w-auto sm:px-3 sm:py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--accent-blue)] border border-[var(--border-subtle)] rounded-[var(--radius-small)] bg-[var(--surface)] hover:bg-[var(--surface-secondary)] transition-colors ios-press cursor-pointer"
        title="Import/Export Options"
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Database size={12} />
        <span className="hidden sm:inline sm:ml-1.5 font-semibold">Import/Export</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 bg-[var(--surface)] border border-[var(--border-subtle)] rounded-[var(--radius-large)] shadow-[var(--shadow-modal)] z-50 w-64 max-w-[calc(100vw-24px)] py-1" role="menu">
          <div className="px-3 py-1.5 text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">Export &amp; Backup</div>
          <button
            type="button"
            role="menuitem"
            onClick={handleExportCSV}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] transition-colors text-left cursor-pointer"
          >
            <FileSpreadsheet size={14} className="text-[var(--positive)]" />
            Full Export (CSV)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleExportPDF}
            disabled={isGeneratingPDF}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] transition-colors text-left disabled:opacity-50 cursor-pointer"
          >
            {isGeneratingPDF ? (
              <Loader2 size={14} className="animate-spin text-[var(--negative)]" />
            ) : (
              <FileText size={14} className="text-[var(--negative)]" />
            )}
            {isGeneratingPDF ? 'Generating...' : 'PDF Report (Print)'}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleExportJSON}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] transition-colors text-left cursor-pointer"
          >
            <Database size={14} className="text-[var(--accent-blue)]" />
            Full Backup (JSON)
          </button>

          <div className="border-t border-[var(--border-subtle)] my-1" />
          <div className="px-3 py-1.5 text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">Restore &amp; Import</div>
          <button
            type="button"
            role="menuitem"
            onClick={() => { onOpenRestore(); setOpen(false); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[var(--accent-blue)] hover:bg-[var(--accent-blue-soft)] transition-colors text-left cursor-pointer"
          >
            <ShieldCheck size={14} className="text-[var(--accent-blue)]" />
            Restore Backup (JSON with Preview)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => { onOpenImport(); setOpen(false); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[var(--accent-blue)] hover:bg-[var(--accent-blue-soft)] transition-colors text-left cursor-pointer"
          >
            <Upload size={14} className="text-[var(--accent-blue)]" />
            Import Zerodha / Groww / CAS
          </button>

          <div className="border-t border-[var(--border-subtle)] my-1" />
          <div className="px-3 py-1.5 text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">Export Specific</div>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              const { stocksToCSV } = await import('../../domains/portfolio/export/exportSerializers');
              downloadFile(stocksToCSV(portfolios), `stocks-export-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
              setOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] transition-colors text-left cursor-pointer"
          >
            <TrendingUp size={14} className="text-[var(--accent-blue)]" />
            Stocks Only (CSV)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              const { fdsToCSV } = await import('../../domains/portfolio/export/exportSerializers');
              downloadFile(fdsToCSV(portfolios), `fds-export-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
              setOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] transition-colors text-left cursor-pointer"
          >
            <Landmark size={14} className="text-[var(--accent-blue)]" />
            FDs Only (CSV)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              const { documentsToCSV } = await import('../../domains/portfolio/export/exportSerializers');
              downloadFile(documentsToCSV(portfolios), `documents-export-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
              setOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] transition-colors text-left cursor-pointer"
          >
            <FolderOpen size={14} className="text-[var(--text-tertiary)]" />
            Documents Only (CSV)
          </button>
        </div>
      )}
    </div>
  );
});

ExportDropdown.displayName = 'ExportDropdown';
