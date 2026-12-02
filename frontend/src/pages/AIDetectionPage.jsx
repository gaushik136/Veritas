// AIDetectionPage.jsx — VERITAS AI Detection
import { useState } from 'react';
import AppShell from '../components/AppShell.jsx';
import WorkspaceHero, { ScanStatus } from '../components/WorkspaceHero.jsx';
import { detectAI } from '../services/api.js';
import { percentage } from '../services/reportData.js';
import { useToast } from '../contexts/ToastContext.jsx';
import { usePageRequestSignal } from '../contexts/usePageRequestSignal.js';
import { AlertTriangle, Info, Loader2, ScanLine, RotateCcw, Bot, User, HelpCircle } from 'lucide-react';

const MIN_CHARS = 80;
const MAX_CHARS = 10000;

function ConfidenceBar({ label, value, color }) {
  return (
    <div className="conf-bar-wrap">
      <div className="conf-bar-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
        <div className="conf-bar-fill" style={{ width: `${value}%`, background: color }} />
      </div>
      <span className="conf-bar-label">{value}%</span>
    </div>
  );
}

export default function AIDetectionPage() {
  const { addToast } = useToast();
  const requestSignal = usePageRequestSignal();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function handleDetect() {
    if (loading) return;
    setError(null);
    setResult(null);
    if (text.trim().length < MIN_CHARS) {
      setError(`Please enter at least ${MIN_CHARS} characters for meaningful signal detection.`);
      return;
    }
    setLoading(true);
    const signal = requestSignal();
    try {
      const data = await detectAI(text.trim(), signal);
      if (signal.aborted) return;
      setResult(data);
      addToast('Origin assessment complete', 'success');
    } catch (err) {
      if (!signal.aborted) setError(err?.message || 'Detection failed. Please try again.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  function getVerdictStyle(verdict) {
    if (!verdict) return { badge: 'badge--slate', icon: <HelpCircle size={16} />, label: 'Unknown', color: 'var(--slate)' };
    if (verdict === 'likely_ai') return { badge: 'badge--red', icon: <Bot size={16} />, label: 'Likely AI-Generated', color: 'var(--danger)' };
    if (verdict === 'likely_human') return { badge: 'badge--green', icon: <User size={16} />, label: 'Likely Human-Written', color: 'var(--green)' };
    return { badge: 'badge--slate', icon: <HelpCircle size={16} />, label: 'Uncertain', color: 'var(--slate)' };
  }

  const verdictStyle = result ? getVerdictStyle(result.verdict) : null;
  const charCount = text.length;
  const probability = percentage(result?.ai_probability);
  const confidence = percentage(result?.confidence);

  return (
    <AppShell>
      <div className="frost-workspace ai-detection-layout">
        <WorkspaceHero title="AI Detection" subtitle="Examine writing patterns for signs of AI generation." icon={Bot} />

        <div className={`ai-detection-grid${result ? '' : ' ai-detection-grid--single'}`}>
          {/* Input */}
          <div className={`card ai-input-card${loading ? ' frost-panel--scanning' : ''}`}>
            <div className="card-header">
              <label className="card-title" htmlFor="ai-detection-text">Text to Assess</label>
              <span className="char-label" id="ai-detection-count">
                {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}
              </span>
            </div>
            <div className="card-body">
              <textarea
                id="ai-detection-text"
                className="editor-textarea"
                aria-describedby="ai-detection-count"
                maxLength={MAX_CHARS}
                placeholder="Paste the text you want to assess for AI-generated signals…"
                value={text}
                onChange={e => setText(e.target.value)}
                disabled={loading}
              />
            </div>
            {loading && <ScanStatus>Assessing writing patterns…</ScanStatus>}
            {error && (
              <div className="alert-banner alert-banner--error" role="alert" style={{ margin: '0 1rem 0.75rem' }}>
                <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}
            <div className="card-footer">
              <button className="btn btn--ghost btn--sm" onClick={() => { setText(''); setResult(null); setError(null); }} disabled={loading} type="button">
                <RotateCcw size={13} /> Clear
              </button>
              <button
                className="btn btn--primary"
                onClick={handleDetect}
                disabled={loading || !text.trim()}
                type="button"
              >
                {loading ? <><Loader2 size={14} className="spin" /> Assessing…</> : <><ScanLine size={15} /> Assess Origin Signals</>}
              </button>
            </div>
          </div>

          {/* Result */}
          {result && (
            <div className="card ai-result-card">
              <div className="card-header">
                <span className="card-title">Assessment Result</span>
                <span className={`badge ${verdictStyle.badge}`} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {verdictStyle.icon} {verdictStyle.label}
                </span>
              </div>
              <div className="card-body">
                {probability !== null && (
                  <div className="ai-metric">
                    <span className="ai-metric-label">AI Probability</span>
                    <ConfidenceBar label="AI probability" value={probability} color={verdictStyle.color} />
                  </div>
                )}
                {confidence !== null && (
                  <div className="ai-metric">
                    <span className="ai-metric-label">Detection Confidence</span>
                    <ConfidenceBar label="Detection confidence" value={confidence} color="var(--accent)" />
                  </div>
                )}

                {/* Explanation */}
                {result.explanation && (
                  <div className="ai-explanation">
                    <div className="ai-explanation-label"><Info size={13} /> Explanation</div>
                    <p className="ai-explanation-text">{result.explanation}</p>
                  </div>
                )}

                {/* Indicators */}
                {result.indicators?.length > 0 && (
                  <div className="ai-indicators">
                    <div className="ai-indicators-label">Detected Signals</div>
                    <ul className="ai-indicators-list">
                      {result.indicators.map((ind, i) => (
                        <li key={i} className="ai-indicator-item">
                          <span className="ai-indicator-dot" style={{ background: verdictStyle.color }} />
                          {ind}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
