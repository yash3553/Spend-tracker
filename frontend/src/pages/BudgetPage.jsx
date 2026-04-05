import React, { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { budgetsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const CATEGORIES = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Health', 'Education', 'Utilities', 'Other'];
const CATEGORY_ICONS = { Food: '🍔', Transport: '🚗', Shopping: '🛍️', Entertainment: '🎭', Health: '🏥', Education: '📚', Utilities: '⚡', Other: '📦' };

export default function BudgetPage() {
  const { user, updateUser } = useAuth();
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [monthlyLimitInput, setMonthlyLimitInput] = useState(user?.monthlyLimit || '');
  const [savingLimit, setSavingLimit] = useState(false);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm();

  const fetchBudgets = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await budgetsAPI.getAll(selectedMonth);
      setBudgets(data.data.budgets);
    } catch {
      toast.error('Failed to load budgets');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => { fetchBudgets(); }, [fetchBudgets]);

  const onSetBudget = async (formData) => {
    try {
      await budgetsAPI.set({ ...formData, limit: parseFloat(formData.limit), month: selectedMonth });
      toast.success(`Budget set for ${formData.category}`);
      reset();
      fetchBudgets();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to set budget');
    }
  };

  const onDeleteBudget = async (category) => {
    if (!window.confirm(`Delete ${category} budget?`)) return;
    try {
      await budgetsAPI.delete(category, selectedMonth);
      toast.success('Budget deleted');
      fetchBudgets();
    } catch {
      toast.error('Failed to delete budget');
    }
  };

  const saveMonthlyLimit = async () => {
    setSavingLimit(true);
    try {
      const { data } = await budgetsAPI.setMonthlyLimit(parseFloat(monthlyLimitInput) || 0);
      updateUser({ ...user, monthlyLimit: data.data.monthlyLimit });
      toast.success('Monthly limit updated!');
    } catch {
      toast.error('Failed to update limit');
    } finally {
      setSavingLimit(false);
    }
  };

  const getBarColor = (pct) => {
    if (pct >= 100) return 'bg-red-500';
    if (pct >= 80) return 'bg-yellow-500';
    return 'bg-green-500';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Budget Tracker</h1>
        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="input w-auto text-sm"
        />
      </div>

      {/* Overall monthly limit */}
      <div className="card">
        <h3 className="text-base font-semibold mb-3">Overall Monthly Limit</h3>
        <div className="flex gap-3">
          <input
            type="number"
            min="0"
            step="0.01"
            value={monthlyLimitInput}
            onChange={(e) => setMonthlyLimitInput(e.target.value)}
            className="input w-52 text-sm"
            placeholder="0.00"
          />
          <button
            onClick={saveMonthlyLimit}
            disabled={savingLimit}
            className="btn-primary text-sm flex items-center gap-2"
          >
            {savingLimit && <LoadingSpinner size="sm" />}
            Save Limit
          </button>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Current: {user?.currency} {user?.monthlyLimit?.toFixed(2) || '0.00'} / month
        </p>
      </div>

      {/* Set category budget */}
      <div className="card">
        <h3 className="text-base font-semibold mb-4">Set Category Budget for {selectedMonth}</h3>
        <form onSubmit={handleSubmit(onSetBudget)} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="label">Category</label>
            <select className="input" {...register('category', { required: true })}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_ICONS[c]} {c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Budget Limit ({user?.currency})</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className={`input ${errors.limit ? 'border-red-400' : ''}`}
              placeholder="0.00"
              {...register('limit', { required: 'Limit required', min: 0.01 })}
            />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={isSubmitting} className="btn-primary text-sm w-full flex items-center justify-center gap-2">
              {isSubmitting && <LoadingSpinner size="sm" />}
              Set Budget
            </button>
          </div>
        </form>
      </div>

      {/* Budget status list */}
      {loading ? (
        <div className="flex justify-center py-8"><LoadingSpinner size="lg" /></div>
      ) : budgets.length === 0 ? (
        <div className="card text-center py-10 text-gray-400">
          <p className="text-4xl mb-3">🎯</p>
          <p className="font-medium">No budgets set for {selectedMonth}</p>
          <p className="text-sm mt-1">Add category budgets above to start tracking</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => (
            <div key={b.category} className={`card border-l-4 ${b.isExceeded ? 'border-red-400' : 'border-green-400'}`}>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{CATEGORY_ICONS[b.category]}</span>
                  <div>
                    <p className="font-semibold">{b.category}</p>
                    {b.isExceeded && (
                      <span className="badge bg-red-100 text-red-700">⚠ Exceeded</span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => onDeleteBudget(b.category)}
                  className="text-gray-400 hover:text-red-500 transition-colors text-lg"
                  title="Remove budget"
                >×</button>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Spent</span>
                  <span className={`font-medium ${b.isExceeded ? 'text-red-600' : 'text-gray-900'}`}>
                    {user?.currency} {b.spent.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Limit</span>
                  <span className="font-medium">{user?.currency} {b.limit.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Remaining</span>
                  <span className={`font-medium ${b.isExceeded ? 'text-red-600' : 'text-green-600'}`}>
                    {b.isExceeded ? '-' : ''}{user?.currency} {Math.abs(b.remaining).toFixed(2)}
                  </span>
                </div>

                <div className="w-full bg-gray-100 rounded-full h-2.5 mt-1">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-500 ${getBarColor(b.percentage)}`}
                    style={{ width: `${Math.min(b.percentage, 100)}%` }}
                  />
                </div>
                <p className="text-xs text-right text-gray-400">{b.percentage}% used</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
