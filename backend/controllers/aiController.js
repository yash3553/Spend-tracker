const Expense = require('../models/Expense');
const User = require('../models/User');
const aiService = require('../services/aiService');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');

// @desc    Generate AI insights for user spending
// @route   POST /api/ai/insights
const getInsights = async (req, res, next) => {
  try {
    const { month } = req.query;
    const now = new Date();
    const targetMonth = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const startDate = new Date(targetMonth + '-01');
    const endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0, 23, 59, 59);

    // Gather data for AI
    const [expenses, categoryBreakdown, monthlyTrend, user] = await Promise.all([
      Expense.find({ user: req.user._id, date: { $gte: startDate, $lte: endDate } })
        .sort({ date: -1 })
        .limit(50),

      Expense.aggregate([
        { $match: { user: req.user._id, date: { $gte: startDate, $lte: endDate } } },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),

      Expense.aggregate([
        {
          $match: {
            user: req.user._id,
            date: { $gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      User.findById(req.user._id),
    ]);

    if (expenses.length < 3) {
      return next(new ApiError(400, 'Add at least 3 expenses to generate AI insights.'));
    }

    // Build budget status
    const budgetsWithStatus = user.budgets
      .filter((b) => b.month === targetMonth)
      .map((b) => {
        const catSpend = categoryBreakdown.find((c) => c._id === b.category);
        const spent = catSpend?.total || 0;
        return { category: b.category, limit: b.limit, spent, isExceeded: spent > b.limit };
      });

    const result = await aiService.generateInsights(
      { expenses, categoryBreakdown, monthlyTrend, monthlyStats: {}, budgets: budgetsWithStatus },
      user
    );

    if (!result.success && !result.insights) {
      return next(new ApiError(503, result.error || 'AI service unavailable.'));
    }

    res.json(new ApiResponse(200, { insights: result.insights, month: targetMonth }));
  } catch (error) {
    next(error);
  }
};

// @desc    Auto-categorize a description
// @route   POST /api/ai/categorize
const categorize = async (req, res, next) => {
  try {
    const { description } = req.body;
    if (!description) return next(new ApiError(400, 'Description is required.'));

    const category = await aiService.categorizeExpense(description);
    res.json(new ApiResponse(200, { category }));
  } catch (error) {
    next(error);
  }
};

module.exports = { getInsights, categorize };
