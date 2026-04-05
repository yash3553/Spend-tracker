const Expense = require('../models/Expense');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const aiService = require('../services/aiService');

// @desc    Create expense
// @route   POST /api/expenses
const createExpense = async (req, res, next) => {
  try {
    const { amount, description, notes, date, isRecurring, recurringFrequency, tags } = req.body;
    let { category } = req.body;

    // Auto-categorize using AI if category not provided
    if (!category || category === 'Other') {
      try {
        category = await aiService.categorizeExpense(description);
      } catch {
        category = 'Other';
      }
    }

    const expense = await Expense.create({
      user: req.user._id,
      amount,
      category,
      description,
      notes,
      date: date || new Date(),
      aiCategorized: !req.body.category || req.body.category === 'Other',
      isRecurring: isRecurring || false,
      recurringFrequency: recurringFrequency || null,
      tags: tags || [],
    });

    // Check budget alert
    await checkBudgetAlert(req.user._id, category, expense.date);

    res.status(201).json(new ApiResponse(201, { expense }, 'Expense added successfully.'));
  } catch (error) {
    next(error);
  }
};

// @desc    Get all expenses (with filters)
// @route   GET /api/expenses
const getExpenses = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      category,
      startDate,
      endDate,
      minAmount,
      maxAmount,
      search,
      sortBy = 'date',
      sortOrder = 'desc',
    } = req.query;

    const query = { user: req.user._id };

    if (category) query.category = category;
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }
    if (minAmount || maxAmount) {
      query.amount = {};
      if (minAmount) query.amount.$gte = parseFloat(minAmount);
      if (maxAmount) query.amount.$lte = parseFloat(maxAmount);
    }
    if (search) {
      query.description = { $regex: search, $options: 'i' };
    }

    const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [expenses, total] = await Promise.all([
      Expense.find(query).sort(sort).skip(skip).limit(parseInt(limit)),
      Expense.countDocuments(query),
    ]);

    res.json(
      new ApiResponse(200, {
        expenses,
        pagination: {
          total,
          page: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
          limit: parseInt(limit),
        },
      })
    );
  } catch (error) {
    next(error);
  }
};

// @desc    Get single expense
// @route   GET /api/expenses/:id
const getExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findOne({ _id: req.params.id, user: req.user._id });
    if (!expense) return next(new ApiError(404, 'Expense not found.'));
    res.json(new ApiResponse(200, { expense }));
  } catch (error) {
    next(error);
  }
};

// @desc    Update expense
// @route   PUT /api/expenses/:id
const updateExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      req.body,
      { new: true, runValidators: true }
    );
    if (!expense) return next(new ApiError(404, 'Expense not found.'));
    res.json(new ApiResponse(200, { expense }, 'Expense updated.'));
  } catch (error) {
    next(error);
  }
};

// @desc    Delete expense
// @route   DELETE /api/expenses/:id
const deleteExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!expense) return next(new ApiError(404, 'Expense not found.'));
    res.json(new ApiResponse(200, {}, 'Expense deleted.'));
  } catch (error) {
    next(error);
  }
};

