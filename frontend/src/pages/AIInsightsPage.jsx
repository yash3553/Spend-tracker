import React, { useState } from 'react';
import { aiAPI } from '../services/api';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const DIFFICULTY_COLORS = { easy: 'bg-green-100 text-green-700', medium: 'bg-yellow-100 text-yellow-700', hard: 'bg-red-100 text-red-700' };
const SEVERITY_COLORS = { low: 'border-yellow-300 bg-yellow-50', medium: 'border-orange-300 bg-orange-50', high: 'border-red-300 bg-red-50' };
const SEVERITY_ICONS = { low: '⚠️', medium: '🔶', high: '🚨' };

export default function AIInsightsPage() {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [activeTab, setActiveTab] = useState('analysis');

  const generateInsights = async () => {
    setLoading(true);
    setInsights(null);
    try {
      const { data } = await aiAPI.getInsights(selectedMonth);
      setInsights(data.data.insights);
      toast.success('AI insights generated!');
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to generate insights';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'analysis', label: 'Analysis', icon: '📊' },
    { id: 'savings', label: 'Savings Tips', icon: '💰' },
    { id: 'alerts', label: 'Alerts', icon: '🚨' },
    { id: 'prediction', label: 'Prediction', icon: '🔮' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card bg-gradient-to-br from-purple-600 to-blue-600 text-white border-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">🤖 AI Spending Insights</h1>
            <p className="text-purple-200 text-sm mt-1">
              Powered by Claude AI — personalized financial analysis
            </p>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="input text-sm text-gray-900 w-auto"
              max={format(new Date(), 'yyyy-MM')}
            />
            <button
              onClick={generateInsights}
              disabled={loading}
              className="btn bg-white text-purple-700 hover:bg-purple-50 text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              {loading ? <LoadingSpinner size="sm" /> : '✨'}
              {loading ? 'Analyzing...' : 'Generate'}
            </button>
          </div>
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="card text-center py-16 animate-pulse">
          <div className="text-5xl mb-4">🤖</div>
          <h3 className="text-lg font-semibold text-gray-700">Claude AI is analyzing your finances...</h3>
          <p className="text-gray-400 text-sm mt-2">This may take a few seconds</p>
          <div className="flex justify-center mt-6"><LoadingSpinner size="lg" /></div>
        </div>
      )}

      {/* Empty state */}
      {!loading && !insights && (
        <div className="card text-center py-16">
          <div className="text-5xl mb-4">🧠</div>
          <h3 className="text-lg font-semibold text-gray-700">Ready to analyze your spending</h3>
          <p className="text-gray-400 text-sm mt-2 max-w-md mx-auto">
            Select a month and click "Generate" to get personalized AI-powered insights, savings suggestions, and spending predictions.
          </p>
          <button onClick={generateInsights} className="btn-primary mt-6 text-sm">
            ✨ Generate Insights
          </button>
        </div>
      )}

      {/* Insights result */}
      {!loading && insights && (
        <div className="space-y-6 animate-slide-up">
          {/* Spending score */}
          <div className="card">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Financial Health Score</h3>
                <p className="text-gray-500 text-sm mt-1">{insights.spendingAnalysis.scoreExplanation}</p>
              </div>
              <div className="text-center">
                <div
                  className={`text-4xl font-bold ${
                    insights.spendingAnalysis.spendingScore >= 70
                      ? 'text-green-600'
                      : insights.spendingAnalysis.spendingScore >= 40
                      ? 'text-yellow-600'
                      : 'text-red-600'
                  }`}
                >
                  {insights.spendingAnalysis.spendingScore}
                </div>
                <div className="text-xs text-gray-400 mt-1">/ 100</div>
              </div>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-3 mt-4">
              <div
                className={`h-3 rounded-full transition-all duration-700 ${
                  insights.spendingAnalysis.spendingScore >= 70
                    ? 'bg-green-500'
                    : insights.spendingAnalysis.spendingScore >= 40
                    ? 'bg-yellow-500'
                    : 'bg-red-500'
                }`}
                style={{ width: `${insights.spendingAnalysis.spendingScore}%` }}
              />
            </div>
          </div>

          {/* Quick wins */}
          {insights.quickWins?.length > 0 && (
            <div className="card border-l-4 border-green-400">
              <h3 className="text-base font-semibold mb-3">⚡ Quick Wins</h3>
              <ul className="space-y-2">
                {insights.quickWins.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <span className="text-green-500 mt-0.5 flex-shrink-0">✓</span>
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Tabs */}
          <div className="card p-0">
            <div className="border-b border-gray-100 flex overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
                    activeTab === tab.id
                      ? 'border-b-2 border-primary-600 text-primary-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.icon} {tab.label}
                  {tab.id === 'alerts' && insights.riskAlerts?.length > 0 && (
                    <span className="badge bg-red-100 text-red-600 ml-1">{insights.riskAlerts.length}</span>
                  )}
                </button>
              ))}
            </div>

            <div className="p-6">
              {/* Analysis tab */}
              {activeTab === 'analysis' && (
                <div className="space-y-4">
                  <p className="text-gray-700 leading-relaxed">{insights.spendingAnalysis.summary}</p>
                  <h4 className="font-semibold text-gray-900">Key Insights</h4>
                  <ul className="space-y-3">
                    {insights.spendingAnalysis.topInsights.map((insight, i) => (
                      <li key={i} className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                        <span className="text-blue-500 text-lg">💡</span>
                        <p className="text-sm text-gray-700">{insight}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Savings tab */}
              {activeTab === 'savings' && (
                <div className="space-y-4">
                  {insights.savingsSuggestions?.length === 0 ? (
                    <p className="text-gray-400 text-center py-8">No savings suggestions available. Keep spending data coming!</p>
                  ) : (
                    insights.savingsSuggestions.map((s, i) => (
                      <div key={i} className="border border-gray-100 rounded-xl p-4 hover:border-green-200 transition-colors">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <h4 className="font-semibold text-gray-900">{s.title}</h4>
                          <div className="flex items-center gap-2">
                            <span className={`badge ${DIFFICULTY_COLORS[s.difficulty]}`}>{s.difficulty}</span>
                            {s.potentialSavings > 0 && (
                              <span className="badge bg-green-100 text-green-700">
                                Save ~${s.potentialSavings}/mo
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-sm text-gray-600 mt-2">{s.description}</p>
                        {s.category && (
                          <p className="text-xs text-gray-400 mt-2">Category: {s.category}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Alerts tab */}
              {activeTab === 'alerts' && (
                <div className="space-y-3">
                  {insights.riskAlerts?.length === 0 ? (
                    <div className="text-center py-8">
                      <p className="text-4xl mb-2">✅</p>
                      <p className="text-gray-500">No risk alerts. Your finances look healthy!</p>
                    </div>
                  ) : (
                    insights.riskAlerts.map((alert, i) => (
                      <div key={i} className={`border rounded-xl p-4 ${SEVERITY_COLORS[alert.severity]}`}>
                        <div className="flex items-start gap-3">
                          <span className="text-xl">{SEVERITY_ICONS[alert.severity]}</span>
                          <div>
                            <p className="font-medium text-gray-900 text-sm">{alert.message}</p>
                            <p className="text-xs text-gray-500 mt-1">
                              {alert.type.replace(/_/g, ' ')} · {alert.category}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Prediction tab */}
              {activeTab === 'prediction' && insights.nextMonthPrediction && (
                <div className="space-y-4">
                  <div className="text-center p-6 bg-purple-50 rounded-xl">
                    <p className="text-sm text-purple-600 font-medium">Predicted Next Month Spending</p>
                    <p className="text-4xl font-bold text-purple-700 mt-2">
                      ${insights.nextMonthPrediction.estimatedTotal?.toFixed(2)}
                    </p>
                    <span className={`badge mt-2 ${
                      insights.nextMonthPrediction.confidence === 'high' ? 'bg-green-100 text-green-700' :
                      insights.nextMonthPrediction.confidence === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {insights.nextMonthPrediction.confidence} confidence
                    </span>
                  </div>
                  <p className="text-sm text-gray-600">{insights.nextMonthPrediction.explanation}</p>
                  {insights.nextMonthPrediction.breakdown && Object.keys(insights.nextMonthPrediction.breakdown).length > 0 && (
                    <>
                      <h4 className="font-semibold">Predicted Breakdown</h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {Object.entries(insights.nextMonthPrediction.breakdown).map(([cat, amt]) => (
                          <div key={cat} className="p-3 bg-gray-50 rounded-lg text-center">
                            <p className="text-xs text-gray-500">{cat}</p>
                            <p className="font-semibold text-gray-900 mt-1">${Number(amt).toFixed(2)}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
