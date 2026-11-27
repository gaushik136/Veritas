import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, AudioLines, FileAudio, FileText, Mic, ScanLine, Square, Upload, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import LanguageCards from '../components/LanguageCards.jsx';
import { useAudioRecorder } from '../contexts/useAudioRecorder.js';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { analyzeText, transcribeAudio } from '../services/api.js';
import { AUDIO_EXTENSIONS, formatAudioTime, getAudioFormat, MAX_AUDIO_SECONDS, MAX_TRANSCRIPT_CHARS, MIN_AUDIO_SECONDS } from '../services/audio.js';
import { saveAnalysis } from '../services/history.js';
import { t } from '../services/i18n.js';
import '../styles/audio.css';

const WAVE_BARS = Array.from({ length: 73 }, (_, i) => {
  const envelope = Math.sin(Math.PI * i / 72) ** 0.8;
  return 5 + envelope * (18 + 62 * Math.abs(Math.sin(i * 0.43)) * Math.abs(Math.cos(i * 0.19)));
});

function AudioWaveform({ analyser, working }) {
  const canvas = useRef(null);

  useEffect(() => {
    if (!analyser) return undefined;
    const element = canvas.current;
    const painter = element.getContext('2d');
    if (!painter) return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const input = new Float32Array(analyser.fftSize);
    const { width, height } = element;
    let animation;

    function draw() {
      analyser.getFloatTimeDomainData(input);
      painter.clearRect(0, 0, width, height);
      painter.fillStyle = '#38A9D4';
      const stride = Math.floor(input.length / WAVE_BARS.length);
      const spacing = width / WAVE_BARS.length;
      for (let i = 0; i < WAVE_BARS.length; i++) {
        let peak = 0;
        for (let j = 0; j < stride; j++) peak = Math.max(peak, Math.abs(input[i * stride + j]));
        const barHeight = Math.min(1, peak * 2.2) * height + 3;
        painter.fillRect(i * spacing, (height - barHeight) / 2, Math.max(2, spacing / 2), barHeight);
      }
      animation = requestAnimationFrame(draw);
    }

    function updateMotion() {
      cancelAnimationFrame(animation);
      if (!media.matches) draw();
    }

    updateMotion();
    media.addEventListener('change', updateMotion);
    return () => {
      cancelAnimationFrame(animation);
      media.removeEventListener('change', updateMotion);
    };
  }, [analyser]);

  return (
    <div className="audio-wave" data-working={working} data-live={Boolean(analyser)} aria-hidden="true">
      <div className="audio-wave__bars">
        {WAVE_BARS.map((height, i) => (
          <span key={i} style={{ '--wave-height': `${height}%`, '--wave-delay': `${i * 23 - 1700}ms` }} />
        ))}
      </div>
      {analyser && <canvas ref={canvas} width={620} height={150} />}
      <div className="audio-wave__scan" />
    </div>
  );
}

function AudioStatus({ children }) {
  return (
    <div className="audio-status" role="status">
      <span className="audio-status__track" aria-hidden="true"><span /></span>
      {children}
    </div>
  );
}

function AudioError({ children }) {
  return <div className="alert-banner alert-banner--error" role="alert"><AlertTriangle size={17} />{children}</div>;
}

