const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  description: { type: String, required: true },
  amount: { type: Number, required: true },
  type: { type: String, enum: ['debit', 'credit'], required: true },
  category: { type: String, default: 'Other' },
  expenseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense', default: null },
}, { _id: true });

const statementSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    filename: { type: String, required: true },
    fileType: { type: String, enum: ['pdf', 'csv'], required: true },
    status: {
      type: String,
      enum: ['processing', 'completed', 'failed'],
      default: 'processing',
    },
    transactions: [transactionSchema],
    summary: {
      totalDebits: { type: Number, default: 0 },
      totalCredits: { type: Number, default: 0 },
      netAmount: { type: Number, default: 0 },
      transactionCount: { type: Number, default: 0 },
      debitCount: { type: Number, default: 0 },
      creditCount: { type: Number, default: 0 },
      periodFrom: { type: Date },
      periodTo: { type: Date },
      topCategories: [{ category: String, total: Number, count: Number }],
      largestDebit: { description: String, amount: Number, date: Date },
      recurringPayments: [{ description: String, amount: Number, frequency: String }],
    },
    insights: {
      overview: String,
      spendingPatterns: [String],
      savingsSuggestions: [String],
      alerts: [{ severity: String, message: String }],
      healthScore: Number,
    },
    expensesCreated: { type: Number, default: 0 },
    errorMessage: { type: String },
  },
  { timestamps: true }
);

statementSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Statement', statementSchema);
