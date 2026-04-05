import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList,
} from 'recharts';
import { statementsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

// ── Constants ─────────────────────────────────────────────────────────────────
const CATEGORY_COLORS = {
  Food: '#3b82f6', Transport: '#10b981', Shopping: '#f59e0b',
  Entertainment: '#8b5cf6', Health: '#ef4444', Education: '#06b6d4',
  Utilities: '#f97316', Other: '#6b7280',
};

// ── Bar top-label renderer — factory so currency symbol is always correct ─────
const makeBarTopLabel = (currency = 'USD') => {
  const sym = new Intl.NumberFormat('en-US', { style: 'currency', currency })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value ?? currency;

  return function BarTopLabel({ x, y, width, value }) {
    if (!value || value === 0) return null;
    const label = value >= 1000 ? `${sym}${(value / 1000).toFixed(1)}k` : `${sym}${Number(value).toFixed(0)}`;
    return (
      <text x={x + width / 2} y={y - 4} fill="#374151" fontSize={9} fontWeight={600} textAnchor="middle">
        {label}
      </text>
    );
  };
};

const SEVERITY_STYLE = {
  high:   'border-red-300 bg-red-50 text-red-800',
  medium: 'border-orange-300 bg-orange-50 text-orange-800',
  low:    'border-yellow-200 bg-yellow-50 text-yellow-800',
};
const SEVERITY_ICON = { high: '🚨', medium: '⚠️', low: '💡' };

const formatCurrency = (val, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(val ?? 0);

const fmtDate = (d) => d ? format(new Date(d), 'MMM d, yyyy') : '—';

// ── Drag-and-drop upload zone ─────────────────────────────────────────────────
function UploadZone({ onFile, uploading, progress }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => !uploading && inputRef.current?.click()}
      className={`relative border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all
        ${dragging ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-primary-400 hover:bg-gray-50'}
        ${uploading ? 'cursor-not-allowed opacity-75' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.csv,.txt"
        className="hidden"
        onChange={(e) => e.target.files[0] && onFile(e.target.files[0])}
        disabled={uploading}
      />

      {uploading ? (
        <div className="space-y-4">
          <div className="text-5xl animate-bounce">🔍</div>
          <p className="font-semibold text-gray-700">Parsing your statement with AI...</p>
          <p className="text-sm text-gray-400">This may take up to 30 seconds</p>
          {progress > 0 && progress < 100 && (
            <div className="w-full max-w-xs mx-auto">
              <div className="w-full bg-gray-100 rounded-full h-2">
                <div
                  className="h-2 rounded-full bg-primary-500 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-gray-400 mt-1">{progress}% uploaded</p>
            </div>
          )}
          <div className="flex justify-center mt-2"><LoadingSpinner size="md" /></div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-5xl">📄</div>
          <p className="text-lg font-semibold text-gray-700">
            Drop your bank statement here
          </p>
          <p className="text-sm text-gray-400">
            Supports <strong>PDF</strong> and <strong>CSV</strong> — up to 15 MB
          </p>
          <button className="btn-primary text-sm mt-2 pointer-events-none">
            Browse File
          </button>
          <p className="text-xs text-gray-400 mt-2">
            Transactions are automatically imported as expenses and all charts update.
          </p>
        </div>
      )}
    </div>
  );
}

// ── Statement insights panel ──────────────────────────────────────────────────
function StatementInsights({ statement, currency, onClose }) {
  const { summary, insights, transactions } = statement;
  const [tab, setTab] = useState('overview');

  // Build label renderer with correct currency symbol
  const BarTopLabel = makeBarTopLabel(currency);
  const sym = new Intl.NumberFormat('en-US', { style: 'currency', currency })
    .formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;

  const pieData = summary.topCategories?.map((c) => ({
    name: c.category, value: c.total, color: CATEGORY_COLORS[c.category],
  })) || [];

  const txBarData = (() => {
    const map = {};
    (transactions || [])
      .filter((t) => t.type === 'debit')
      .forEach((t) => {
        const day = format(new Date(t.date), 'MMM d');
        map[day] = (map[day] || 0) + t.amount;
      });
    return Object.entries(map)
      .sort((a, b) => new Date(a[0]) - new Date(b[0]))
      .map(([date, Amount]) => ({ date, Amount }));
  })();

  const tabs = [
    { id: 'overview',     label: '📊 Overview'     },
    { id: 'charts',       label: '📈 Charts'        },
    { id: 'transactions', label: '💳 Transactions'  },
    { id: 'insights',     label: '🤖 AI Insights'   },
  ];

  return (
    <div className="card border-l-4 border-primary-500 animate-slide-up">
      {/* Header */}
      <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            📄 {statement.filename}
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {fmtDate(summary.periodFrom)} → {fmtDate(summary.periodTo)}
            &nbsp;·&nbsp;
            {statement.expensesCreated} expenses imported
          </p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
      </div>

      {/* Summary stat row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          { label: 'Total Spent',    value: formatCurrency(summary.totalDebits,  currency), color: 'text-red-600'   },
          { label: 'Total Received', value: formatCurrency(summary.totalCredits, currency), color: 'text-green-600' },
          { label: 'Net',            value: formatCurrency(summary.netAmount,    currency), color: summary.netAmount >= 0 ? 'text-green-600' : 'text-red-600' },
          { label: 'Transactions',   value: summary.transactionCount, color: 'text-blue-600' },
        ].map((s) => (
          <div key={s.label} className="bg-gray-50 rounded-xl p-3 text-center">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className={`text-lg font-bold mt-0.5 ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Health score */}
      {insights?.healthScore != null && (
        <div className="flex items-center gap-4 mb-5 p-3 bg-gray-50 rounded-xl">
          <div className="text-center flex-shrink-0">
            <div className={`text-3xl font-bold ${
              insights.healthScore >= 70 ? 'text-green-600'
              : insights.healthScore >= 40 ? 'text-yellow-600'
              : 'text-red-600'
            }`}>{insights.healthScore}</div>
            <div className="text-xs text-gray-400">/ 100</div>
          </div>
          <div className="flex-1">
            <p className="text-xs font-medium text-gray-600 mb-1">Financial Health Score</p>
            <div className="w-full bg-gray-200 rounded-full h-2.5">
              <div
                className={`h-2.5 rounded-full ${
                  insights.healthScore >= 70 ? 'bg-green-500'
                  : insights.healthScore >= 40 ? 'bg-yellow-500'
                  : 'bg-red-500'
                }`}
                style={{ width: `${insights.healthScore}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-100 flex overflow-x-auto mb-5">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'border-b-2 border-primary-600 text-primary-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >{t.label}</button>
        ))}
      </div>

      {/* ── Overview tab ── */}
      {tab === 'overview' && (
        <div className="space-y-4">
          {insights?.overview && (
            <p className="text-sm text-gray-700 leading-relaxed bg-blue-50 p-4 rounded-xl">
              {insights.overview}
            </p>
          )}

          {summary.recurringPayments?.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">🔄 Recurring Payments</h4>
              <div className="space-y-2">
                {summary.recurringPayments.map((r, i) => (
                  <div key={i} className="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-2">
                    <span className="text-sm text-gray-700">{r.description}</span>
                    <div className="text-right">
                      <span className="text-sm font-semibold">{formatCurrency(r.amount, currency)}</span>
                      <span className="text-xs text-gray-400 ml-2">/ {r.frequency}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {summary.largestDebit?.amount > 0 && (
            <div className="flex items-center gap-3 p-3 border border-red-100 bg-red-50 rounded-xl">
              <span className="text-2xl">💸</span>
              <div>
                <p className="text-xs text-red-600 font-medium">Largest Single Expense</p>
                <p className="text-sm font-semibold">{summary.largestDebit.description}</p>
                <p className="text-sm text-red-700 font-bold">{formatCurrency(summary.largestDebit.amount, currency)}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Charts tab ── */}
      {tab === 'charts' && (
        <div className="space-y-6">
          {pieData.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">Spending by Category</h4>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" outerRadius={90} innerRadius={42}
                    dataKey="value" paddingAngle={3}>
                    {pieData.map((e) => <Cell key={e.name} fill={e.color} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                  <Legend formatter={(v) => <span className="text-xs">{v}</span>} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          {txBarData.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">Daily Spending During Statement Period</h4>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={txBarData} margin={{ top: 20, right: 5, left: 0, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} angle={-40} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                  <Bar dataKey="Amount" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                    <LabelList content={<BarTopLabel />} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Category breakdown bar */}
          {summary.topCategories?.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-900 mb-3">Category Breakdown</h4>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={summary.topCategories.map((c) => ({ name: c.category, Amount: c.total }))}
                  layout="vertical"
                  margin={{ top: 5, right: 55, left: 60, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={60} />
                  <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                  <Bar dataKey="Amount" radius={[0, 4, 4, 0]}>
                    {summary.topCategories.map((c) => (
                      <Cell key={c.category} fill={CATEGORY_COLORS[c.category]} />
                    ))}
                    <LabelList
                      dataKey="Amount"
                      position="right"
                      formatter={(v) => v >= 1000 ? `${sym}${(v/1000).toFixed(1)}k` : `${sym}${Number(v).toFixed(0)}`}
                      style={{ fontSize: 9, fontWeight: 600, fill: '#374151' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* ── Transactions tab ── */}
      {tab === 'transactions' && (
        <div>
          <p className="text-xs text-gray-400 mb-3">
            {transactions?.length} transactions · debit rows imported as expenses
          </p>
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  {['Date', 'Description', 'Category', 'Type', 'Amount'].map((h) => (
                    <th key={h} className="text-left px-3 py-2 text-xs font-medium text-gray-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {(transactions || []).map((t, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{fmtDate(t.date)}</td>
                    <td className="px-3 py-2 text-gray-900 max-w-[200px] truncate">{t.description}</td>
                    <td className="px-3 py-2">
                      <span className="badge bg-gray-100 text-gray-600 text-xs">{t.category}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`badge text-xs ${t.type === 'debit' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                        {t.type}
                      </span>
                    </td>
                    <td className={`px-3 py-2 font-semibold whitespace-nowrap ${t.type === 'debit' ? 'text-red-600' : 'text-green-600'}`}>
                      {t.type === 'debit' ? '-' : '+'}{formatCurrency(t.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── AI Insights tab ── */}
      {tab === 'insights' && (
        <div className="space-y-4">
          {insights?.alerts?.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-semibold text-gray-900">Alerts</h4>
              {insights.alerts.map((a, i) => (
                <div key={i} className={`border rounded-xl p-3 flex gap-3 ${SEVERITY_STYLE[a.severity] || SEVERITY_STYLE.low}`}>
                  <span>{SEVERITY_ICON[a.severity] || '💡'}</span>
                  <p className="text-sm">{a.message}</p>
                </div>
              ))}
            </div>
          )}

          {insights?.spendingPatterns?.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">Spending Patterns</h4>
              <ul className="space-y-2">
                {insights.spendingPatterns.map((p, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700 bg-blue-50 p-3 rounded-lg">
                    <span className="text-blue-500 mt-0.5">📌</span> {p}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {insights?.savingsSuggestions?.length > 0 && (
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">Savings Suggestions</h4>
              <ul className="space-y-2">
                {insights.savingsSuggestions.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700 bg-green-50 p-3 rounded-lg">
                    <span className="text-green-500 mt-0.5">✓</span> {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
export default function StatementsPage() {
  const { user } = useAuth();
  const currency = user?.currency || 'USD';

  const [statements, setStatements]       = useState([]);
  const [listLoading, setListLoading]     = useState(true);
  const [uploading, setUploading]         = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [activeStatement, setActiveStatement] = useState(null); // full statement with transactions

  const fetchStatements = useCallback(async () => {
    setListLoading(true);
    try {
      const { data } = await statementsAPI.getAll();
      setStatements(data.data.statements);
    } catch {
      toast.error('Failed to load statements');
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => { fetchStatements(); }, [fetchStatements]);

  const handleFile = async (file) => {
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'csv', 'txt'].includes(ext)) {
      toast.error('Only PDF and CSV files are supported.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error('File too large. Maximum size is 15 MB.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    const formData = new FormData();
    formData.append('statement', file);

    try {
      const { data } = await statementsAPI.upload(formData, (e) => {
        if (e.total) setUploadProgress(Math.round((e.loaded / e.total) * 100));
      });
      toast.success(data.message || 'Statement imported successfully!');
      fetchStatements();
      // Auto-open the newly uploaded statement
      setActiveStatement(data.data.statement);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleViewStatement = async (id) => {
    try {
      const { data } = await statementsAPI.getOne(id);
      setActiveStatement(data.data.statement);
      setTimeout(() => {
        document.getElementById('statement-insights')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch {
      toast.error('Failed to load statement details');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this statement and all its imported expenses?')) return;
    try {
      await statementsAPI.delete(id);
      toast.success('Statement deleted');
      if (activeStatement?._id === id) setActiveStatement(null);
      fetchStatements();
    } catch {
      toast.error('Failed to delete statement');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Bank Statements</h1>
        <p className="text-sm text-gray-500 mt-1">
          Upload PDF or CSV statements — AI parses transactions, imports them as expenses, and updates all charts.
        </p>
      </div>

      {/* Upload zone */}
      <UploadZone onFile={handleFile} uploading={uploading} progress={uploadProgress} />

      {/* Active statement insights */}
      {activeStatement && (
        <div id="statement-insights">
          <StatementInsights
            statement={activeStatement}
            currency={currency}
            onClose={() => setActiveStatement(null)}
          />
        </div>
      )}

      {/* Statement history */}
      <div className="card">
        <h3 className="text-base font-semibold text-gray-900 mb-4">Upload History</h3>

        {listLoading ? (
          <div className="flex justify-center py-8"><LoadingSpinner size="md" /></div>
        ) : statements.length === 0 ? (
          <div className="text-center py-10 text-gray-400">
            <p className="text-4xl mb-2">📭</p>
            <p className="font-medium">No statements uploaded yet</p>
            <p className="text-sm mt-1">Upload your first bank statement above</p>
          </div>
        ) : (
          <div className="space-y-3">
            {statements.map((s) => (
              <div
                key={s._id}
                className={`flex items-center justify-between gap-4 p-4 rounded-xl border transition-all ${
                  activeStatement?._id === s._id
                    ? 'border-primary-300 bg-primary-50'
                    : 'border-gray-100 hover:border-gray-200 bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl flex-shrink-0">
                    {s.fileType === 'pdf' ? '📕' : '📗'}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{s.filename}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Uploaded {fmtDate(s.createdAt)}
                      &nbsp;·&nbsp;
                      {s.expensesCreated ?? 0} expenses
                      {s.summary?.totalDebits > 0 && (
                        <>&nbsp;·&nbsp;{formatCurrency(s.summary.totalDebits, currency)} spent</>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {s.status === 'processing' && (
                    <span className="badge bg-yellow-100 text-yellow-700">Processing...</span>
                  )}
                  {s.status === 'failed' && (
                    <span className="badge bg-red-100 text-red-700">Failed</span>
                  )}
                  {s.status === 'completed' && (
                    <span className="badge bg-green-100 text-green-700">✓ Done</span>
                  )}
                  <button
                    onClick={() => handleViewStatement(s._id)}
                    className="btn-secondary text-xs py-1.5"
                    disabled={s.status !== 'completed'}
                  >
                    View
                  </button>
                  <button
                    onClick={() => handleDelete(s._id)}
                    className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 hover:text-red-600 transition-colors"
                    title="Delete statement"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Info card */}
      <div className="card bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-100">
        <h4 className="font-semibold text-blue-900 mb-2">ℹ️ How it works</h4>
        <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
          <li>Upload your bank statement (PDF export or CSV download from your bank)</li>
          <li>Claude AI reads and extracts all transactions automatically</li>
          <li>Debit (outgoing) transactions are saved as expenses in your tracker</li>
          <li>All dashboard charts, budgets, and AI insights update immediately</li>
          <li>View the statement breakdown: category charts, daily spend, patterns & alerts</li>
        </ol>
      </div>
    </div>
  );
}
