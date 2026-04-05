const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const {
  createExpense, getExpenses, getExpense, updateExpense, deleteExpense, getDashboardStats, getPeriodStats,
} = require('../controllers/expenseController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(protect);

const expenseValidation = [
  body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  body('description').trim().notEmpty().withMessage('Description is required').isLength({ max: 200 }),
  body('date').optional().isISO8601().withMessage('Invalid date format'),
];

router.get('/stats/dashboard', getDashboardStats);
router.get('/stats/period', getPeriodStats);
router.route('/').get(getExpenses).post(expenseValidation, validate, createExpense);
router.route('/:id').get(getExpense).put(updateExpense).delete(deleteExpense);

module.exports = router;
