const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { getInsights, categorize } = require('../controllers/aiController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

// Strict rate limit for AI endpoints (expensive API calls)
const aiRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: { success: false, message: 'Too many AI requests. Please wait before trying again.' },
});

router.use(protect);
router.use(aiRateLimit);

router.get('/insights', getInsights);
router.post(
  '/categorize',
  [body('description').trim().notEmpty().withMessage('Description is required')],
  validate,
  categorize
);

module.exports = router;
