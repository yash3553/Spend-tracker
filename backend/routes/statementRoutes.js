const express = require('express');
const router  = express.Router();
const { uploadStatement, getStatements, getStatement, deleteStatement } = require('../controllers/statementController');
const { protect }  = require('../middleware/auth');
const upload = require('../middleware/upload');
const rateLimit = require('express-rate-limit');

// Strict limit — AI parsing is expensive
const uploadLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: { success: false, message: 'Too many statement uploads. Please wait before trying again.' },
});

router.use(protect);

router.get('/',    getStatements);
router.get('/:id', getStatement);
router.delete('/:id', deleteStatement);
router.post('/upload', uploadLimit, upload.single('statement'), uploadStatement);

module.exports = router;