// @desc    Get dashboard statistics
// @route   GET /api/expenses/stats/dashboard
const getDashboardStats = async (req, res, next) => {
  try {
    const { month, trendMonths, trendStart, trendEnd } = req.query;
    const now = new Date();
    const targetMonth = month ? new Date(month + '-01') : new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
    const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0, 23, 59, 59);

    // Trend range: calendar picker (trendStart/trendEnd) takes priority over trendMonths dropdown
    let trendStartDate, trendEndDate;
    if (trendStart && trendEnd) {
      trendStartDate = new Date(trendStart + '-01');
      const te = new Date(trendEnd + '-01');
      trendEndDate = new Date(te.getFullYear(), te.getMonth() + 1, 0, 23, 59, 59);
    } else {
      const trendCount = Math.min(Math.max(parseInt(trendMonths) || 6, 1), 24);
      trendStartDate = new Date(targetMonth.getFullYear(), targetMonth.getMonth() - (trendCount - 1), 1);
      trendEndDate = endOfMonth;
    }

    // Monthly totals
    const [monthlyStats, categoryStats, dailyStats, monthlyTrendData] = await Promise.all([
      // Total for selected month
      Expense.aggregate([
        { $match: { user: req.user._id, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),

      // Category breakdown
      Expense.aggregate([
        { $match: { user: req.user._id, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),

      // Daily spending for selected month
      Expense.aggregate([
        { $match: { user: req.user._id, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Monthly trend — calendar or dropdown range
      Expense.aggregate([
        {
          $match: {
            user: req.user._id,
            date: { $gte: trendStartDate, $lte: trendEndDate },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
            total: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const user = await User.findById(req.user._id);
    const monthlyTotal = monthlyStats[0]?.total || 0;
    const budgetUsed = user.monthlyLimit > 0 ? (monthlyTotal / user.monthlyLimit) * 100 : 0;

    res.json(
      new ApiResponse(200, {
        currentMonth: {
          total: monthlyTotal,
          count: monthlyStats[0]?.count || 0,
          budget: user.monthlyLimit,
          budgetUsed: Math.round(budgetUsed),
          remaining: Math.max(0, user.monthlyLimit - monthlyTotal),
        },
        categoryBreakdown: categoryStats,
        dailySpending: dailyStats,
        monthlyTrend: monthlyTrendData,
      })
    );
  } catch (error) {
    next(error);
  }
};

// @desc    Get today / this-week / this-month quick stats
// @route   GET /api/expenses/stats/period
const getPeriodStats = async (req, res, next) => {
  try {
    const now = new Date();

    // ── Today boundaries ──────────────────────────────────────────────────────
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const todayEnd   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    // ── This week boundaries (Mon–Sun) ────────────────────────────────────────
    const dayOfWeek  = now.getDay(); // 0=Sun … 6=Sat
    const diffToMon  = (dayOfWeek === 0 ? -6 : 1 - dayOfWeek);
    const weekStart  = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon, 0, 0, 0);
    const weekEnd    = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6, 23, 59, 59);

    // ── This month boundaries ─────────────────────────────────────────────────
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const [todayByCategory, weekByDay, monthByDay] = await Promise.all([
      // Today: grouped by category → doughnut
      Expense.aggregate([
        { $match: { user: req.user._id, date: { $gte: todayStart, $lte: todayEnd } } },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),

      // This week: grouped by day-of-week
      Expense.aggregate([
        { $match: { user: req.user._id, date: { $gte: weekStart, $lte: weekEnd } } },
        {
          $group: {
            _id: {
              dayOfWeek: { $dayOfWeek: '$date' },   // 1=Sun … 7=Sat
              dateStr: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { '_id.dateStr': 1 } },
      ]),

      // This month: grouped by day
      Expense.aggregate([
        { $match: { user: req.user._id, date: { $gte: monthStart, $lte: monthEnd } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    // Map weekByDay to Mon-Sun labels
    const weekLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekMap = {};
    weekByDay.forEach((d) => {
      // $dayOfWeek: 1=Sun,2=Mon…7=Sat → convert to label
      const dow = d._id.dayOfWeek; // 1=Sun
      const label = DAY_NAMES[dow - 1];
      weekMap[label] = (weekMap[label] || 0) + d.total;
    });
    const weekData = weekLabels.map((day) => ({ day, Amount: weekMap[day] || 0 }));

    res.json(
      new ApiResponse(200, {
        today: {
          byCategory: todayByCategory,
          total: todayByCategory.reduce((s, c) => s + c.total, 0),
          date: todayStart.toISOString().split('T')[0],
        },
        thisWeek: {
          byDay: weekData,
          total: weekData.reduce((s, d) => s + d.Amount, 0),
          weekStart: weekStart.toISOString().split('T')[0],
          weekEnd: weekEnd.toISOString().split('T')[0],
        },
        thisMonth: {
          byDay: monthByDay.map((d) => ({ date: d._id.slice(8), Amount: d.total })),
          total: monthByDay.reduce((s, d) => s + d.total, 0),
          month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
        },
      })
    );
  } catch (error) {
    next(error);
  }
};

// Helper: check budget alerts
const checkBudgetAlert = async (userId, category, date) => {
  const user = await User.findById(userId);
  if (!user) return;

  const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59);

  const categoryBudget = user.budgets.find(
    (b) => b.category === category && b.month === monthKey
  );

  if (categoryBudget) {
    const result = await Expense.aggregate([
      { $match: { user: userId, category, date: { $gte: startOfMonth, $lte: endOfMonth } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    const spent = result[0]?.total || 0;
    // Alert stored in DB or sent via websocket in production
    if (spent > categoryBudget.limit) {
      // In production: emit socket event or push notification
      console.log(`Budget alert: ${category} budget exceeded for ${monthKey}`);
    }
  }
};

module.exports = { createExpense, getExpenses, getExpense, updateExpense, deleteExpense, getDashboardStats, getPeriodStats };
