import { ChevronDown, CircleCheck, Globe2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import InvestigationTools, { OriginTool } from '../components/InvestigationTools.jsx';
import VeritasLogo from '../components/VeritasLogo.jsx';
import { EvidencePhoto } from '../components/WorkspaceHero.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useScrollReveal } from '../contexts/useScrollReveal.js';
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js';

export default function PublicLandingPage() {
  const { lang, setLang } = useLanguage();
  const previewRef = useScrollReveal();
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
            <ChevronDown size={14} aria-hidden="true" />
          </label>
          <Link to="/login" className="btn btn--secondary">{t('tab_sign_in', lang)}</Link>
        </nav>
      </header>
      <main>
        <section className="frost-public__hero evidence-cover">
          <div className="frost-public__hero-copy">
            <span className="frost-kicker">Fact-checking workspace</span>
            <h1>
              <span className="frost-public__title-line"><span>Follow the</span></span>{' '}
              <span className="frost-public__title-line"><em>evidence.</em></span>
            </h1>
            <p>Check claims in articles, screenshots, and recordings. See the sources behind each verdict.</p>
            <Link to="/overview" className="btn btn--primary">Open workspace</Link>
          </div>
          <EvidencePhoto priority="high" />
        </section>
        <section className="frost-public__tools" id="investigation-tools">
          <div className="frost-section-heading">
            <h2>What are you checking?</h2>
            <p>Text input supports English, Tamil, Hindi, and Tanglish.</p>
          </div>
          <InvestigationTools lang={lang} />
          <OriginTool lang={lang} />
        </section>
        <section className="frost-public__report-preview" ref={previewRef} aria-labelledby="public-report-preview-title">
          <div className="public-preview__copy">
            <h2 id="public-report-preview-title">See how a verdict was reached.</h2>
            <p>Compare evidence across claims, see where it comes from, and open the original passages.</p>
            <Link to="/overview" className="btn btn--primary">Start an investigation</Link>
          </div>
          <article className="public-preview__sheet">
            <header><h3>Example evidence review</h3><span><CircleCheck size={16} /> Supported</span></header>
            <blockquote>Chandrayaan-3 landed on the Moon on 23 August 2023.</blockquote>
            <div className="public-preview__meter" aria-hidden="true"><span /></div>
            <a href="https://www.isro.gov.in/Release_of_Chandrayaan-3_science_data_to_the_Scientific_Community.html" target="_blank" rel="noreferrer">ISRO science data release</a>
            <small>First-hand source · Supports the landing date</small>
          </article>
        </section>
      </main>
    </div>
  );
}
