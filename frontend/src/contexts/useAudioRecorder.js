import { useEffect, useRef, useState } from 'react';
import { MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS } from '../services/audio.js';

const RECORDING_TYPES = [
  ['audio/webm;codecs=opus', 'webm'],
  ['audio/ogg;codecs=opus', 'ogg'],
  ['audio/mp4', 'm4a'],
];

function release(session) {
  if (!session) return;
  clearInterval(session.clock);
  clearTimeout(session.limit);
  session.stream?.getTracks().forEach(track => track.stop());
  session.context?.close().catch(() => {});
}

export function useAudioRecorder({ onRecord, onError }) {
  const current = useRef(null);
  const [phase, setPhase] = useState('idle');
  const [elapsed, setElapsed] = useState(0);
  const [analyser, setAnalyser] = useState(null);

  useEffect(() => () => {
    const session = current.current;
    current.current = null;
    release(session);
  }, []);

  function stopRecording() {
    const session = current.current;
    if (session?.recorder?.state !== 'recording') return;
    session.stoppedAt = performance.now();
    clearInterval(session.clock);
    clearTimeout(session.limit);
    setPhase('finishing');
    session.recorder.stop();
  }

  async function startRecording() {
    if (current.current) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      onError('Microphone recording requires a supported browser on HTTPS or localhost.');
      return;
    }
    const format = RECORDING_TYPES.find(([mime]) => MediaRecorder.isTypeSupported(mime));
    if (!format) {
      onError('This browser cannot record a supported audio format. You can upload an audio file.');
      return;
    }

    const [mimeType, extension] = format;
    const session = { chunks: [], bytes: 0 };
    current.current = session;
    setElapsed(0);
    setPhase('permission');

    function finish(error) {
      release(session);
      if (current.current !== session) return;
      current.current = null;
      setAnalyser(null);
      setPhase('idle');
      if (error) {
        onError(error);
        return;
      }
      const duration = ((session.stoppedAt ?? performance.now()) - session.startedAt) / 1000;
      const file = new File(session.chunks, `Recording.${extension}`, { type: session.recorder.mimeType || mimeType });
      onRecord(file, duration);
    }

    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (current.current !== session) {
        release(session);
        return;
      }

      const recorder = new MediaRecorder(session.stream, { mimeType });
      session.recorder = recorder;
      recorder.ondataavailable = ({ data }) => {
        if (current.current !== session || !data.size) return;
        session.bytes += data.size;
        if (session.bytes > MAX_AUDIO_BYTES) {
          session.error = 'The recording exceeded 20 MiB. Try a shorter recording.';
          stopRecording();
          return;
        }
        session.chunks.push(data);
      };
      recorder.onerror = () => finish('The recording could not be completed. Please try again.');
      recorder.onstop = () => finish(session.error);
      recorder.start(1000);
      session.startedAt = performance.now();
      session.clock = setInterval(() => setElapsed((performance.now() - session.startedAt) / 1000), 200);
      session.limit = setTimeout(stopRecording, (MAX_AUDIO_SECONDS - 0.25) * 1000);
      setPhase('recording');
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
          const context = new AudioContext();
          session.context = context;
          const node = context.createAnalyser();
          node.fftSize = 1024;
          context.createMediaStreamSource(session.stream).connect(node);
          context.resume().catch(() => {});
          setAnalyser(node);
        }
      } catch {
        // Recording remains available if a live waveform cannot be displayed.
      }
    } catch (error) {
      const message = error.name === 'NotAllowedError'
        ? 'Microphone access was denied. Allow it in your browser settings or upload an audio file.'
        : 'The microphone could not be started. Check your device or upload an audio file.';
      finish(message);
    }
  }

  return { phase, elapsed, analyser, startRecording, stopRecording };
}
