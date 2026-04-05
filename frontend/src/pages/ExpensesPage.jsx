import React, { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { expensesAPI, aiAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const CATEGORIES = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Health', 'Education', 'Utilities', 'Other'];
const CATEGORY_ICONS = { Food: '🍔', Transport: '🚗', Shopping: '🛍️', Entertainment: '🎭', Health: '🏥', Education: '📚', Utilities: '⚡', Other: '📦' };

const formatCurrency = (val, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(val);

export default function ExpensesPage() {
  const { user } = useAuth();
  const [expenses, setExpenses] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [filters, setFilters] = useState({ category: '', search: '', page: 1 });
  const [submitting, setSubmitting] = useState(false);
  const [categorizing, setCategorizing] = useState(false);

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm({
    defaultValues: { date: format(new Date(), 'yyyy-MM-dd'), category: 'Other' },
  });

  const descriptionValue = watch('description');

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: filters.page, limit: 15, ...filters };
      const { data } = await expensesAPI.getAll(params);
      setExpenses(data.data.expenses);
      setPagination(data.data.pagination);
    } catch {
      toast.error('Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchExpenses(); }, [fetchExpenses]);

  const autoCategorize = async () => {
    if (!descriptionValue?.trim()) return;
    setCategorizing(true);
    try {
      const { data } = await aiAPI.categorize(descriptionValue);
      setValue('category', data.data.category);
      toast.success(`AI suggested: ${data.data.category}`);
    } catch {
      toast.error('AI categorization failed');
    } finally {
      setCategorizing(false);
    }
  };

  const onSubmit = async (formData) => {
    setSubmitting(true);
    try {
      if (editingExpense) {
        await expensesAPI.update(editingExpense._id, formData);
        toast.success('Expense updated!');
      } else {
        await expensesAPI.create(formData);
        toast.success('Expense added!');
      }
      reset({ date: format(new Date(), 'yyyy-MM-dd'), category: 'Other' });
      setEditingExpense(null);
      fetchExpenses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (expense) => {
    setEditingExpense(expense);
    setTimeout(() => {
      Object.entries({
        amount: expense.amount,
        description: expense.description,
        category: expense.category,
        notes: expense.notes || '',
        date: format(new Date(expense.date), 'yyyy-MM-dd'),
      }).forEach(([k, v]) => setValue(k, v));
    }, 0);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this expense?')) return;
    try {
      await expensesAPI.delete(id);
      toast.success('Expense deleted');
      fetchExpenses();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const handleCancel = () => {
    setEditingExpense(null);
    reset({ date: format(new Date(), 'yyyy-MM-dd'), category: 'Other' });
  };

  return (
    <div className="space-y-6">

      {/* ── Add / Edit Expense Form — always at top ── */}
      <div className="card border-l-4 border-primary-500">
        <h3 className="text-base font-semibold mb-4">
          {editingExpense ? '✏️ Edit Expense' : '➕ Add New Expense'}
        </h3>
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Amount */}
          <div>
            <label className="label">Amount ({user?.currency})</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              className={`input ${errors.amount ? 'border-red-400' : ''}`}
              placeholder="0.00"
              {...register('amount', { required: 'Amount required', min: { value: 0.01, message: 'Must be > 0' } })}
            />
            {errors.amount && <p className="text-xs text-red-500 mt-1">{errors.amount.message}</p>}
          </div>

          {/* Date */}
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              className={`input ${errors.date ? 'border-red-400' : ''}`}
              {...register('date', { required: 'Date required' })}
            />
          </div>

          {/* Description with AI categorize */}
          <div className="md:col-span-2">
            <label className="label">Description</label>
            <div className="flex gap-2">
              <input
                type="text"
                className={`input ${errors.description ? 'border-red-400' : ''}`}
                placeholder="e.g. Lunch at McDonald's"
                {...register('description', { required: 'Description required', maxLength: 200 })}
              />
              <button
                type="button"
                onClick={autoCategorize}
                disabled={categorizing || !descriptionValue}
                className="btn-secondary text-xs whitespace-nowrap flex items-center gap-1"
                title="Let AI suggest a category"
              >
                {categorizing ? <LoadingSpinner size="sm" /> : '🤖'} AI
              </button>
            </div>
            {errors.description && <p className="text-xs text-red-500 mt-1">{errors.description.message}</p>}
          </div>

          {/* Category */}
          <div>
            <label className="label">Category</label>
            <select className="input" {...register('category')}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_ICONS[c]} {c}</option>
              ))}
            </select>
          </div>

          {/* Notes */}
          <div>
            <label className="label">Notes (optional)</label>
            <input
              type="text"
              className="input"
              placeholder="Additional notes..."
              {...register('notes', { maxLength: 500 })}
            />
          </div>

          <div className="md:col-span-2 flex gap-3 justify-end">
            {/* Show Cancel only when editing — clears edit mode */}
            {editingExpense && (
              <button type="button" onClick={handleCancel} className="btn-secondary text-sm">
                Cancel Edit
              </button>
            )}
            <button type="submit" disabled={submitting} className="btn-primary text-sm flex items-center gap-2">
              {submitting && <LoadingSpinner size="sm" />}
              {editingExpense ? 'Update Expense' : 'Add Expense'}
            </button>
          </div>
        </form>
      </div>

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Expenses</h1>
          <p className="text-sm text-gray-500">{pagination.total} total transactions</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Search descriptions..."
          className="input w-52 text-sm"
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
        />
        <select
          className="input w-44 text-sm"
          value={filters.category}
          onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value, page: 1 }))}
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {(filters.search || filters.category) && (
          <button
            onClick={() => setFilters({ category: '', search: '', page: 1 })}
            className="btn-secondary text-xs"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Expense list */}
      {loading ? (
        <div className="flex justify-center py-12"><LoadingSpinner size="lg" /></div>
      ) : expenses.length === 0 ? (
        <div className="card text-center py-12 text-gray-400">
          <p className="text-4xl mb-3">📭</p>
          <p className="font-medium">No expenses found</p>
          <p className="text-sm mt-1">Start tracking by adding your first expense</p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {['Date', 'Description', 'Category', 'Amount', 'Notes', 'Actions'].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {expenses.map((exp) => (
                  <tr key={exp._id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                      {format(new Date(exp.date), 'MMM d, yyyy')}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900 max-w-[200px] truncate">
                      {exp.description}
                      {exp.aiCategorized && <span className="ml-1 text-xs text-purple-400" title="AI categorized">🤖</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="badge bg-gray-100 text-gray-700">
                        {CATEGORY_ICONS[exp.category]} {exp.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">
                      {formatCurrency(exp.amount, user?.currency)}
                    </td>
                    <td className="px-4 py-3 text-gray-400 max-w-[150px] truncate">{exp.notes || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleEdit(exp)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"
                          title="Edit"
                        >✏️</button>
                        <button
                          onClick={() => handleDelete(exp._id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 transition-colors"
                          title="Delete"
                        >🗑️</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
              <p className="text-xs text-gray-500">
                Showing {((pagination.page - 1) * 15) + 1}–{Math.min(pagination.page * 15, pagination.total)} of {pagination.total}
              </p>
              <div className="flex gap-1">
                {Array.from({ length: pagination.pages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    onClick={() => setFilters((f) => ({ ...f, page: p }))}
                    className={`w-8 h-8 rounded-lg text-sm ${p === pagination.page ? 'bg-primary-600 text-white' : 'hover:bg-gray-100 text-gray-600'}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
