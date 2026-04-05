const Anthropic = require('@anthropic-ai/sdk');
const logger = require('../utils/logger');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = 'claude-sonnet-4-6';

const CATEGORIES = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Health', 'Education', 'Utilities', 'Other'];

// ─── Auto-categorize a single expense ───────────────────────────────────────
const categorizeExpense = async (description) => {
  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 50,
      messages: [
        {
          role: 'user',
          content: `You are an expense categorization assistant. Given an expense description, return ONLY ONE of these exact categories (nothing else):
${CATEGORIES.join(', ')}

Expense description: "${description}"

Category:`,
        },
      ],
    });

    const result = message.content[0].text.trim();
    return CATEGORIES.includes(result) ? result : 'Other';
  } catch (error) {
    logger.error('AI categorization error:', error.message);
    return 'Other';
  }
};

// ─── Generate comprehensive AI spending insights ─────────────────────────────
const generateInsights = async (expenseData, userProfile) => {
  const { expenses, monthlyStats, categoryBreakdown, monthlyTrend, budgets } = expenseData;

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const topCategories = categoryBreakdown
    .slice(0, 5)
    .map((c) => `${c._id}: $${c.total.toFixed(2)}`)
    .join(', ');

  const trendData = monthlyTrend
    .map((m) => `${m._id}: $${m.total.toFixed(2)}`)
    .join(', ');

  const budgetAlerts = budgets
    .filter((b) => b.isExceeded)
    .map((b) => `${b.category} (limit: $${b.limit}, spent: $${b.spent.toFixed(2)})`)
    .join(', ');

  const recentExpenses = expenses
    .slice(0, 15)
    .map((e) => `- ${e.description}: $${e.amount} (${e.category}) on ${new Date(e.date).toLocaleDateString()}`)
    .join('\n');

  const prompt = `You are a personal finance AI advisor. Analyze this user's spending data and provide actionable insights.

USER PROFILE:
- Name: ${userProfile.name}
- Monthly Budget Limit: $${userProfile.monthlyLimit || 'Not set'}
- Currency: ${userProfile.currency}

SPENDING SUMMARY (Current month):
- Total Spent: $${totalExpenses.toFixed(2)}
- Number of Transactions: ${expenses.length}
- Top Categories: ${topCategories}

MONTHLY TREND (Last 6 months):
${trendData}

BUDGET ALERTS (Exceeded):
${budgetAlerts || 'None'}

RECENT TRANSACTIONS:
${recentExpenses}

Based on this data, provide a JSON response with this EXACT structure:
{
  "spendingAnalysis": {
    "summary": "2-3 sentence overview of spending habits",
    "topInsights": ["insight 1", "insight 2", "insight 3"],
    "spendingScore": <number 1-100, higher is better>,
    "scoreExplanation": "Brief explanation of the score"
  },
  "savingsSuggestions": [
    {
      "title": "Suggestion title",
      "description": "Detailed actionable advice",
      "potentialSavings": <estimated monthly savings in dollars>,
      "difficulty": "easy|medium|hard",
      "category": "relevant category"
    }
  ],
  "riskAlerts": [
    {
      "type": "budget_exceeded|high_spending|unusual_pattern",
      "severity": "low|medium|high",
      "message": "Alert message",
      "category": "affected category or 'overall'"
    }
  ],
  "nextMonthPrediction": {
    "estimatedTotal": <predicted total in dollars>,
    "confidence": "low|medium|high",
    "breakdown": {"category": estimated_amount},
    "explanation": "How the prediction was made"
  },
  "quickWins": ["actionable tip 1", "actionable tip 2", "actionable tip 3"]
}

Return ONLY valid JSON, no markdown, no extra text.`;

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    });

    const responseText = message.content[0].text.trim();
    const insights = JSON.parse(responseText);
    return { success: true, insights };
  } catch (error) {
    logger.error('AI insights generation error:', error.message);

    if (error instanceof SyntaxError) {
      return {
        success: false,
        error: 'AI returned invalid response. Please try again.',
        insights: getDefaultInsights(),
      };
    }
    throw error;
  }
};

// ─── Default insights fallback ────────────────────────────────────────────────
const getDefaultInsights = () => ({
  spendingAnalysis: {
    summary: 'Unable to analyze spending at this time. Please try again later.',
    topInsights: ['Track your expenses regularly', 'Set budget limits per category', 'Review monthly trends'],
    spendingScore: 50,
    scoreExplanation: 'Score unavailable',
  },
  savingsSuggestions: [],
  riskAlerts: [],
  nextMonthPrediction: {
    estimatedTotal: 0,
    confidence: 'low',
    breakdown: {},
    explanation: 'Insufficient data for prediction.',
  },
  quickWins: ['Add more expense descriptions for better AI analysis'],
});

module.exports = { categorizeExpense, generateInsights };
