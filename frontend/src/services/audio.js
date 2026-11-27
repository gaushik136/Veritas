export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
export const MAX_AUDIO_SECONDS = 5 * 60;
export const MIN_AUDIO_SECONDS = 0.25;
export const MAX_TRANSCRIPT_CHARS = 10000;
export const AUDIO_EXTENSIONS = ['wav', 'mp3', 'm4a', 'ogg', 'webm'];

export function getAudioFormat(file) {
  const format = file.name.split('.').pop().toLowerCase();
  if (!file.name.includes('.') || !AUDIO_EXTENSIONS.includes(format)) {
    throw new Error('Choose a WAV, MP3, M4A, OGG or WebM audio file.');
  }
  if (!file.size) throw new Error('The audio file is empty.');
  if (file.size > MAX_AUDIO_BYTES) throw new Error('Audio must be 20 MiB or smaller.');
  return format;
}

export function formatAudioTime(seconds) {
  if (seconds < 1 && seconds > 0) return `${seconds.toFixed(1)} s`;
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
