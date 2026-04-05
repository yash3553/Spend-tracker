import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, LabelList,
} from 'recharts';
import { expensesAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/ui/StatCard';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import toast from 'react-hot-toast';
import { format, startOfMonth, subMonths } from 'date-fns';

// ── Constants ─────────────────────────────────────────────────────────────────
const CATEGORY_COLORS = {
  Food: '#3b82f6', Transport: '#10b981', Shopping: '#f59e0b',
  Entertainment: '#8b5cf6', Health: '#ef4444', Education: '#06b6d4',
  Utilities: '#f97316', Other: '#6b7280',
};

const TREND_PRESETS = [
  { label: 'Current Month',   value: 1 },
  { label: 'Last 2 Months',  value: 2 },
  { label: 'Last 3 Months',  value: 3 },
  { label: 'Last 6 Months',  value: 6 },
  { label: 'Last 12 Months', value: 12 },
  { label: 'Last 24 Months', value: 24 },
  { label: 'Custom Range',   value: 0 },  // 0 = use calendar pickers
];

const formatCurrency = (val, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(val ?? 0);

const todayKey = () => format(new Date(), 'yyyy-MM-dd');

// ── Bar top-label renderer — factory so currency is always correct ────────────
const makBarTopLabel = (currency = 'USD') => {
  const sym = new Intl.NumberFormat('en-US', { style: 'currency', currency })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value ?? currency;

  return function BarTopLabel({ x, y, width, value }) {
    if (!value || value === 0) return null;
    const label = value >= 1000
      ? `${sym}${(value / 1000).toFixed(1)}k`
      : `${sym}${Number(value).toFixed(0)}`;
    return (
      <text
        x={x + width / 2}
        y={y - 4}
        fill="#374151"
        fontSize={9}
        fontWeight={600}
        textAnchor="middle"
        dominantBaseline="auto"
      >
        {label}
      </text>
    );
  };
};

// ── Custom tooltip ────────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label, currency }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-900 text-white px-3 py-2 rounded-lg text-xs shadow-xl">
      <p className="font-medium mb-1">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color || '#60a5fa' }}>
          {p.name}: {formatCurrency(p.value, currency)}
        </p>
      ))}
    </div>
  );
};

