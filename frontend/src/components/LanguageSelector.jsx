/**
 * LanguageSelector — compact pill-style language switcher
 * Displays native script names. Integrates into the Navbar.
 */
import { LANGUAGES, t } from '../services/i18n.js'
import { useLanguage } from '../contexts/LanguageContext.jsx'

export default function LanguageSelector() {
  const { lang, setLang } = useLanguage()

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        background: 'var(--bg-muted)',
        borderRadius: 'var(--radius-full)',
        padding: '3px 6px',
      }}
      role="group"
      aria-label={t('lang_label', lang)}
    >
      {LANGUAGES.map(l => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLang(l.code)}
          aria-pressed={lang === l.code}
          title={l.label}
          style={{
            border: 'none',
            background: lang === l.code ? 'var(--surface)' : 'transparent',
            color: lang === l.code ? 'var(--text)' : 'var(--text-secondary)',
            fontWeight: lang === l.code ? 700 : 500,
            fontSize: '0.78rem',
            padding: '3px 10px',
            borderRadius: 'var(--radius-full)',
            cursor: 'pointer',
            boxShadow: lang === l.code ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
            transition: 'all 0.15s ease',
            lineHeight: 1.5,
            fontFamily: 'var(--font-sans)',
            whiteSpace: 'nowrap',
          }}
        >
          {l.nativeLabel}
        </button>
      ))}
    </div>
  )
}
