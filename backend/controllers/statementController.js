const Statement = require('../models/Statement');
const Expense   = require('../models/Expense');
const { parseStatement } = require('../services/statementParser');
const ApiError    = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const logger      = require('../utils/logger');

// ─── Helper: detect file type from mimetype / filename ────────────────────────
const detectFileType = (mimetype, originalname) => {
  const ext = originalname.split('.').pop().toLowerCase();
  if (mimetype === 'application/pdf' || ext === 'pdf') return 'pdf';
  return 'csv';
};

// @desc    Upload & parse bank statement
// @route   POST /api/statements/upload
const uploadStatement = async (req, res, next) => {
  if (!req.file) return next(new ApiError(400, 'No file uploaded.'));

  const fileType = detectFileType(req.file.mimetype, req.file.originalname);

  // Create a pending record immediately so the client gets a response fast
  const statement = await Statement.create({
    user:     req.user._id,
    filename: req.file.originalname,
    fileType,
    status:   'processing',
  });

  // Process asynchronously but await here (statements are typically < 30s)
  try {
    const { transactions, summary, insights } = await parseStatement(
      req.file.buffer,
      fileType,
      req.file.originalname
    );

    // Save debit transactions as Expenses so all charts update automatically
    let expensesCreated = 0;
    const debitTransactions = transactions.filter((t) => t.type === 'debit');

    const expenseDocs = await Expense.insertMany(
      debitTransactions.map((t) => ({
        user:         req.user._id,
        amount:       t.amount,
        category:     t.category,
        description:  t.description,
        date:         t.date,
        aiCategorized: true,
        notes:        `Imported from ${req.file.originalname}`,
      }))
    );
    expensesCreated = expenseDocs.length;

    // Link expense IDs back to statement transactions
    const enrichedTransactions = transactions.map((t, i) => {
      if (t.type === 'debit') {
        const idx = debitTransactions.indexOf(t);
        return { ...t, expenseId: expenseDocs[idx]?._id || null };
      }
      return t;
    });

    // Update statement record
    statement.transactions   = enrichedTransactions;
    statement.summary        = summary;
    statement.insights       = insights;
    statement.expensesCreated = expensesCreated;
    statement.status         = 'completed';
    await statement.save();

    logger.info(`Statement parsed: ${expensesCreated} expenses created for user ${req.user._id}`);

    res.status(201).json(
      new ApiResponse(201, { statement }, `Statement processed. ${expensesCreated} expenses imported.`)
    );
  } catch (error) {
    logger.error('Statement parsing failed:', error.message);
    statement.status       = 'failed';
    statement.errorMessage = error.message;
    await statement.save();
    return next(new ApiError(422, `Failed to parse statement: ${error.message}`));
  }
};

// @desc    List all statements for user
// @route   GET /api/statements
const getStatements = async (req, res, next) => {
  try {
    const statements = await Statement.find({ user: req.user._id })
      .select('-transactions') // exclude heavy transaction array in list view
      .sort({ createdAt: -1 })
      .limit(20);

    res.json(new ApiResponse(200, { statements }));
  } catch (error) {
    next(error);
  }
};

// @desc    Get single statement with full transaction list
// @route   GET /api/statements/:id
const getStatement = async (req, res, next) => {
  try {
    const statement = await Statement.findOne({
      _id:  req.params.id,
      user: req.user._id,
    });
    if (!statement) return next(new ApiError(404, 'Statement not found.'));
    res.json(new ApiResponse(200, { statement }));
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a statement and its imported expenses
// @route   DELETE /api/statements/:id
const deleteStatement = async (req, res, next) => {
  try {
    const statement = await Statement.findOne({
      _id:  req.params.id,
      user: req.user._id,
    });
    if (!statement) return next(new ApiError(404, 'Statement not found.'));

    // Remove linked expenses
    const expenseIds = statement.transactions
      .filter((t) => t.expenseId)
      .map((t) => t.expenseId);

    if (expenseIds.length) {
      await Expense.deleteMany({ _id: { $in: expenseIds } });
    }

    await statement.deleteOne();
    res.json(new ApiResponse(200, {}, 'Statement and imported expenses deleted.'));
  } catch (error) {
    next(error);
  }
};

module.exports = { uploadStatement, getStatements, getStatement, deleteStatement };
