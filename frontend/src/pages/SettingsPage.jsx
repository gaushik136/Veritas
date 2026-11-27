// SettingsPage.jsx — VERITAS Settings
import React, { useState } from 'react';
import AppShell from '../components/AppShell.jsx';
import LanguageCards from '../components/LanguageCards.jsx';
import WorkspaceHero from '../components/WorkspaceHero.jsx';
import { useTheme } from '../contexts/ThemeContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { Sun, Moon, Monitor, Globe, User, Shield, Info, CheckCircle, Settings } from 'lucide-react';

export default function SettingsPage() {
  const { themePreference, setTheme } = useTheme();
  const { lang, setLang } = useLanguage();
  const { user, updateProfile } = useAuth();
  const { addToast } = useToast();

  const [displayName, setDisplayName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSaving(true);
    try {
      updateProfile({ name: displayName.trim() || 'Investigator' });
      addToast('Profile updated', 'success');
    } catch {
      addToast('Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  }

  const THEMES = [
    { key: 'dark', label: 'Dark', icon: <Moon size={16} />, desc: 'Dark interface, easier on the eyes' },
    { key: 'light', label: 'Light', icon: <Sun size={16} />, desc: 'Light interface, high contrast' },
    { key: 'system', label: 'System', icon: <Monitor size={16} />, desc: 'Follows your OS preference' },
  ];

  return (
    <AppShell>
      <div className="frost-workspace frost-settings">
        <WorkspaceHero title="Settings" subtitle="Manage your display, profile and workspace preferences." icon={Settings} eyebrow="Workspace preferences" />
        <div className="settings-grid">

        {/* Appearance */}
        <div className="card settings-card">
          <div className="card-header">
            <span className="card-title"><Sun size={14} /> Appearance</span>
          </div>
          <div className="card-body">
            <div className="theme-option-group">
              {THEMES.map(t => (
                <button
                  key={t.key}
                  className={`theme-option-btn${themePreference === t.key ? ' theme-option-btn--active' : ''}`}
                  aria-pressed={themePreference === t.key}
                  onClick={() => { setTheme(t.key); addToast(`Theme set to ${t.label}`, 'info'); }}
                  type="button"
                >
                  <span className="theme-option-icon">{t.icon}</span>
                  <span className="theme-option-label">{t.label}</span>
                  <span className="theme-option-desc">{t.desc}</span>
                  {themePreference === t.key && <CheckCircle size={14} className="theme-option-check" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Language */}
        <div className="card settings-card">
          <div className="card-header">
            <span className="card-title"><Globe size={14} /> Interface Language</span>
          </div>
          <div className="card-body">
            <LanguageCards value={lang} onChange={setLang} label="Display language" lang={lang} />
            <p className="settings-hint" style={{ marginTop: '0.75rem' }}>
              Analysis output language is set separately on each investigation page.
            </p>
          </div>
        </div>

        {/* Workspace Profile */}
        <div className="card settings-card">
          <div className="card-header">
            <span className="card-title"><User size={14} /> Workspace Profile</span>
          </div>
          <div className="card-body">
            <form onSubmit={handleSaveProfile}>
              <div className="form-field">
                <label className="field-label">Display Name</label>
                <input
                  className="input-field"
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  maxLength={60}
                />
              </div>
              {user?.email && (
                <div className="form-field">
                  <label className="field-label">Email</label>
                  <input className="input-field" type="email" value={user.email} disabled style={{ opacity: 0.6 }} />
                  <span className="settings-hint">Email cannot be changed in local workspace mode.</span>
                </div>
              )}
              <div className="form-field">
                <label className="field-label">Role</label>
                <input className="input-field" type="text" value={user?.role || 'Investigator'} disabled style={{ opacity: 0.6 }} />
              </div>
              <div style={{ marginTop: '1rem' }}>
                <button className="btn btn--primary btn--sm" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Application Preferences */}
        <div className="card settings-card">
          <div className="card-header">
            <span className="card-title"><Shield size={14} /> Application Preferences</span>
          </div>
          <div className="card-body">
            <div className="pref-row">
              <div>
                <div className="pref-label">Auto-detect language</div>
                <div className="pref-desc">Automatically detect the language of submitted content</div>
              </div>
              <span className="badge badge--blue">Default</span>
            </div>
            <div className="pref-row">
              <div>
                <div className="pref-label">Save investigation history</div>
                <div className="pref-desc">Store results locally (up to 50 investigations)</div>
              </div>
              <span className="badge badge--blue">Default</span>
            </div>
            <div className="pref-row">
              <div>
                <div className="pref-label">Reduced motion</div>
                <div className="pref-desc">Respect system accessibility preference for motion</div>
              </div>
              <span className="badge badge--slate">System</span>
            </div>
          </div>
        </div>

        {/* About VERITAS */}
        <div className="card settings-card settings-card--wide">
          <div className="card-header">
            <span className="card-title"><Info size={14} /> About VERITAS</span>
          </div>
          <div className="card-body">
            <div className="about-row">
              <div className="about-block">
                <div className="about-label">Version</div>
                <div className="about-val">2.0.0</div>
              </div>
              <div className="about-block">
                <div className="about-label">Platform</div>
                <div className="about-val">VERITAS Intelligence Platform</div>
              </div>
              <div className="about-block">
                <div className="about-label">Architecture</div>
                <div className="about-val">React + FastAPI + Groq LLM</div>
              </div>
            </div>
            <div className="about-desc">
              <p>VERITAS is an information-integrity platform for analyzing claims, investigating sources, and detecting misinformation. It uses a multi-stage AI pipeline combining large language model analysis, optical character recognition, and probabilistic AI-origin detection.</p>
              <p style={{ marginTop: '0.75rem' }}>All analysis is performed against the model's knowledge base at inference time. VERITAS does not perform real-time web searches unless article content is explicitly provided via URL extraction.</p>
            </div>
            <div className="alert-banner alert-banner--warning" style={{ marginTop: '1rem' }}>
              <Shield size={14} style={{ flexShrink: 0 }} />
              <span>VERITAS reports are analytical assessments for research purposes only. They are not legal evidence and should not replace expert human review.</span>
            </div>
          </div>
        </div>
      </div>
      </div>
    </AppShell>
  );
}