function fileSize(size) {
  if (size < 1024) return `${size} B`;
  return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MiB` : `${(size / 1024).toFixed(1)} KiB`;
}

export default function AudioInvestigationPage() {
  const { lang } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const input = useRef(null);
  const editor = useRef(null);
  const pending = useRef(null);
  const [audio, setAudio] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [language, setLanguage] = useState(lang);
  const [transcript, setTranscript] = useState('');
  const [transcriptLanguage, setTranscriptLanguage] = useState('');
  const [operation, setOperation] = useState(null);
  const [error, setError] = useState(null);

  const { phase, elapsed, analyser, startRecording, stopRecording } = useAudioRecorder({
    onRecord: selectFile,
    onError: message => setError({ section: 'audio', message }),
  });
  const recording = phase === 'recording';
  const busy = phase !== 'idle' || operation !== null;
  const file = audio?.file;
  const previewUrl = preview?.file === file ? preview?.url : undefined;
  const duration = audio?.duration;
  const durationError = duration != null && (duration < MIN_AUDIO_SECONDS || duration > MAX_AUDIO_SECONDS);
  const tooMuchText = transcript.trim().length > MAX_TRANSCRIPT_CHARS;
  const languageChanged = Boolean(transcriptLanguage) && transcriptLanguage !== language;

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => pending.current?.abort(), []);

  function selectFile(nextFile, recordedDuration = null) {
    try {
      const format = getAudioFormat(nextFile);
      if (recordedDuration != null && recordedDuration < MIN_AUDIO_SECONDS) {
        throw new Error('Record at least a quarter of a second of audio.');
      }
      setAudio({ file: nextFile, format, duration: recordedDuration });
      setTranscript('');
      setTranscriptLanguage('');
      setPreviewError(false);
      setError(null);
    } catch (failure) {
      setError({ section: 'audio', message: failure.message });
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const { files } = event.dataTransfer;
    if (files.length === 1) selectFile(files[0]);
    else setError({ section: 'audio', message: 'Drop one audio file at a time.' });
  }

  function setPreviewDuration(event) {
    const measured = event.currentTarget.duration;
    if (!Number.isFinite(measured) || measured <= 0) return;
    setAudio(current => current?.file === file && !current.verifiedDuration ? { ...current, duration: measured } : current);
  }

  async function run(name, action) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setError(null);
    setOperation(name);
    try {
      await action(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError({ section: name === 'analysis' ? 'transcript' : 'transcription', message: failure?.message || 'The request failed. Please try again.' });
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setOperation(null);
    }
  }

  function handleTranscribe() {
    if (!audio || busy || durationError) return;
    run('transcription', async signal => {
      const response = await transcribeAudio(file, audio.format, language, signal);
      if (signal.aborted) return;
      setAudio(current => ({ ...current, duration: response.duration_seconds, verifiedDuration: true }));
      setTranscript(response.transcript);
      setTranscriptLanguage(response.language);
      requestAnimationFrame(() => editor.current?.focus());
    });
  }

  function handleAnalyze(event) {
    event.preventDefault();
    const text = transcript.trim();
    if (!text || busy || tooMuchText || languageChanged) return;
    run('analysis', async signal => {
      const analysis = await analyzeText(text, language, signal);
      if (signal.aborted) return;
      const id = saveAnalysis({
        inputType: 'audio',
        inputPreview: text,
        transcript: text,
        audio: { filename: file.name, format: audio.format, duration_seconds: duration, size_bytes: file.size },
        language,
        output_lang: language,
        gemini: analysis,
      }, { requirePersistence: true });
      addToast('Audio investigation complete', 'success');
      navigate(`/results/${id}`);
    });
  }

  return (
    <AppShell>
      <div className="audio-workspace">
        <header className="audio-hero">
          <div className="audio-hero__copy">
            <span><AudioLines size={17} /> {t('nav_new_investigation', lang)}</span>
            <h1>{t('nav_audio', lang)}</h1>
            <p>Transcribe a recording, review what was said, and investigate its claims.</p>
          </div>
          <AudioWaveform analyser={analyser} working={recording || operation === 'transcription'} />
        </header>

        <div className="audio-workspace__grid">
          <section className="audio-panel" aria-labelledby="audio-source-heading">
            <header className="audio-panel__heading">
              <span className="audio-icon"><FileAudio size={20} /></span>
              <div><h2 id="audio-source-heading">Source audio</h2><p>WAV, MP3, M4A, OGG or WebM · Up to 20 MiB and 5 minutes</p></div>
            </header>

            <input
              ref={input}
              type="file"
              accept={AUDIO_EXTENSIONS.map(extension => `.${extension}`).join(',')}
              hidden
              onChange={event => {
                if (!busy && event.target.files[0]) selectFile(event.target.files[0]);
                event.target.value = '';
              }}
            />
            {audio ? (
              <div className="audio-preview" data-dragging={dragging}
                onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
                onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
                onDrop={handleDrop}>
                <div className="audio-preview__file">
                  <span className="audio-icon"><AudioLines size={18} /></span>
                  <div><strong>{file.name}</strong><small>{audio.format.toUpperCase()} · {fileSize(file.size)} · {duration != null ? formatAudioTime(duration) : 'Duration checked at transcription'}</small></div>
                  <button className="btn btn--ghost" type="button" aria-label="Remove audio" title="Remove audio" disabled={busy} onClick={() => {
                    setAudio(null);
                    setTranscript('');
                    setTranscriptLanguage('');
                    setError(null);
                  }}><X size={17} /></button>
                </div>
                {previewUrl && (
                  <audio key={previewUrl} controls preload="metadata" src={previewUrl} aria-label="Audio playback"
                    onLoadedMetadata={setPreviewDuration} onDurationChange={setPreviewDuration}
                    onError={() => setPreviewError(true)} />
                )}
                {previewError && <p className="audio-note">This browser could not preview the file. Transcription is still available.</p>}
              </div>
            ) : (
              <button className="audio-drop" data-dragging={dragging} type="button" disabled={busy}
                onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
                onDragLeave={() => setDragging(false)} onDrop={handleDrop}
                onClick={() => input.current.click()}>
                <span className="audio-icon"><Upload size={23} /></span>
                <strong>Drop an audio file here</strong>
                <span>or choose a file</span>
              </button>
            )}

            <div className="audio-source-actions">
              {audio && <button className="btn btn--secondary" type="button" disabled={busy} onClick={() => input.current.click()}><Upload size={16} /> Replace file</button>}
              {recording ? (
                <button className="btn audio-action" type="button" onClick={stopRecording}><Square size={15} /> Stop recording</button>
              ) : (
                <button className="btn btn--secondary" type="button" disabled={busy} onClick={() => { setError(null); startRecording(); }}><Mic size={16} /> Record audio</button>
              )}
              {recording && <span className="audio-recording"><span />Recording <time>{formatAudioTime(elapsed)}</time></span>}
              {phase === 'permission' && <span className="audio-note" role="status">Waiting for microphone permission…</span>}
              {phase === 'finishing' && <span className="audio-note" role="status">Preparing the recording…</span>}
            </div>
            {durationError && <AudioError>Audio must be between a quarter of a second and five minutes long.</AudioError>}
            {error?.section === 'audio' && <AudioError>{error.message}</AudioError>}
          </section>

          <section className="audio-panel audio-settings" aria-label="Transcription settings">
            <LanguageCards label="Spoken language" value={language} onChange={setLanguage} lang={lang} disabled={busy} />
            {operation === 'transcription' && <AudioStatus>Transcribing speech…</AudioStatus>}
            {error?.section === 'transcription' && <AudioError>{error.message}</AudioError>}
            <button className="btn audio-action audio-settings__submit" type="button" disabled={!audio || busy || durationError} onClick={handleTranscribe}>
              <AudioLines size={18} /> {transcriptLanguage ? 'Transcribe again' : 'Transcribe audio'}
            </button>
            <p className="audio-note">Transcription sends the selected audio to Groq.</p>
          </section>
        </div>

        {transcriptLanguage && (
          <form className="audio-panel audio-transcript" onSubmit={handleAnalyze}>
            <header className="audio-panel__heading">
              <span className="audio-icon"><FileText size={20} /></span>
              <div><h2><label htmlFor="audio-transcript">Review transcript</label></h2><p>Correct any transcription errors before investigating the claims.</p></div>
            </header>
            <textarea id="audio-transcript" ref={editor} value={transcript} lang={transcriptLanguage} disabled={busy}
              onChange={event => { setTranscript(event.target.value); setError(null); }} />
            {languageChanged && <p className="audio-note">Transcribe again to apply the selected language.</p>}
            {tooMuchText && <AudioError>Shorten the transcript to 10,000 characters before analysis.</AudioError>}
            {error?.section === 'transcript' && <AudioError>{error.message}</AudioError>}
            {operation === 'analysis' && <AudioStatus>Analyzing claims and evidence…</AudioStatus>}
            <div className="audio-transcript__footer">
              <span className="audio-note">{transcript.length.toLocaleString()} / {MAX_TRANSCRIPT_CHARS.toLocaleString()} characters</span>
              <button className="btn audio-action" type="submit" disabled={!transcript.trim() || busy || tooMuchText || languageChanged}><ScanLine size={18} /> Analyze transcript</button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