// ── Doughnut label ────────────────────────────────────────────────────────────
const RADIAN = Math.PI / 180;
const DoughnutLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
  if (percent < 0.05) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600}>
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user } = useAuth();

  // ── Dashboard stats state ─────────────────────────────────────────────────
  const [stats, setStats]           = useState(null);
  const [loading, setLoading]       = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(() => format(new Date(), 'yyyy-MM'));

  // ── Trend range state ─────────────────────────────────────────────────────
  const [trendPreset, setTrendPreset]   = useState(6);          // matches TREND_PRESETS value
  const [trendStart, setTrendStart]     = useState('');         // YYYY-MM, used when preset=0
  const [trendEnd, setTrendEnd]         = useState('');         // YYYY-MM, used when preset=0
  const isCustomRange = trendPreset === 0;

  // ── Period stats state (today / week / month) ─────────────────────────────
  const [period, setPeriod]         = useState(null);
  const [periodLoading, setPeriodLoading] = useState(true);

  // Daily-chart auto-refresh: store the date the data was fetched
  const dailyDateRef = useRef(todayKey());

  // ── Fetch dashboard stats ─────────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const params = isCustomRange
        ? { month: selectedMonth, trendStart: trendStart || undefined, trendEnd: trendEnd || undefined }
        : { month: selectedMonth, trendMonths: trendPreset };
      const { data } = await expensesAPI.getDashboard(
        params.month, params.trendMonths, params.trendStart, params.trendEnd
      );
      setStats(data.data);
    } catch {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, trendPreset, trendStart, trendEnd, isCustomRange]);

  // ── Fetch period stats (today / week / month) ─────────────────────────────
  const fetchPeriod = useCallback(async () => {
    setPeriodLoading(true);
    try {
      const { data } = await expensesAPI.getPeriodStats();
      setPeriod(data.data);
      dailyDateRef.current = todayKey();
    } catch {
      // silently fail — period stats are supplementary
    } finally {
      setPeriodLoading(false);
    }
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);
  useEffect(() => { fetchPeriod(); }, [fetchPeriod]);

  // Auto-refresh period stats when the calendar day changes
  useEffect(() => {
    const interval = setInterval(() => {
      if (todayKey() !== dailyDateRef.current) {
        fetchPeriod();
      }
    }, 60_000); // check every minute
    return () => clearInterval(interval);
  }, [fetchPeriod]);

  // ── Derived data ──────────────────────────────────────────────────────────
  const { currentMonth, categoryBreakdown, monthlyTrend, dailySpending } = stats || {};
  const currency    = user?.currency || 'USD';
  const BarTopLabel = makBarTopLabel(currency);   // built with correct currency symbol
  const budgetPct   = currentMonth?.budgetUsed || 0;
  const budgetColor = budgetPct > 90 ? 'red' : budgetPct > 70 ? 'yellow' : 'green';

  const pieData = categoryBreakdown?.map((c) => ({
    name: c._id, value: c.total, color: CATEGORY_COLORS[c._id],
  })) || [];

  // Monthly trend bars — readable short labels
  const trendBarData = monthlyTrend?.map((m) => {
    const [y, mo] = m._id.split('-');
    const label = new Date(parseInt(y), parseInt(mo) - 1, 1)
      .toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    return { month: label, Total: m.total };
  }) || [];

  // Daily bar data for selected month
  const dailyBarData = dailySpending?.map((d) => ({
    date: d._id.slice(8), Amount: d.total,
  })) || [];

  // Period: today doughnut
  const todayPieData = period?.today?.byCategory?.map((c) => ({
    name: c._id, value: c.total, color: CATEGORY_COLORS[c._id],
  })) || [];

  const isLongRange = isCustomRange
    ? (trendStart && trendEnd && trendEnd > trendStart
        && (new Date(trendEnd + '-01') - new Date(trendStart + '-01')) / (1000 * 60 * 60 * 24 * 30) > 6)
    : trendPreset > 6;

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Overview</h1>
        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="input w-auto text-sm"
          max={format(new Date(), 'yyyy-MM')}
        />
      </div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Monthly Spending"
          value={formatCurrency(currentMonth?.total || 0, currency)}
          subtitle={`${currentMonth?.count || 0} transactions`}
          icon="💳" color="blue"
        />
        <StatCard
          title="Budget Remaining"
          value={currentMonth?.budget > 0 ? formatCurrency(currentMonth.remaining, currency) : 'Not set'}
          subtitle={currentMonth?.budget > 0 ? `${budgetPct}% used` : 'Set a budget limit'}
          icon="🎯" color={budgetColor}
        />
        <StatCard
          title="Top Category"
          value={categoryBreakdown?.[0]?._id || 'N/A'}
          subtitle={categoryBreakdown?.[0] ? formatCurrency(categoryBreakdown[0].total, currency) : ''}
          icon="📂" color="purple"
        />
        <StatCard
          title="Daily Average"
          value={formatCurrency((currentMonth?.total || 0) / 30, currency)}
          subtitle="Based on 30 days"
          icon="📅" color="yellow"
        />
      </div>

      {/* ── Monthly Budget Progress ── */}
      {currentMonth?.budget > 0 && (
        <div className="card">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-gray-700">Monthly Budget Progress</span>
            <span className={`text-sm font-bold ${budgetPct > 90 ? 'text-red-600' : 'text-gray-700'}`}>
              {formatCurrency(currentMonth.total, currency)} / {formatCurrency(currentMonth.budget, currency)}
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-3">
            <div
              className={`h-3 rounded-full transition-all duration-500 ${
                budgetPct > 90 ? 'bg-red-500' : budgetPct > 70 ? 'bg-yellow-500' : 'bg-green-500'
              }`}
              style={{ width: `${Math.min(budgetPct, 100)}%` }}
            />
          </div>
          {budgetPct > 90 && (
            <p className="text-xs text-red-600 mt-2 font-medium">
              ⚠ Warning: You've used {budgetPct}% of your monthly budget!
            </p>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          DAILY / WEEKLY / MONTHLY QUICK CHARTS
          Always shown below budget progress
      ════════════════════════════════════════════════════════════════════════ */}
      {periodLoading ? (
        <div className="flex justify-center py-6"><LoadingSpinner size="md" /></div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ── TODAY — Doughnut chart ── */}
          <div className="card">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-semibold text-gray-900">Today</h3>
              <span className="text-xs text-gray-400">
                {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </span>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              {todayPieData.length > 0
                ? `Total: ${formatCurrency(period.today.total, currency)}`
                : 'No spending recorded today'}
            </p>
            {todayPieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={210}>
                <PieChart>
                  <Pie
                    data={todayPieData}
                    cx="50%"
                    cy="50%"
                    outerRadius={78}
                    innerRadius={38}
                    dataKey="value"
                    paddingAngle={3}
                    labelLine={false}
                    label={DoughnutLabel}
                  >
                    {todayPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                  <Legend
                    iconSize={8}
                    formatter={(v) => <span className="text-xs">{v}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex flex-col items-center justify-center text-gray-300">
                <span className="text-4xl mb-2">🌅</span>
                <p className="text-sm">Start adding expenses!</p>
              </div>
            )}
          </div>

          {/* ── THIS WEEK — Bar chart ── */}
          <div className="card">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-semibold text-gray-900">This Week</h3>
              <span className="text-xs text-gray-400">Mon – Sun</span>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              Total: {formatCurrency(period?.thisWeek?.total || 0, currency)}
            </p>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart
                data={period?.thisWeek?.byDay || []}
                margin={{ top: 20, right: 5, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 10 }} width={45} />
                <Tooltip content={<CustomTooltip currency={currency} />} />
                <Bar dataKey="Amount" fill="#8b5cf6" radius={[4, 4, 0, 0]}>
                  <LabelList content={<BarTopLabel />} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* ── THIS MONTH — Bar chart ── */}
          <div className="card">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-semibold text-gray-900">This Month</h3>
              <span className="text-xs text-gray-400">
                {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              Total: {formatCurrency(period?.thisMonth?.total || 0, currency)}
            </p>
            {(period?.thisMonth?.byDay?.length || 0) > 0 ? (
              <ResponsiveContainer width="100%" height={210}>
                <BarChart
                  data={period.thisMonth.byDay}
                  margin={{ top: 20, right: 5, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10 }}
                    interval={Math.floor(period.thisMonth.byDay.length / 6)}
                  />
                  <YAxis tick={{ fontSize: 10 }} width={45} />
                  <Tooltip content={<CustomTooltip currency={currency} />} />
                  <Bar dataKey="Amount" fill="#f59e0b" radius={[4, 4, 0, 0]}>
                    <LabelList content={<BarTopLabel />} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex flex-col items-center justify-center text-gray-300">
                <span className="text-4xl mb-2">📆</span>
                <p className="text-sm">No expenses this month</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          CATEGORY PIE + MONTHLY TREND CHARTS
      ════════════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ── Spending by Category ── */}
        <div className="card">
          <h3 className="text-base font-semibold text-gray-900 mb-4">Spending by Category</h3>
          {pieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  innerRadius={45}
                  dataKey="value"
                  paddingAngle={3}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                <Legend formatter={(val) => <span className="text-xs">{val}</span>} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
              No expenses this month yet.{' '}
              <Link to="/expenses" className="ml-1 text-primary-600 hover:underline">Add one</Link>
            </div>
          )}
        </div>

        {/* ── Monthly Trend with calendar range picker ── */}
        <div className="card">
          <div className="flex flex-col gap-3 mb-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-base font-semibold text-gray-900">Monthly Trend</h3>
              {/* Preset dropdown */}
              <select
                value={trendPreset}
                onChange={(e) => setTrendPreset(Number(e.target.value))}
                className="input w-auto text-xs py-1.5"
              >
                {TREND_PRESETS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            {/* Calendar range pickers — only visible when "Custom Range" selected */}
            {isCustomRange && (
              <div className="flex items-center gap-2 flex-wrap p-3 bg-blue-50 rounded-lg border border-blue-100">
                <span className="text-xs text-blue-700 font-medium">From</span>
                <input
                  type="month"
                  value={trendStart}
                  max={trendEnd || format(new Date(), 'yyyy-MM')}
                  onChange={(e) => setTrendStart(e.target.value)}
                  className="input w-auto text-xs py-1"
                />
                <span className="text-xs text-blue-700 font-medium">To</span>
                <input
                  type="month"
                  value={trendEnd}
                  min={trendStart}
                  max={format(new Date(), 'yyyy-MM')}
                  onChange={(e) => setTrendEnd(e.target.value)}
                  className="input w-auto text-xs py-1"
                />
                {trendStart && trendEnd && (
                  <button
                    onClick={() => { setTrendStart(''); setTrendEnd(''); }}
                    className="text-xs text-blue-500 hover:text-blue-700 underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {trendBarData.length > 0 ? (
            <ResponsiveContainer width="100%" height={isCustomRange ? 220 : 260}>
              <BarChart data={trendBarData} margin={{ top: 20, right: 10, left: 0, bottom: isLongRange ? 30 : 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: isLongRange ? 9 : 11 }}
                  interval={0}
                  angle={isLongRange ? -40 : 0}
                  textAnchor={isLongRange ? 'end' : 'middle'}
                  height={isLongRange ? 50 : 30}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip currency={currency} />} />
                <Bar dataKey="Total" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                  <LabelList content={<BarTopLabel />} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-56 flex items-center justify-center text-gray-400 text-sm">
              {isCustomRange && (!trendStart || !trendEnd)
                ? 'Select a start and end month to view trend'
                : 'No trend data available yet.'}
            </div>
          )}
        </div>
      </div>

      {/* ── Daily Spending Bar (selected month) ── */}
      {dailyBarData.length > 0 && (
        <div className="card">
          <h3 className="text-base font-semibold text-gray-900 mb-4">
            Daily Spending —{' '}
            <span className="text-gray-500 font-normal">
              {new Date(selectedMonth + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </span>
          </h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={dailyBarData} margin={{ top: 20, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11 }}
                label={{ value: 'Day', position: 'insideBottom', offset: -2, fontSize: 11, fill: '#9ca3af' }}
                height={30}
              />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip currency={currency} />} />
              <Bar dataKey="Amount" fill="#10b981" radius={[4, 4, 0, 0]}>
                <LabelList content={<BarTopLabel />} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Quick actions ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { to: '/expenses', label: 'Add Expense',  icon: '➕', desc: 'Record a new transaction' },
          { to: '/budget',   label: 'Set Budget',   icon: '🎯', desc: 'Manage spending limits'  },
          { to: '/ai-insights', label: 'AI Insights', icon: '🤖', desc: 'Get personalized advice' },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="card hover:shadow-md transition-all hover:border-primary-200 border border-transparent flex items-center gap-4 group"
          >
            <div className="text-3xl">{item.icon}</div>
            <div>
              <p className="font-medium text-gray-900 group-hover:text-primary-600">{item.label}</p>
              <p className="text-xs text-gray-500">{item.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
