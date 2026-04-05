const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { setBudget, getBudgets, deleteBudget, setMonthlyLimit } = require('../controllers/budgetController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.use(protect);

router.get('/', getBudgets);

router.post(
  '/',
  [
    body('category').isIn(['Food', 'Transport', 'Shopping', 'Entertainment', 'Health', 'Education', 'Utilities', 'Other']),
    body('limit').isFloat({ min: 0 }).withMessage('Limit must be a positive number'),
    body('month').matches(/^\d{4}-\d{2}$/).withMessage('Month must be in YYYY-MM format'),
  ],
  validate,
  setBudget
);

router.put('/monthly-limit', [body('limit').isFloat({ min: 0 })], validate, setMonthlyLimit);
router.delete('/:category/:month', deleteBudget);

module.exports = router;
