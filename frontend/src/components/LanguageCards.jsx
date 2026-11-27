import { useId } from 'react';
import { Check } from 'lucide-react';
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js';

const LANGUAGE_NAMES = { en: 'English', ta: 'Tamil', hi: 'Hindi' };

export default function LanguageCards({ value, onChange, label, lang = 'en', auto = false, disabled = false }) {
  const id = useId();

  return (
    <fieldset className="frost-languages" disabled={disabled}>
      <legend>{label}</legend>
      {auto && (
        <label className="frost-languages__auto">
          <input type="radio" name={id} checked={value === 'auto'} value="auto" onChange={() => onChange('auto')} />
          {t('lang_auto', lang)}
        </label>
      )}
      <div className="frost-languages__grid">
        {SUPPORTED_LANGUAGES.map(({ code, label: native, short }) => (
          <label className="frost-language" key={code}>
            <input type="radio" name={id} value={code} checked={value === code} onChange={() => onChange(code)} />
            <span className="frost-language__code" aria-hidden="true">{short}</span>
            <Check className="frost-language__check" size={15} aria-hidden="true" />
            <strong lang={code}>{native}</strong>
            {code !== 'en' && <small>{LANGUAGE_NAMES[code]}</small>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
