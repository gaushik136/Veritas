import { useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, ExternalLink, FileText, Globe, Link2, RotateCcw, ScanLine } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import LanguageCards from '../components/LanguageCards.jsx';
import WorkspaceHero, { ScanStatus } from '../components/WorkspaceHero.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { usePageRequestSignal } from '../contexts/usePageRequestSignal.js';
import { extractUrl, analyzeText } from '../services/api.js';
import { saveAnalysis } from '../services/history.js';
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js';

function formatPublicationDate(value) {
  if (!value) return '';
  const date = new Date(/^\d{4}-\d{2}-\d{2}/.exec(value)?.[0] || value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
}

export default function URLInvestigationPage() {
  const { lang } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const requestSignal = usePageRequestSignal();
  const [url, setUrl] = useState('');
  const [outputLang, setOutputLang] = useState('auto');
  const [operation, setOperation] = useState(null);
  const [extracted, setExtracted] = useState(null);
  const [extractError, setExtractError] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);

  const extracting = operation === 'extracting';
  const analyzing = operation === 'analyzing';
  const busy = operation !== null;
  const detected = SUPPORTED_LANGUAGES.find(({ code }) => code === extracted?.detected_language)?.label || extracted?.detected_language;
  const wordCount = extracted?.extracted_text.trim().split(/\s+/).length;
  const domain = extracted && new URL(url.trim()).hostname;

  function reset(nextUrl = '') {
    setUrl(nextUrl);
    setExtracted(null);
    setExtractError(null);
    setAnalysisError(null);
  }

  async function handleExtract(event) {
    event.preventDefault();
    if (busy) return;
    setExtractError(null);
    setAnalysisError(null);
    setExtracted(null);
    const value = url.trim();
    try {
      if (!['http:', 'https:'].includes(new URL(value).protocol)) throw new Error();
    } catch {
      setExtractError('Enter a valid article URL beginning with https:// or http://.');
      return;
    }
    setOperation('extracting');
    const signal = requestSignal();
    try {
      const result = await extractUrl(value, signal);
      if (signal.aborted) return;
      if (result.extraction_status !== 'success' || !result.extracted_text?.trim()) {
        throw new Error(result.extraction_error || result.warnings?.[0] || 'No readable article text was found at this URL.');
      }
      setExtracted(result);
      addToast('Article extracted', 'success');
    } catch (error) {
      if (!signal.aborted) setExtractError(error?.message || 'The article could not be extracted.');
    } finally {
      if (!signal.aborted) setOperation(null);
    }
  }

  async function handleAnalyze() {
    if (!extracted || busy) return;
    setAnalysisError(null);
    setOperation('analyzing');
    const signal = requestSignal();
    try {
      const selectedLanguage = outputLang === 'auto' ? undefined : outputLang;
      const analysis = await analyzeText(extracted.extracted_text, selectedLanguage, signal);
      if (signal.aborted) return;
      const entryId = saveAnalysis({
        inputType: 'url',
        inputPreview: url.trim().slice(0, 200),
        language: extracted.detected_language || analysis.language || lang,
        output_lang: selectedLanguage || analysis.language || lang,
        credibility_score: analysis.credibility_score,
        summary: analysis.summary,
        gemini: analysis,
      });
      addToast('Investigation complete', 'success');
      navigate(`/results/${entryId}`);
    } catch (error) {
      if (!signal.aborted) setAnalysisError(error?.message || 'The article could not be analyzed.');
    } finally {
      if (!signal.aborted) setOperation(null);
    }
  }

  return (
    <AppShell>
      <div className="frost-workspace frost-url">
        <WorkspaceHero title={t('url_title', lang)} subtitle="Extract article text and investigate the claims it makes." icon={Link2} />

        <form className="frost-panel frost-url__source" onSubmit={handleExtract} noValidate>
          <label className="frost-field-label" htmlFor="investigation-url">Article URL</label>
          <div className="frost-url__entry">
            <div className="frost-url__field">
              <Link2 size={18} aria-hidden="true" />
              <input id="investigation-url" className="input-field" type="url" maxLength={2048}
                placeholder="https://example.com/article" value={url}
                onChange={event => reset(event.target.value)} disabled={busy} />
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy || !url.trim()}>
              <FileText size={17} /> {extracting ? 'Extracting article…' : 'Extract article'}
            </button>
            {url && (
              <button type="button" className="btn btn--ghost" onClick={() => reset()} disabled={busy}>
                <RotateCcw size={15} /> Reset
              </button>
            )}
          </div>
          {extractError && <div className="alert-banner alert-banner--error" role="alert"><AlertTriangle size={17} />{extractError}</div>}
        </form>

        <div className="frost-workspace-grid">
          <section className={`frost-panel frost-reader${extracting ? ' frost-panel--scanning' : ''}`} aria-labelledby="article-heading">
            {extracted ? (
              <>
                <div className="frost-reader__heading">
                  <span className="frost-complete"><CheckCircle2 size={16} /> Article extracted</span>
                  <h2 id="article-heading">{extracted.article_title || 'Untitled article'}</h2>
                  <div className="frost-metadata">
                    <span><Globe size={15} />{extracted.publisher || domain}</span>
                    {extracted.publisher && <span>{domain}</span>}
                    {extracted.published_date && <span><Calendar size={15} />{formatPublicationDate(extracted.published_date)}</span>}
                    {detected && <span>{detected}</span>}
                    <span>{wordCount.toLocaleString()} words</span>
                    <a href={url.trim()} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open original</a>
                  </div>
                </div>
                <div className="frost-reader__content" tabIndex={0} aria-label="Extracted article text" lang={extracted.detected_language || undefined}>
                  {extracted.extracted_text}
                </div>
                {extracted.warnings?.length > 0 && <p className="frost-note">{extracted.warnings.join(' ')}</p>}
              </>
            ) : (
              <>
                <h2 id="article-heading">Article preview</h2>
                <div className="frost-reader__empty">
                  <span className="frost-icon frost-icon--large"><FileText size={29} /></span>
                  <strong>{extracting ? 'Reading the source article' : 'No article loaded yet'}</strong>
                  <p>{extracting ? 'VERITAS is retrieving the readable text.' : 'The headline, source details and extracted text will appear here.'}</p>
                </div>
                {extracting && <ScanStatus>Extracting article content…</ScanStatus>}
              </>
            )}
          </section>

          <aside className="frost-panel frost-analysis-options">
            <h2>Analyse article</h2>
            <p className="frost-note">Select the language for the investigation report.</p>
            <LanguageCards label={t('lang_select_label', lang)} value={outputLang} onChange={setOutputLang} lang={lang} auto disabled={busy} />
            {analyzing && <ScanStatus>Analysing claims and evidence…</ScanStatus>}
            {analysisError && <div className="alert-banner alert-banner--error" role="alert"><AlertTriangle size={17} />{analysisError}</div>}
            <button className="btn btn--primary" type="button" onClick={handleAnalyze} disabled={!extracted || busy}>
              <ScanLine size={17} /> Analyse URL
            </button>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
