const Anthropic = require('@anthropic-ai/sdk');
const logger = require('../utils/logger');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = 'claude-sonnet-4-6';

// ─── Extract text from PDF buffer ────────────────────────────────────────────
const extractPdfText = async (buffer) => {
  const pdfParse = require('pdf-parse');
  const data = await pdfParse(buffer);
  return data.text;
};

// ─── Extract text from CSV buffer ─────────────────────────────────────────────
const extractCsvText = (buffer) => {
  return buffer.toString('utf-8');
};

// ─── Extract raw text from uploaded file ──────────────────────────────────────
const extractText = async (buffer, fileType) => {
  if (fileType === 'pdf') {
    return extractPdfText(buffer);
  }
  return extractCsvText(buffer);
};

// ─── Parse statement text with Claude AI ──────────────────────────────────────
const parseWithAI = async (rawText, filename) => {
  // Truncate very large statements to fit context window (keep first ~12k chars)
  const truncated = rawText.length > 12000
    ? rawText.slice(0, 12000) + '\n... [truncated for processing]'
    : rawText;

  const prompt = `You are an expert bank statement parser. Analyze the following bank statement and extract all transaction data.

BANK STATEMENT CONTENT:
"""
${truncated}
"""

Return a JSON object with EXACTLY this structure (no markdown, no extra text):
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "merchant or payee name",
      "amount": 123.45,
      "type": "debit",
      "category": "Food"
    }
  ],
  "summary": {
    "totalDebits": 0,
    "totalCredits": 0,
    "netAmount": 0,
    "periodFrom": "YYYY-MM-DD",
    "periodTo": "YYYY-MM-DD",
    "largestDebit": { "description": "", "amount": 0, "date": "YYYY-MM-DD" },
    "recurringPayments": [
      { "description": "Netflix", "amount": 15.99, "frequency": "monthly" }
    ]
  },
  "insights": {
    "overview": "2-3 sentence overview of spending",
    "spendingPatterns": ["pattern 1", "pattern 2", "pattern 3"],
    "savingsSuggestions": ["suggestion 1", "suggestion 2"],
    "alerts": [
      { "severity": "high|medium|low", "message": "alert text" }
    ],
    "healthScore": 75
  }
}

Rules:
- type must be "debit" (money going out) or "credit" (money coming in)
- amount must always be a positive number
- category must be one of: Food, Transport, Shopping, Entertainment, Health, Education, Utilities, Other
- date must be in YYYY-MM-DD format
- If you cannot determine a field, use sensible defaults
- Only include actual financial transactions, skip balance rows, headers, or summaries
- healthScore is 1-100 (higher = better financial health)
- Return ONLY valid JSON`;

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: 4096,
    messages: [{ role: 'user', content: prompt }],
  });

  const responseText = message.content[0].text.trim();

  // Strip any accidental markdown code fences
  const cleaned = responseText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleaned);
};

// ─── Build top-categories summary from transactions ────────────────────────────
const buildTopCategories = (transactions) => {
  const map = {};
  transactions
    .filter((t) => t.type === 'debit')
    .forEach((t) => {
      if (!map[t.category]) map[t.category] = { total: 0, count: 0 };
      map[t.category].total += t.amount;
      map[t.category].count += 1;
    });
  return Object.entries(map)
    .map(([category, v]) => ({ category, total: Math.round(v.total * 100) / 100, count: v.count }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);
};

// ─── Main: parse a bank statement buffer ──────────────────────────────────────
const parseStatement = async (buffer, fileType, filename) => {
  // 1. Extract text
  const rawText = await extractText(buffer, fileType);

  if (!rawText || rawText.trim().length < 50) {
    throw new Error('Could not extract readable text from the file. Please ensure it is a valid bank statement.');
  }

  // 2. Parse with AI
  const parsed = await parseWithAI(rawText, filename);

  // 3. Normalise transactions
  const transactions = (parsed.transactions || []).map((t) => ({
    date: new Date(t.date),
    description: String(t.description || '').slice(0, 200),
    amount: Math.abs(parseFloat(t.amount) || 0),
    type: t.type === 'credit' ? 'credit' : 'debit',
    category: t.category || 'Other',
    expenseId: null,
  })).filter((t) => t.amount > 0 && !isNaN(t.date.getTime()));

  // 4. Build summary
  const debits  = transactions.filter((t) => t.type === 'debit');
  const credits = transactions.filter((t) => t.type === 'credit');
  const totalDebits  = debits.reduce((s, t) => s + t.amount, 0);
  const totalCredits = credits.reduce((s, t) => s + t.amount, 0);

  const dates = transactions.map((t) => t.date).sort((a, b) => a - b);

  const summary = {
    totalDebits:  Math.round(totalDebits  * 100) / 100,
    totalCredits: Math.round(totalCredits * 100) / 100,
    netAmount:    Math.round((totalCredits - totalDebits) * 100) / 100,
    transactionCount: transactions.length,
    debitCount:  debits.length,
    creditCount: credits.length,
    periodFrom: dates[0] || null,
    periodTo:   dates[dates.length - 1] || null,
    topCategories:    buildTopCategories(transactions),
    largestDebit:     parsed.summary?.largestDebit || null,
    recurringPayments: parsed.summary?.recurringPayments || [],
  };

  const insights = {
    overview:          parsed.insights?.overview || '',
    spendingPatterns:  parsed.insights?.spendingPatterns || [],
    savingsSuggestions: parsed.insights?.savingsSuggestions || [],
    alerts:            parsed.insights?.alerts || [],
    healthScore:       parsed.insights?.healthScore || 50,
  };

  return { transactions, summary, insights };
};

module.exports = { parseStatement };
