import { useRef, useState } from 'react';
import {
  AlignCenter, AlignLeft, AlertTriangle, Bold, Check, ChevronDown, FileSearch,
  FileText, Italic, List, ListChecks, RotateCcw, ScanLine, Search,
  ShieldCheck, Underline,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import LanguageCards from '../components/LanguageCards.jsx';
import WorkspaceHero from '../components/WorkspaceHero.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { usePageRequestSignal } from '../contexts/usePageRequestSignal.js';
import { analyzeText, detectAI, predict } from '../services/api.js';
import { saveAnalysis } from '../services/history.js';
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js';
import '../styles/investigation.css';

const MAX_CHARS = 10000;

const SCOPE = [
  { key: 'scope_claims', description: 'scope_claims_desc', icon: ListChecks },
  { key: 'scope_evidence_review', description: 'scope_evidence_desc', icon: Search },
  { key: 'scope_credibility', description: 'scope_credibility_desc', icon: ShieldCheck },
];

const STAGES = [
  { title: 'text_input_stage', detail: 'text_input_stage_desc', icon: FileText },
  { title: 'text_claim_stage', detail: 'text_claim_stage_desc', icon: FileSearch },
  { title: 'text_report_stage', detail: 'text_report_stage_desc', icon: ListChecks },
];

function InvestigationProgress({ activeStep, status, lang }) {
  return (
    <section className="investigation-progress" aria-labelledby="investigation-progress-title">
      <header>
        <h2 id="investigation-progress-title">{t('text_progress', lang)}</h2>
        <p role="status">{t(status, lang)}</p>
      </header>
      <ol className="investigation-progress__stages">
        {STAGES.map(({ title, detail, icon: Icon }, i) => {
          const state = i < activeStep ? 'complete' : i === activeStep ? 'active' : 'pending';
          return (
            <li key={title} data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
              <span className="investigation-progress__icon">
                {state === 'complete' ? <Check size={16} aria-label="Completed" /> : <Icon size={16} aria-hidden="true" />}
              </span>
              <div><strong>{t(title, lang)}</strong><span>{t(detail, lang)}</span></div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function TextInvestigationPage() {
  const { lang } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const requestSignal = usePageRequestSignal();
  const [text, setText] = useState('');
  const [inputLang, setInputLang] = useState('auto');
  const [outputLang, setOutputLang] = useState('auto');
  const [alignment, setAlignment] = useState('left');
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const textareaRef = useRef(null);
  const loading = progress !== null;
  const input = text.trim();

  function insertMarkdown(before, after = '') {
    const editor = textareaRef.current;
    if (!editor) return;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const replacement = before + text.slice(start, end) + after;
    if (text.length - (end - start) + replacement.length > MAX_CHARS) return;
    setText(text.slice(0, start) + replacement + text.slice(end));
    requestAnimationFrame(() => {
      editor.focus();
      editor.setSelectionRange(start + before.length, end + before.length);
    });
  }

  async function handleAnalyze(event) {
    event.preventDefault();
    if (loading || !input) return;

    setError(null);
    setProgress({ activeStep: 1, status: 'text_waiting' });
    const signal = requestSignal();
    try {
      const resolvedLang = outputLang === 'auto' ? undefined : outputLang;
      const analysis = await analyzeText(text, resolvedLang, signal, inputLang);
      if (signal.aborted) return;
      setProgress({ activeStep: 2, status: 'text_supplementary' });
      const [aiResult, mlResult] = await Promise.allSettled([
        detectAI(input, signal),
        predict('fever_claim', input, signal),
      ]);
      if (signal.aborted) return;

      setProgress({ activeStep: 2, status: 'text_saving' });
      const entryId = saveAnalysis({
        inputType: 'text',
        inputPreview: input.slice(0, 200),
        language: analysis.language || lang,
        output_lang: resolvedLang || analysis.language || lang,
        credibility_score: analysis.credibility_score,
        summary: analysis.summary,
        gemini: analysis,
        ml: mlResult.status === 'fulfilled' ? mlResult.value : null,
        ai_detection: aiResult.status === 'fulfilled' ? aiResult.value : null,
        errors: {
          ai_detection: aiResult.status === 'rejected' ? aiResult.reason?.message : null,
          ml: mlResult.status === 'rejected' ? mlResult.reason?.message : null,
        },
      });

      addToast('Investigation complete', 'success');
      navigate(`/results/${entryId}`);
    } catch (err) {
      if (signal.aborted) return;
      setError({
        message: err?.message || 'Analysis failed. Please try again.',
        interpretation: err?.tanglish?.normalized_text,
      });
    } finally {
      if (!signal.aborted) setProgress(null);
    }
  }

  return (
    <AppShell>
      <div className="investigation-workspace" lang={lang}>
        <WorkspaceHero title={t('text_title', lang)} subtitle={t('text_sub', lang)} icon={FileSearch} />

        {progress && <InvestigationProgress {...progress} lang={lang} />}

        <form className="investigation-form" onSubmit={handleAnalyze}>
          <section className="investigation-editor">
            <div className="investigation-editor__intro">
              <header className="investigation-editor__header">
                <span className="investigation-icon"><FileText size={20} /></span>
                <div>
                  <h2><label htmlFor="investigation-text">{t('text_source', lang)}</label></h2>
                  <p>{t('text_source_hint', lang)}</p>
                </div>
              </header>
              <div className="investigation-input-language">
                <label htmlFor="investigation-input-language">{t('text_input_language', lang)}</label>
                <div className="investigation-input-language__select">
                  <select className="select-field" id="investigation-input-language" value={inputLang} disabled={loading}
                    onChange={event => { setInputLang(event.target.value); setError(null); }} aria-describedby="investigation-tanglish-hint">
                    <option value="auto">{t('lang_auto', lang)}</option>
                    {SUPPORTED_LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                    <option value="tanglish">Tanglish</option>
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </div>
                <small id="investigation-tanglish-hint">Tanglish · {t('text_tanglish_hint', lang)}</small>
              </div>
            </div>

            <div className="investigation-editor__field">
              <div className="investigation-editor__toolbar" role="group" aria-label="Text formatting">
                {[
                  { label: 'Bold', icon: Bold, before: '**', after: '**' },
                  { label: 'Italic', icon: Italic, before: '_', after: '_' },
                  { label: 'Underline', icon: Underline, before: '<u>', after: '</u>' },
                  { label: 'Bullet list', icon: List, before: '\n- ' },
                ].map(({ label, icon: Icon, before, after }) => (
                  <button key={label} type="button" aria-label={label} title={label} disabled={loading} onClick={() => insertMarkdown(before, after)}>
                    <Icon size={16} />
                  </button>
                ))}
                <span className="investigation-editor__separator" />
                <button type="button" aria-label="Align left" title="Align left" aria-pressed={alignment === 'left'} disabled={loading} onClick={() => setAlignment('left')}>
                  <AlignLeft size={16} />
                </button>
                <button type="button" aria-label="Align center" title="Align center" aria-pressed={alignment === 'center'} disabled={loading} onClick={() => setAlignment('center')}>
                  <AlignCenter size={16} />
                </button>
              </div>
              <textarea
                id="investigation-text"
                ref={textareaRef}
                placeholder={t('text_placeholder', lang)}
                value={text}
                onChange={event => { setText(event.target.value); setError(null); }}
                style={{ textAlign: alignment }}
                aria-describedby="investigation-text-limit"
                maxLength={MAX_CHARS}
                disabled={loading}
              />
              <div className="investigation-editor__meta" id="investigation-text-limit">
                <span>{text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}</span>
              </div>
            </div>

            {error && (
              <div className="alert-banner alert-banner--error" role="alert">
                <AlertTriangle size={16} />
                <div>
                  <span>{error.message}</span>
                  {error.interpretation && <p lang="en">Possible English interpretation: {error.interpretation}</p>}
                </div>
              </div>
            )}

            <div className="investigation-editor__actions">
              <button className="btn btn--ghost" onClick={() => { setText(''); setError(null); textareaRef.current?.focus(); }} disabled={loading || !text} type="button">
                <RotateCcw size={15} /> {t('btn_clear', lang)}
              </button>
              <button className="btn investigation-submit" disabled={loading || !input} type="submit">
                <ScanLine size={17} /> {loading ? t('text_running', lang) : t('btn_analyze_content', lang)}
              </button>
            </div>
          </section>

          <aside className="investigation-scope" aria-labelledby="investigation-scope-title">
            <div className="investigation-scope__language">
              <LanguageCards label={t('lang_select_label', lang)} value={outputLang} onChange={setOutputLang} lang={lang} auto disabled={loading} />
            </div>
            <div className="investigation-scope__content">
              <h2 id="investigation-scope-title">{t('analysis_scope', lang)}</h2>
              <ul>
                {SCOPE.map(({ key, description, icon: Icon }) => (
                  <li key={key}>
                    <span className="investigation-icon"><Icon size={17} /></span>
                    <div><strong>{t(key, lang)}</strong><p>{t(description, lang)}</p></div>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </form>
      </div>
    </AppShell>
  );
}
