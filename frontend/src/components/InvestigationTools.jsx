import { AudioLines, FileText, Image, Link2, ScanSearch } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useScrollReveal } from '../contexts/useScrollReveal.js';
import { t } from '../services/i18n.js';

const TOOLS = [
  { path: '/investigate/text', key: 'nav_text', icon: FileText, detail: 'Review claims in pasted articles, messages or statements.' },
  { path: '/investigate/url', key: 'nav_url', icon: Link2, detail: 'Extract the full text from an article and inspect its claims.' },
  { path: '/investigate/image', key: 'nav_image', icon: Image, detail: 'Read text from screenshots, documents and posters.' },
  { path: '/investigate/audio', key: 'nav_audio', icon: AudioLines, detail: 'Transcribe an audio clip and analyse the reviewed transcript.' },
];

export default function InvestigationTools({ lang }) {
  const gridRef = useScrollReveal();

  return (
    <div className="frost-tools" ref={gridRef}>
      {TOOLS.map(({ path, key, icon: Icon, detail }) => (
        <Link className="frost-tool" key={path} to={path}>
          <span className="frost-icon"><Icon size={22} strokeWidth={1.75} /></span>
          <h3>{t(key, lang)}</h3>
          <p>{detail}</p>
        </Link>
      ))}
    </div>
  );
}

export function OriginTool({ lang }) {
  return (
    <Link className="frost-origin-tool" to="/ai-detection">
      <span className="frost-icon"><ScanSearch size={23} /></span>
      <div><strong>{t('nav_ai_detect', lang)}</strong><p>Assess writing patterns for signs of AI generation.</p></div>
    </Link>
  );
}
