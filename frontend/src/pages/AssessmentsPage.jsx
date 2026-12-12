import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';

export default function AssessmentsPage() {
  const { user, setNotice } = useAuth();
  const [tab, setTab] = useState('daily16'); // 'daily16' | 'wellness' | 'ai'
  const [dailyList, setDailyList] = useState([]);
  const [summary, setSummary] = useState(null);
  const [activeDay, setActiveDay] = useState(null);
  const [dailyAnswers, setDailyAnswers] = useState({});
  const [attemptFeedback, setAttemptFeedback] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);

  // Existing wellness & AI states
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [aiMessage, setAiMessage] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const requests = [api.get('/assessments/daily')];
      if (user.role === 'patient') {
        requests.push(api.get('/assessments/questions'), api.get('/assessments'));
      }
      if (user.role === 'admin') {
        requests.push(api.get('/assessments/daily/admin/results'));
      }
      const responses = await Promise.all(requests);
      setDailyList(responses[0].data.assessments || []);
      setSummary(responses[0].data.summary || null);

      if (user.role === 'patient') {
        setQuestions(responses[1].data.questions || []);
        setHistory(responses[2].data.assessments || []);
      } else if (user.role === 'admin') {
        setLeaderboard(responses[1].data.leaderboard || []);
      }
      setError('');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }, [user.role]);

  useEffect(() => { loadAll(); }, [loadAll]);

  function openDay(item) {
    setActiveDay(item);
    const initial = {};
    if (item.attempt?.answers) {
      item.attempt.answers.forEach((ans, idx) => { initial[idx] = ans; });
    }
    setDailyAnswers(initial);
    setAttemptFeedback(item.attempt || null);
    setError('');
  }

  async function submitDailyQuiz(event) {
    event.preventDefault();
    if (!activeDay) return;
    if (activeDay.questions.some((_, idx) => dailyAnswers[idx] === undefined)) {
      return setError('Please answer every question in this assessment.');
    }
    setBusy(true);
    setError('');
    try {
      const payload = { answers: activeDay.questions.map((_, idx) => dailyAnswers[idx]) };
      const { data } = await api.post(`/assessments/daily/${activeDay.dayNumber}/submit`, payload);
      setAttemptFeedback(data.attempt);
      setNotice({ message: data.message });
      await loadAll();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function submitWellness(event) {
    event.preventDefault();
    if (questions.some(q => answers[q.id] === undefined)) {
      return setError('Please answer every wellness question.');
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/assessments', { answers: questions.map(q => answers[q.id]) });
      setResult(data);
      setAnswers({});
      await loadAll();
      setNotice({ message: 'Daily wellness assessment saved.' });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally { setBusy(false); }
  }

  async function askAI(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setAiResponse('');
    try {
      const { data } = await api.post('/ai/assist', { message: aiMessage });
      setAiResponse(`${data.answer || data.message}${data.disclaimer ? `\n\n${data.disclaimer}` : ''}`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evaluations & Guidance"
        title="Assessments & AI Assistant"
        description="Complete all 16 daily evening assessments (MCQ, security, and coding), track cumulative scores, or use patient AI support."
      />

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('daily16')} className={tab === 'daily16' ? 'btn-primary' : 'btn-secondary'}>16 Daily Assessments</button>
        {user.role === 'patient' && <button onClick={() => setTab('wellness')} className={tab === 'wellness' ? 'btn-primary' : 'btn-secondary'}>Daily Wellness Check-in</button>}
        {user.role === 'patient' && <button onClick={() => setTab('ai')} className={tab === 'ai' ? 'btn-primary' : 'btn-secondary'}>AI Health Assistant</button>}
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      {tab === 'daily16' && (
        <div className="space-y-6">
          {summary && (
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="card"><p className="text-xs font-medium text-muted">Completed</p><p className="mt-2 text-2xl font-bold text-ink">{summary.completedCount} / 16</p></div>
              <div className="card"><p className="text-xs font-medium text-muted">Passed</p><p className="mt-2 text-2xl font-bold text-teal-dark">{summary.passedCount}</p></div>
              <div className="card"><p className="text-xs font-medium text-muted">Cumulative Score</p><p className="mt-2 text-2xl font-bold text-ink">{summary.cumulativeScore} / {summary.totalPossibleScore}</p></div>
              <div className="card"><p className="text-xs font-medium text-muted">Overall Progress</p><p className="mt-2 text-2xl font-bold text-blue-700">{summary.cumulativePercentage}%</p></div>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
            <section className="card max-h-[680px] overflow-y-auto">
              <h2 className="font-bold">16 Evening Assessments</h2>
              <p className="mt-1 text-xs text-muted">Select any day to take or review your scored evaluation.</p>
              <div className="mt-4 space-y-2.5">
                {dailyList.map(item => (
                  <button key={item.dayNumber} onClick={() => openDay(item)} className={`w-full rounded-xl border p-3.5 text-left transition ${activeDay?.dayNumber === item.dayNumber ? 'border-teal bg-teal/5' : 'border-slate-100 hover:border-slate-300'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-teal-dark">Day {item.dayNumber} · {item.category}</span>
                      {item.attempt ? (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.attempt.passed ? 'bg-teal/15 text-teal-dark' : 'bg-amber-50 text-amber-700'}`}>
                          {item.attempt.score}/{item.attempt.maxScore} ({item.attempt.percentage}%)
                        </span>
                      ) : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">Pending</span>}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink">{item.title}</p>
                  </button>
                ))}
              </div>
            </section>

            <section className="card">
              {activeDay ? (
                <form onSubmit={submitDailyQuiz} className="space-y-5">
                  <div className="border-b border-slate-100 pb-4">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase text-blue-700">{activeDay.category}</span>
                    <h2 className="mt-2 text-lg font-bold">{activeDay.title}</h2>
                    <p className="mt-1 text-xs text-muted">{activeDay.description}</p>
                  </div>
                  {activeDay.questions.map((q, qIdx) => {
                    const feedback = attemptFeedback?.results?.[qIdx];
                    return (
                      <fieldset key={qIdx} className="rounded-xl border border-slate-100 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Q{qIdx + 1} · {q.type}</span>
                          <span className="text-xs font-semibold text-teal-dark">{q.points} pts</span>
                        </div>
                        <legend className="mt-1.5 text-sm font-semibold text-ink">{q.prompt}</legend>
                        {q.codeSnippet && <pre className="mt-2 overflow-x-auto rounded-lg bg-ink p-3 font-mono text-xs text-teal-200">{q.codeSnippet}</pre>}
                        <div className="mt-3 space-y-2">
                          {q.options.map((opt, oIdx) => (
                            <label key={oIdx} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${dailyAnswers[qIdx] === oIdx ? 'border-teal bg-teal/5 text-teal-dark' : 'border-slate-200 text-slate-700'}`}>
                              <input type="radio" name={`q-${qIdx}`} checked={dailyAnswers[qIdx] === oIdx} onChange={() => setDailyAnswers({ ...dailyAnswers, [qIdx]: oIdx })} />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                        {feedback && (
                          <div className={`mt-3 rounded-lg p-2.5 text-xs ${feedback.isCorrect ? 'bg-teal/10 text-teal-dark' : 'bg-rose-50 text-rose-700'}`}>
                            <strong>{feedback.isCorrect ? 'Correct!' : 'Incorrect.'}</strong> {feedback.explanation}
                          </div>
                        )}
                      </fieldset>
                    );
                  })}
                  <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Evaluating…' : attemptFeedback ? 'Retake & re-evaluate' : 'Submit assessment'}</button>
                </form>
              ) : (
                <div className="grid min-h-72 place-items-center text-center text-sm text-muted">
                  Select one of the 16 daily assessments on the left to start or review results.
                </div>
              )}
            </section>
          </div>

          {user.role === 'admin' && leaderboard.length > 0 && (
            <section className="card">
              <h2 className="font-bold">Participant Assessment Results</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="bg-slate-50 text-[10px] uppercase text-slate-500"><th className="px-4 py-2">User</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Completed</th><th className="px-4 py-2">Score</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {leaderboard.map(row => (
                      <tr key={row.userId}><td className="px-4 py-2.5 font-medium">{row.name} <span className="text-xs text-muted">({row.email})</span></td><td className="px-4 py-2.5 capitalize">{row.role}</td><td className="px-4 py-2.5">{row.completedCount} / 16</td><td className="px-4 py-2.5 font-bold text-teal-dark">{row.totalScore} / {row.totalMax}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'wellness' && user.role === 'patient' && (
        <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
          <section className="card">
            <h2 className="font-bold">Daily wellness check-in</h2>
            <p className="mt-1 text-xs text-muted">Complete all five clinical check-in questions.</p>
            <form onSubmit={submitWellness} className="mt-5 space-y-5">
              {questions.map((question, index) => <fieldset key={question.id} className="border-t border-slate-100 pt-4">
                <legend className="mb-3 text-sm font-semibold text-slate-700">{index + 1}. {question.text}</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {question.options.map((option, optionIndex) => <label key={option} className={`cursor-pointer rounded-xl border px-3 py-2.5 text-sm ${answers[question.id] === optionIndex ? 'border-teal bg-teal/5 text-teal-dark' : 'border-slate-200 text-slate-600'}`}>
                    <input className="mr-2" type="radio" name={question.id} checked={answers[question.id] === optionIndex} onChange={() => setAnswers({ ...answers, [question.id]: optionIndex })} />
                    {option}
                  </label>)}
                </div>
              </fieldset>)}
              <button type="submit" disabled={busy || !questions.length} className="btn-primary">{busy ? 'Saving…' : 'Submit check-in'}</button>
            </form>
            {result && <div className="mt-5 rounded-xl border border-teal/20 bg-teal/5 p-4"><p className="font-bold text-teal-dark">{result.assessment.status}</p><p className="mt-1 text-sm text-slate-600">{result.guidance}</p></div>}
          </section>
          <section className="card">
            <h2 className="font-bold">Recent wellness check-ins</h2>
            {history.length ? <div className="mt-4 space-y-2">{history.slice(0, 6).map(item => <div key={item._id} className="flex justify-between rounded-xl border border-slate-100 p-3"><p className="text-sm font-semibold">{item.status}</p><p className="text-xs text-muted">{new Date(item.createdAt).toLocaleDateString()}</p></div>)}</div> : <p className="mt-3 text-sm text-muted">No wellness check-ins yet.</p>}
          </section>
        </div>
      )}

      {tab === 'ai' && user.role === 'patient' && (
        <section className="card max-w-3xl">
          <h2 className="font-bold">CareConnect Patient AI Assistant</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Ask about hospital services, doctors, your appointments, or summaries of your own records. Protected by tenant isolation & prompt-injection guards. Never diagnoses or prescribes.</p>
          <form onSubmit={askAI} className="mt-4">
            <textarea className="field resize-y" rows="4" maxLength="1500" value={aiMessage} onChange={e => setAiMessage(e.target.value)} placeholder="Example: Summarize my upcoming appointments or explain hospital cardiology services." />
            <button type="submit" disabled={busy || !aiMessage.trim()} className="btn-primary mt-3">{busy ? 'Thinking…' : 'Ask CareConnect AI'}</button>
          </form>
          {aiResponse && <div className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">{aiResponse}</div>}
        </section>
      )}
    </div>
  );
}
