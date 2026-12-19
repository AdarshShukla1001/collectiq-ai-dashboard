import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, AlertCircle, ArrowLeft, FileSpreadsheet, Check } from 'lucide-react';
import { UploadZone, UploadProgress } from '@/components/ui/UploadZone';
import { byRow, readCsv } from '@/lib/csv';
import { postApi } from '@/lib/supabase';
import { formatRupees } from '@/lib/utils';
import { MAX_LOANS, readLoanRows, type LoanRow } from '../../api/_lib/loan-rows';

// Names each column may have in the file.
const COLUMNS = {
  name: ['name', 'borrower_name', 'customer_name', 'full_name', 'borrower', 'customer'],
  phone: ['phone', 'mobile', 'phone_number', 'mobile_number', 'contact_number', 'contact'],
  loan_account: ['loan_account', 'loan_id', 'account_number', 'loan_number', 'account_no', 'account_id', 'account'],
  overdue_amount: ['overdue_amount', 'due_amount', 'pending_amount', 'outstanding', 'amount', 'overdue', 'balance'],
  due_date: ['due_date', 'duedate', 'date_due', 'payment_date', 'expected_date', 'maturity_date', 'repayment_date', 'date'],
  language: ['language', 'preferred_language', 'lang'],
  bucket: ['bucket', 'dpd', 'days_past_due', 'ageing'],
};

