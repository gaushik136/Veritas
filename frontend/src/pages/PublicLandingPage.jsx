import { Fingerprint, Globe2, ScanLine } from 'lucide-react';
import { Link } from 'react-router-dom';
import InvestigationTools, { OriginTool } from '../components/InvestigationTools.jsx';
import VeritasLogo from '../components/VeritasLogo.jsx';
import { Snowfall } from '../components/WorkspaceHero.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js';

export default function PublicLandingPage() {
  const { lang, setLang } = useLanguage();
  return (
    <div className="frost-public">
      <header className="frost-public__nav">
        <Link to="/" aria-label="VERITAS home"><VeritasLogo size={34} /></Link>
        <nav aria-label="Landing navigation">
          <a href="#investigation-tools">Investigation tools</a>
          <label className="frost-public__language">
            <Globe2 size={17} aria-hidden="true" />
            <select value={lang} onChange={event => setLang(event.target.value)} aria-label="Interface language">
              {SUPPORTED_LANGUAGES.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
            </select>
          </label>
          <Link to="/login" className="btn btn--secondary">{t('tab_sign_in', lang)}</Link>
        </nav>
      </header>
      <main>
        <section className="frost-public__hero arctic-banner">
          <Snowfall />
          <div className="frost-public__hero-copy">
            <span className="frost-kicker"><Fingerprint size={17} /> Information verification</span>
            <h1>Investigate<br />with clarity.</h1>
            <p>Turn articles, screenshots and recordings into claim-by-claim reports with evidence you can review.</p>
            <Link to="/overview" className="btn btn--primary"><ScanLine size={18} /> Open workspace</Link>
          </div>
        </section>
        <section className="frost-public__tools" id="investigation-tools">
          <div className="frost-section-heading">
            <h2>Choose what to investigate</h2>
            <p>Work in English, தமிழ் or हिन्दी.</p>
          </div>
          <InvestigationTools lang={lang} />
          <OriginTool lang={lang} />
        </section>
      </main>
    </div>
  );
}
