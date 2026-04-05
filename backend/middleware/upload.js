const multer = require('multer');
const ApiError = require('../utils/ApiError');

// Store in memory — we only need the buffer to parse, not save to disk
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowed = [
    'application/pdf',
    'text/csv',
    'text/plain',
    'application/vnd.ms-excel',
    'application/octet-stream', // some CSVs arrive as this
  ];
  const ext = file.originalname.split('.').pop().toLowerCase();
  if (allowed.includes(file.mimetype) || ['csv', 'pdf', 'txt'].includes(ext)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Only PDF and CSV files are accepted.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
});

module.exports = upload;
