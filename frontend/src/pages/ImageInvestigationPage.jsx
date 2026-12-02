import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, FileText, Image as ImageIcon, ScanLine, Upload, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import LanguageCards from '../components/LanguageCards.jsx';
import WorkspaceHero, { ScanStatus } from '../components/WorkspaceHero.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { usePageRequestSignal } from '../contexts/usePageRequestSignal.js';
import { extractImage, analyzeText } from '../services/api.js';
import { saveAnalysis } from '../services/history.js';
import { percentage } from '../services/reportData.js';
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/tiff'];
const MAX_MB = 10;
const MAX_BYTES = MAX_MB * 1024 * 1024;

export default function ImageInvestigationPage() {
  const { lang } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const requestSignal = usePageRequestSignal();
  const fileInput = useRef(null);
  const [image, setImage] = useState(null);
  const [previewUnavailable, setPreviewUnavailable] = useState(false);
  const [outputLang, setOutputLang] = useState('auto');
  const [operation, setOperation] = useState(null);
  const [ocr, setOcr] = useState(null);
  const [extractError, setExtractError] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);
  const [dragging, setDragging] = useState(false);

  const file = image?.file;
  const extracting = operation === 'extracting';
  const analyzing = operation === 'analyzing';
  const busy = operation !== null;
  const detected = SUPPORTED_LANGUAGES.find(({ code }) => code === ocr?.detected_language)?.label || ocr?.detected_language;
  const confidence = percentage(ocr?.ocr_confidence);
  useEffect(() => {
    if (image) return () => URL.revokeObjectURL(image.preview);
  }, [image]);

  function selectFile(selected) {
    if (!selected || busy) return;
    if (!ACCEPTED.includes(selected.type)) {
      setExtractError('Choose a JPG, PNG, WebP, BMP or TIFF image.');
      return;
    }
    if (!selected.size || selected.size > MAX_BYTES) {
      setExtractError(selected.size ? `Images must be ${MAX_MB} MB or smaller.` : 'The image file is empty.');
      return;
    }
    setImage({ file: selected, preview: URL.createObjectURL(selected) });
    setPreviewUnavailable(false);
    setOcr(null);
    setExtractError(null);
    setAnalysisError(null);
  }

  function reset() {
    setImage(null);
    setOcr(null);
    setExtractError(null);
    setAnalysisError(null);
  }

  function onDrop(event) {
    event.preventDefault();
    setDragging(false);
    selectFile(event.dataTransfer.files[0]);
  }

  async function handleExtract() {
    if (!file || busy) return;
    setExtractError(null);
    setOcr(null);
    setOperation('extracting');
    const signal = requestSignal();
    try {
      const result = await extractImage(file, signal);
      if (signal.aborted) return;
      if (result.extraction_status !== 'success' || !result.extracted_text?.trim()) {
        throw new Error(result.extraction_error || result.warnings?.[0] || 'No readable text was found in this image.');
      }
      setOcr(result);
      addToast('Text extracted from image', 'success');
    } catch (error) {
      if (!signal.aborted) setExtractError(error?.message || 'The image could not be processed.');
    } finally {
      if (!signal.aborted) setOperation(null);
    }
  }

  async function handleAnalyze() {
    if (!ocr || busy) return;
    setAnalysisError(null);
    setOperation('analyzing');
    const signal = requestSignal();
    try {
      const selectedLanguage = outputLang === 'auto' ? undefined : outputLang;
      const analysis = await analyzeText(ocr.extracted_text, selectedLanguage, signal);
      if (signal.aborted) return;
      const entryId = saveAnalysis({
        inputType: 'image',
        inputPreview: `[Image: ${file.name}] ${ocr.extracted_text.slice(0, 150)}`,
        language: ocr.detected_language || analysis.language || lang,
        output_lang: selectedLanguage || analysis.language || lang,
        credibility_score: analysis.credibility_score,
        summary: analysis.summary,
        gemini: analysis,
      });
      addToast('Investigation complete', 'success');
      navigate(`/results/${entryId}`);
    } catch (error) {
      if (!signal.aborted) setAnalysisError(error?.message || 'The extracted text could not be analyzed.');
    } finally {
      if (!signal.aborted) setOperation(null);
    }
  }

  async function copyExtractedText() {
    try {
      await navigator.clipboard.writeText(ocr.extracted_text);
      addToast('Extracted text copied', 'success');
    } catch {
      addToast('Clipboard unavailable. Select and copy the extracted text.', 'info');
    }
  }

  return (
    <AppShell>
      <div className="frost-workspace frost-image">
        <WorkspaceHero title={t('image_title', lang)} subtitle="Read the text in a screenshot, poster or document and investigate its claims." icon={ImageIcon} />
        <input ref={fileInput} type="file" hidden accept={ACCEPTED.join(',')} onChange={event => {
          selectFile(event.currentTarget.files[0]);
          event.currentTarget.value = '';
        }} />

        {!file ? (
          <section className="frost-panel frost-image-upload" aria-labelledby="image-upload-heading">
            <div className="frost-panel__heading">
              <span className="frost-icon"><ImageIcon size={20} /></span>
              <div><h2 id="image-upload-heading">Source image</h2><p>Upload an image with clearly readable text.</p></div>
            </div>
            <div className="frost-image-drop" data-dragging={dragging}
              onDrop={onDrop} onDragOver={event => { event.preventDefault(); setDragging(true); }}
              onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}>
              <div className="frost-image-drop__mark" aria-hidden="true"><ImageIcon size={43} strokeWidth={1.35} /></div>
              <strong>Drop your image here</strong>
              <p>JPG, PNG, WebP, BMP or TIFF · Up to {MAX_MB} MB</p>
              <button className="btn btn--primary" type="button" onClick={() => fileInput.current?.click()}><Upload size={17} /> Choose image</button>
            </div>
            {extractError && <div className="alert-banner alert-banner--error" role="alert"><AlertTriangle size={17} />{extractError}</div>}
          </section>
        ) : (
          <div className="frost-image-grid">
            <section className="frost-panel frost-image-preview" aria-labelledby="image-preview-heading"
              onDragOver={event => event.preventDefault()} onDrop={onDrop}>
              <div className="frost-panel__heading">
                <span className="frost-icon"><ImageIcon size={20} /></span>
                <div><h2 id="image-preview-heading">Image preview</h2><p>{file.name} · {(file.size / 1024).toFixed(1)} KB</p></div>
              </div>
              <div className={`frost-image-frame${extracting ? ' frost-panel--scanning' : ''}`}>
                {previewUnavailable
                  ? <p className="frost-note">Preview unavailable in this browser. You can still extract the text.</p>
                  : <img src={image.preview} alt={`Uploaded image, ${file.name}`} onError={() => setPreviewUnavailable(true)} />}
              </div>
              <div className="frost-actions">
                <button className="btn btn--secondary" type="button" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={16} /> Replace image</button>
                <button className="btn btn--ghost" type="button" disabled={busy} onClick={reset}><X size={17} /> Remove</button>
              </div>
              {extractError && <div className="alert-banner alert-banner--error" role="alert"><AlertTriangle size={17} />{extractError}</div>}
            </section>

            <section className="frost-panel frost-ocr" aria-labelledby="ocr-heading">
              <div className="frost-panel__heading">
                <span className="frost-icon"><FileText size={20} /></span>
                <div><h2 id="ocr-heading">Extracted text</h2><p>Optical character recognition</p></div>
                {ocr && <button className="btn btn--ghost" aria-label="Copy extracted text" type="button" onClick={copyExtractedText}><Copy size={17} /></button>}
              </div>
              {ocr ? (
                <>
                  <div className="frost-metadata">
                    <span className="frost-complete"><CheckCircle2 size={15} /> Text extracted</span>
                    {detected && <span>{detected}</span>}
                    {confidence !== null && <span>{confidence}% OCR confidence</span>}
                    {ocr.ocr_engine && <span>{ocr.ocr_engine}</span>}
                  </div>
                  <div className="frost-reader__content" tabIndex={0} aria-label="Extracted image text" lang={ocr.detected_language || undefined}>{ocr.extracted_text}</div>
                  {ocr.warnings?.length > 0 && <p className="frost-note">{ocr.warnings.join(' ')}</p>}
                  <LanguageCards label={t('lang_select_label', lang)} value={outputLang} onChange={setOutputLang} lang={lang} auto disabled={busy} />
                  {analyzing && <ScanStatus>Analysing claims and evidence…</ScanStatus>}
                  {analysisError && <div className="alert-banner alert-banner--error" role="alert"><AlertTriangle size={17} />{analysisError}</div>}
                  <button className="btn btn--primary" type="button" disabled={busy} onClick={handleAnalyze}><ScanLine size={17} /> Analyse image text</button>
                </>
              ) : (
                <>
                  <div className="frost-reader__empty">
                    <span className="frost-icon frost-icon--large"><ScanLine size={28} /></span>
                    <strong>{extracting ? 'Reading image text' : 'Ready to extract image text'}</strong>
                    <p>Recognized text and detected language will appear here.</p>
                  </div>
                  {extracting && <ScanStatus>Extracting readable text…</ScanStatus>}
                  <button className="btn btn--primary" type="button" disabled={busy} onClick={handleExtract}><ScanLine size={17} /> Extract text</button>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
