import React, { useState, useRef, Suspense } from 'react';
import { Portfolio } from '../types/portfolio';
import type { BackupValidationReport } from '../utils/backupValidation';
export type { ImportRow, ParseResult } from '../domains/portfolio/export/csvImportParser';
import type { ImportRow } from '../domains/portfolio/export/csvImportParser';
import { ExportDropdown } from './export/ExportDropdown';
import { useToastActions } from '../contexts/ToastContext';

const BackupRestoreModal = React.lazy(() =>
  import('./export/BackupRestoreModal').then((m) => ({ default: m.BackupRestoreModal }))
);
const CSVImportModal = React.lazy(() =>
  import('./export/CSVImportModal').then((m) => ({ default: m.CSVImportModal }))
);

export interface ExportPanelProps {
  portfolios: Portfolio[];
  onImportCSV: (rows: ImportRow[], portfolioName: string) => Promise<void>;
  portfolioOptions: { name: string; label: string }[];
}

export default React.memo(function ExportPanel({
  portfolios,
  onImportCSV,
  portfolioOptions,
}: ExportPanelProps) {
  const { addToast } = useToastActions();
  const [showImport, setShowImport] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [backupJSONText, setBackupJSONText] = useState('');
  const [validationReport, setValidationReport] = useState<BackupValidationReport | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);

  function handleRestoreJSONFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      addToast('Backup file is too large (exceeds 10MB limit).', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const text = reader.result as string;
        setBackupJSONText(text);
        const { validateBackupJSON } = await import('../utils/backupValidation');
        const report = validateBackupJSON(text, portfolios);
        setValidationReport(report);
        setShowRestoreModal(true);
      } catch {
        addToast('Failed to parse backup validation engine.', 'error');
      }
    };
    reader.onerror = () => {
      addToast('Failed to read backup file. Please try again.', 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <>
      <ExportDropdown
        portfolios={portfolios}
        onOpenRestore={() => jsonFileInputRef.current?.click()}
        onOpenImport={() => setShowImport(true)}
      />

      {/* Hidden JSON file input for backup restore */}
      <input
        ref={jsonFileInputRef}
        type="file"
        accept=".json"
        onChange={handleRestoreJSONFileSelect}
        className="hidden"
      />

      {/* Lazy-loaded Backup Restore & CSV Import Modals */}
      <Suspense fallback={null}>
        {showRestoreModal && (
          <BackupRestoreModal
            isOpen={showRestoreModal}
            onClose={() => setShowRestoreModal(false)}
            portfolios={portfolios}
            backupJSONText={backupJSONText}
            validationReport={validationReport}
            onValidationReportUpdate={setValidationReport}
          />
        )}

        {showImport && (
          <CSVImportModal
            isOpen={showImport}
            onClose={() => setShowImport(false)}
            portfolioOptions={portfolioOptions}
            onImportCSV={onImportCSV}
          />
        )}
      </Suspense>
    </>
  );
});