export function UploadPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'upload' | 'preview' | 'creating'>('upload');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<LoanRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [campaignName, setCampaignName] = useState('');
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState(0);

  const handleFileAccepted = useCallback(async (file: File) => {
    setFileName(file.name);
    setStep('creating');
    setProgress(30);
    try {
      const csv = await readCsv(file, COLUMNS);
      const read = readLoanRows(csv.rows);
      const tooMany = read.rows.length > MAX_LOANS
        ? [`Only the first ${MAX_LOANS} loans can be added at a time. Split the file to add the rest`] : [];
      setColumnMapping(csv.columns);
      setRows(read.rows.slice(0, MAX_LOANS));
      setErrors(byRow([...tooMany, ...csv.errors, ...read.errors]));
      setCampaignName(`${file.name.replace(/\.csv$/i, '')} - ${new Date().toLocaleDateString('en-IN')}`);
      setStep('preview');
    } catch (error) {
      console.error('Could not read the file:', error);
      setErrors(['This file could not be read. Save it as CSV and try again']);
      setStep('upload');
    }
  }, []);

  const handleError = useCallback((message: string) => {
    setErrors([message]);
  }, []);

  const handleCreateCampaign = async () => {
    if (!campaignName.trim() || rows.length === 0) return;
    setStep('creating');
    setProgress(60);
    const result = await postApi('/api/loans', { action: 'upload', name: campaignName.trim(), rows });
    if (!result.success) {
      setErrors([result.error ?? 'The loans could not be saved. Please try again']);
      setStep('preview');
      return;
    }
    navigate(`/campaigns/${result.campaign_id}`);
  };

  const totalOverdue = rows.reduce((sum, row) => sum + (row.overdue_amount || 0), 0);
  const errorCount = errors.length;

  return (
    <div className="max-w-4xl mx-auto" style={{ color: '#E8EAF0' }}>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        {step === 'preview' && (
          <button
            aria-label="Choose another file"
            className="p-2 rounded-md transition-colors"
            style={{ backgroundColor: '#111318' }}
            onClick={() => {
              setStep('upload');
              setRows([]);
              setErrors([]);
              setFileName('');
            }}
          >
            <ArrowLeft className="w-4 h-4" style={{ color: '#8A8F9E' }} />
          </button>
        )}
        <div>
          <h1 className="text-[22px] font-bold" style={{ color: '#E8EAF0', fontFamily: "'DM Sans', sans-serif" }}>
            {step === 'upload' ? 'Upload loans' : 'Preview & Confirm'}
          </h1>
          <p className="text-[13px] mt-0.5" style={{ color: '#8A8F9E', fontFamily: "'DM Sans', sans-serif" }}>
            {step === 'upload'
              ? 'Add loans from a CSV file, with a campaign to call the borrowers'
              : `Found ${rows.length} accounts ready to import`}
          </p>
        </div>
      </div>

      {/* Upload Step */}
      {step === 'upload' && (
        <div className="space-y-6">
          <UploadZone onFileAccepted={handleFileAccepted} onError={handleError} />

          {errors.length > 0 && (
            <div
              className="rounded-lg p-4 flex items-start gap-3"
              style={{
                backgroundColor: 'rgba(255, 71, 87, 0.1)',
                border: '1px solid rgba(255, 71, 87, 0.2)',
              }}
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: '#FF4757' }} />
              <div>
                {errors.map((error, i) => (
                  <p key={i} className="text-[13px]" style={{ color: '#FF4757' }}>
                    {error}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* CSV Format Documentation */}
          <div
            className="rounded-lg p-5"
            style={{
              backgroundColor: '#111318',
              border: '1px solid #242830',
            }}
          >
            <h3
              className="text-[14px] font-semibold mb-3 flex items-center gap-2"
              style={{ color: '#E8EAF0', fontFamily: "'DM Sans', sans-serif" }}
            >
              <FileSpreadsheet className="w-4 h-4" style={{ color: '#00E5A0' }} />
              Expected CSV Format
            </h3>
            <p className="text-[12px] mb-3" style={{ color: '#8A8F9E', fontFamily: "'DM Sans', sans-serif" }}>
              Your CSV should include these columns. Column names are auto-detected.
            </p>
            <div className="rounded-md p-3 overflow-x-auto" style={{ backgroundColor: '#0A0B0D' }}>
              <pre
                className="text-[11px]"
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  color: '#8A8F9E',
                  lineHeight: 1.6,
                }}
              >
{`name,phone,loan_account,overdue_amount,due_date,language,bucket
Rajesh Kumar,9876543210,LN2024001,45000,2026-11-15,hindi,31-60
Priya Sharma,9123456789,LN2024002,18500,2026-11-10,english,0-30`}
              </pre>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              {[
                { field: 'name', desc: 'Borrower full name', required: true },
                { field: 'phone', desc: '10-digit mobile number', required: true },
                { field: 'loan_account', desc: 'Internal loan ID', required: true },
                { field: 'overdue_amount', desc: 'Amount in ₹', required: true },
                { field: 'due_date', desc: '2026-11-15 or 15/11/2026', required: true },
                { field: 'language', desc: 'hindi or english', required: false },
                { field: 'bucket', desc: '0-30, 31-60, 61-90, 90+', required: false },
              ].map((col) => (
                <div key={col.field} className="flex items-center gap-2">
                  <span
                    className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: '#1A1E26',
                      color: '#4D9EFF',
                      fontFamily: "'IBM Plex Mono', monospace",
                    }}
                  >
                    {col.field}
                  </span>
                  <span className="text-[11px]" style={{ color: '#7A8090' }}>
                    {col.desc}
                  </span>
                  {col.required && (
                    <span className="text-[9px]" style={{ color: '#FF4757' }}>*</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Processing */}
      {step === 'creating' && (
        <div className="space-y-4">
          <UploadProgress
            fileName={fileName}
            progress={progress}
            status={progress < 100 ? 'processing' : 'complete'}
          />
        </div>
      )}

      {/* Preview Step */}
      {step === 'preview' && (
        <div className="space-y-6">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg p-4" style={{ backgroundColor: '#111318', border: '1px solid #242830' }}>
              <p className="text-[11px] uppercase tracking-wider" style={{ color: '#7A8090' }}>Total Accounts</p>
              <p className="text-[22px] font-semibold mt-1" style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#E8EAF0' }}>
                {rows.length}
              </p>
            </div>
            <div className="rounded-lg p-4" style={{ backgroundColor: '#111318', border: '1px solid #242830' }}>
              <p className="text-[11px] uppercase tracking-wider" style={{ color: '#7A8090' }}>Total Overdue</p>
              <p className="text-[22px] font-semibold mt-1" style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#00E5A0' }}>
                {formatRupees(totalOverdue)}
              </p>
            </div>
            <div
              className="rounded-lg p-4"
              style={{
                backgroundColor: errorCount > 0 ? 'rgba(255, 71, 87, 0.05)' : '#111318',
                border: `1px solid ${errorCount > 0 ? 'rgba(255, 71, 87, 0.2)' : '#242830'}`,
              }}
            >
              <p className="text-[11px] uppercase tracking-wider" style={{ color: '#7A8090' }}>Errors</p>
              <p
                className="text-[22px] font-semibold mt-1"
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  color: errorCount > 0 ? '#FF4757' : '#00E5A0',
                }}
              >
                {errorCount}
              </p>
            </div>
          </div>

          {errorCount > 0 && (
            <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
              <p className="font-medium">These will not be added. Fix them in the file and upload it again, or go on without them.</p>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-muted-foreground">
                {errors.slice(0, 50).map((error) => <li key={error}>{error}</li>)}
                {errorCount > 50 && <li>And {errorCount - 50} more</li>}
              </ul>
            </div>
          )}

          {/* Column Mapping */}
          {Object.keys(columnMapping).length > 0 && (
            <div className="rounded-lg p-4" style={{ backgroundColor: '#111318', border: '1px solid #242830' }}>
              <h4 className="text-[13px] font-semibold mb-3" style={{ color: '#E8EAF0', fontFamily: "'DM Sans', sans-serif" }}>
                Detected Columns
              </h4>
              <div className="flex flex-wrap gap-2">
                {Object.entries(columnMapping).map(([field, header]) => (
                  <div key={field} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md" style={{ backgroundColor: '#1A1E26' }}>
                    <Check className="w-3 h-3" style={{ color: '#00E5A0' }} />
                    <span className="text-[11px] font-medium" style={{ color: '#8A8F9E', fontFamily: "'IBM Plex Mono', monospace" }}>
                      {field}
                    </span>
                    <span className="text-[11px]" style={{ color: '#7A8090' }}>→ {header}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Preview Table */}
          <div className="rounded-lg overflow-hidden" style={{ backgroundColor: '#111318', border: '1px solid #242830' }}>
            <div className="flex items-center justify-between px-5 py-3" style={{ borderBottom: '1px solid #242830' }}>
              <h4 className="text-[13px] font-semibold" style={{ color: '#E8EAF0', fontFamily: "'DM Sans', sans-serif" }}>
                Preview (first 5 rows)
              </h4>
              <span className="text-[11px]" style={{ color: '#7A8090' }}>Showing {Math.min(5, rows.length)} of {rows.length}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr style={{ backgroundColor: '#1A1E26' }}>
                    {['Name', 'Phone', 'Loan Account', 'Overdue', 'Due Date', 'Language', 'Bucket'].map((h) => (
                      <th
                        key={h}
                        className="text-left text-[11px] font-semibold uppercase tracking-wider px-4 py-2"
                        style={{ color: '#7A8090', fontFamily: "'DM Sans', sans-serif" }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 5).map((row, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #242830' }}>
                      <td className="px-4 py-2.5 text-[12px] font-medium" style={{ color: '#E8EAF0', fontFamily: "'DM Sans', sans-serif" }}>{row.name}</td>
                      <td className="px-4 py-2.5 text-[12px]" style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#8A8F9E' }}>{row.phone}</td>
                      <td className="px-4 py-2.5 text-[12px]" style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#8A8F9E' }}>{row.loan_account}</td>
                      <td className="px-4 py-2.5 text-[12px] font-medium" style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#00E5A0' }}>{formatRupees(row.overdue_amount)}</td>
                      <td className="px-4 py-2.5 text-[12px]" style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#8A8F9E' }}>{row.due_date}</td>
                      <td className="px-4 py-2.5 text-[12px] capitalize" style={{ color: '#8A8F9E' }}>{row.language}</td>
                      <td className="px-4 py-2.5 text-[12px]" style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#8A8F9E' }}>{row.bucket}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Campaign Name + Submit */}
          <div className="rounded-lg p-5" style={{ backgroundColor: '#111318', border: '1px solid #242830' }}>
            <label className="text-[13px] font-medium mb-2 block" style={{ color: '#E8EAF0', fontFamily: "'DM Sans', sans-serif" }}>
              Campaign Name
            </label>
            <input
              type="text"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-md text-[13px] mb-4 outline-none focus:ring-1"
              style={{
                backgroundColor: '#1A1E26',
                border: '1px solid #242830',
                color: '#E8EAF0',
                fontFamily: "'DM Sans', sans-serif",
              }}
              placeholder="Enter campaign name"
            />
            <button
              className="w-full py-2.5 rounded-md text-[13px] font-semibold flex items-center justify-center gap-2 transition-all hover:opacity-90"
              style={{
                backgroundColor: '#00E5A0',
                color: '#000',
                fontFamily: "'DM Sans', sans-serif",
              }}
              onClick={handleCreateCampaign}
              disabled={!campaignName.trim() || rows.length === 0}
            >
              <Upload className="w-4 h-4" />
              Add {rows.length} loans and create campaign
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
