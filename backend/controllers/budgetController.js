const User = require('../models/User');
const Expense = require('../models/Expense');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');

// @desc    Set/update category budget
// @route   POST /api/budgets
const setBudget = async (req, res, next) => {
  try {
    const { category, limit, month } = req.body;

    const user = await User.findById(req.user._id);
    const existingIdx = user.budgets.findIndex(
      (b) => b.category === category && b.month === month
    );

    if (existingIdx >= 0) {
      user.budgets[existingIdx].limit = limit;
    } else {
      user.budgets.push({ category, limit, month });
    }

    await user.save();
    res.json(new ApiResponse(200, { budgets: user.budgets }, 'Budget set successfully.'));
  } catch (error) {
    next(error);
  }
};

// @desc    Get all budgets with spending status
// @route   GET /api/budgets
const getBudgets = async (req, res, next) => {
  try {
    const { month } = req.query;
    const now = new Date();
    const targetMonth = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const user = await User.findById(req.user._id);
    const monthBudgets = user.budgets.filter((b) => b.month === targetMonth);

    const startDate = new Date(targetMonth + '-01');
    const endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0, 23, 59, 59);

    const spending = await Expense.aggregate([
      { $match: { user: req.user._id, date: { $gte: startDate, $lte: endDate } } },
      { $group: { _id: '$category', spent: { $sum: '$amount' } } },
    ]);

    const spendingMap = spending.reduce((acc, s) => {
      acc[s._id] = s.spent;
      return acc;
    }, {});

    const budgetsWithStatus = monthBudgets.map((b) => ({
      category: b.category,
      limit: b.limit,
      month: b.month,
      spent: spendingMap[b.category] || 0,
      remaining: Math.max(0, b.limit - (spendingMap[b.category] || 0)),
      percentage: b.limit > 0 ? Math.round(((spendingMap[b.category] || 0) / b.limit) * 100) : 0,
      isExceeded: (spendingMap[b.category] || 0) > b.limit,
    }));

    res.json(
      new ApiResponse(200, {
        budgets: budgetsWithStatus,
        monthlyLimit: user.monthlyLimit,
        month: targetMonth,
      })
    );
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a budget
// @route   DELETE /api/budgets/:category/:month
const deleteBudget = async (req, res, next) => {
  try {
    const { category, month } = req.params;
    const user = await User.findById(req.user._id);

    user.budgets = user.budgets.filter(
      (b) => !(b.category === category && b.month === month)
    );
    await user.save();

    res.json(new ApiResponse(200, {}, 'Budget deleted.'));
  } catch (error) {
    next(error);
  }
};

// @desc    Set overall monthly limit
// @route   PUT /api/budgets/monthly-limit
const setMonthlyLimit = async (req, res, next) => {
  try {
    const { limit } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { monthlyLimit: limit },
      { new: true }
    );
    res.json(new ApiResponse(200, { monthlyLimit: user.monthlyLimit }, 'Monthly limit updated.'));
  } catch (error) {
    next(error);
  }
};

module.exports = { setBudget, getBudgets, deleteBudget, setMonthlyLimit };
