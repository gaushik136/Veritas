import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  SearchCheck,
  BarChart3,
  Globe,
  AlertCircle,
} from 'lucide-react'
import VeritasLogo from '../components/VeritasLogo.jsx'
import { Snowfall } from '../components/WorkspaceHero.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useLanguage } from '../contexts/LanguageContext.jsx'
import { useToast } from '../contexts/ToastContext.jsx'
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js'

export default function LoginPage() {
  const { lang, setLang } = useLanguage()
  const { signIn } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [mode, setMode] = useState('signin') // 'signin' | 'register'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [forgotOpen, setForgotOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')

  function validateAndSubmit(e) {
    e.preventDefault()
    setError('')

    const cleanEmail = email.trim()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    if (mode === 'register') {
      if (!name.trim()) {
        setError('Please enter your full name.')
        return
      }
      if (password !== confirmPw) {
        setError('Passwords do not match.')
        return
      }
    }

    signIn({ email: cleanEmail, name: mode === 'register' ? name : '', remember })
    addToast(
      mode === 'register'
        ? 'Local investigator profile created.'
        : 'Signed in to VERITAS workspace.',
      'success'
    )
    const destination = location.state?.from
    navigate(destination ? { pathname: destination.pathname, search: destination.search, hash: destination.hash } : '/overview', { replace: true })
  }

  function handleForgotSubmit(e) {
    e.preventDefault()
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      addToast('Enter a valid email address.', 'error')
      return
    }
    setForgotOpen(false)
    setResetEmail('')
    addToast('Password reset requires backend authentication service.', 'info')
  }

  return (
    <div className="login-page">
      <header className="login-topbar">
        <Link to="/" aria-label="VERITAS home"><VeritasLogo size={32} subtitle={t('brand_subtitle', lang)} /></Link>
        <div style={{ display: 'flex', gap: 6 }}>
          {SUPPORTED_LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              className={`btn btn--sm ${lang === l.code ? 'btn--primary' : 'btn--ghost'}`}
              aria-pressed={lang === l.code}
            >
              {l.short}
            </button>
          ))}
        </div>
      </header>

      <main className="login-container">
        {/* Left Hero Column */}
        <section className="login-hero arctic-banner">
          <Snowfall />
          <div className="login-hero__copy">
          <h1 className="login-hero__headline">
            <span>{t('login_h_1', lang)}</span>
            <span className="login-hero__crimson">{t('login_h_2', lang)}</span>
            <span>{t('login_h_3', lang)}</span>
          </h1>
          <p className="login-hero__desc">{t('login_desc', lang)}</p>

          <div className="login-features">
            <div className="login-feature">
              <span className="login-feature__icon"><ShieldCheck size={16} /></span>
              <span>{t('feat_claim', lang)}</span>
            </div>
            <div className="login-feature">
              <span className="login-feature__icon"><SearchCheck size={16} /></span>
              <span>{t('feat_source', lang)}</span>
            </div>
            <div className="login-feature">
              <span className="login-feature__icon"><BarChart3 size={16} /></span>
              <span>{t('feat_evidence', lang)}</span>
            </div>
            <div className="login-feature">
              <span className="login-feature__icon"><Globe size={16} /></span>
              <span>{t('feat_multilang', lang)}</span>
            </div>
          </div>
          </div>
        </section>

        {/* Right Auth Card */}
        <section className="login-card">
          <div className="login-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`login-tab ${mode === 'signin' ? 'is-active' : ''}`}
              onClick={() => { setMode('signin'); setError('') }}
            >
              {t('tab_sign_in', lang)}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`login-tab ${mode === 'register' ? 'is-active' : ''}`}
              onClick={() => { setMode('register'); setError('') }}
            >
              {t('tab_create_account', lang)}
            </button>
          </div>

          <h2 className="login-card__title">
            {mode === 'signin' ? t('welcome_title', lang) : t('register_title', lang)}
          </h2>
          <p className="login-card__sub">
            {mode === 'signin' ? t('welcome_sub', lang) : t('register_sub', lang)}
          </p>

          {error && (
            <div className="alert-banner alert-banner--error" style={{ marginBottom: 14 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={validateAndSubmit} noValidate>
            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">{t('full_name', lang)}</label>
                <div className="input-icon-wrap">
                  <User size={15} className="input-icon-wrap__left" />
                  <input
                    type="text"
                    className="input-field input-icon-wrap__input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Investigator Name"
                    autoComplete="name"
                  />
                </div>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">{t('email_label', lang)}</label>
              <div className="input-icon-wrap">
                <Mail size={15} className="input-icon-wrap__left" />
                <input
                  type="email"
                  className="input-field input-icon-wrap__input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="investigator@veritas.org"
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">{t('password_label', lang)}</label>
              <div className="input-icon-wrap">
                <Lock size={15} className="input-icon-wrap__left" />
                <input
                  type={showPw ? 'text' : 'password'}
                  className="input-field input-icon-wrap__input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  className="input-icon-wrap__right"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">{t('confirm_password', lang)}</label>
                <div className="input-icon-wrap">
                  <Lock size={15} className="input-icon-wrap__left" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    className="input-field input-icon-wrap__input"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="••••••••••••"
                    autoComplete="new-password"
                  />
                </div>
              </div>
            )}

            {mode === 'signin' && (
              <div className="login-row">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  <span>{t('remember_me', lang)}</span>
                </label>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setForgotOpen(true)}
                >
                  {t('forgot_password', lang)}
                </button>
              </div>
            )}

            <button
              type="submit"
              className="btn btn--primary"
              style={{ width: '100%', padding: '11px 16px', marginTop: mode === 'register' ? 8 : 0 }}
            >
              <span>{mode === 'signin' ? t('sign_in_btn', lang) : t('create_account_btn', lang)}</span>
            </button>
          </form>

          <div className="login-preview-note">
            {t('auth_preview_notice', lang)}
          </div>
        </section>
      </main>

      {forgotOpen && (
        <div className="modal-backdrop" onClick={() => setForgotOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 6px' }}>{t('forgot_password', lang)}</h3>
            <p style={{ margin: '0 0 16px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Enter your email address. Note: automated password recovery requires backend authentication integration.
            </p>
            <form onSubmit={handleForgotSubmit}>
              <input
                type="email"
                className="input-field"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="investigator@veritas.org"
                style={{ marginBottom: 14 }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setForgotOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary btn--sm">
                  Request Reset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
