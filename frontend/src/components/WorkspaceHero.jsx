import { Check, ScanLine } from 'lucide-react';

export function FrostGraphic({ icon: Icon = ScanLine }) {
  return (
    <div className="frost-graphic" aria-hidden="true">
      <div className="frost-graphic__grid" />
      <div className="frost-graphic__orbit frost-graphic__orbit--outer" />
      <div className="frost-graphic__orbit frost-graphic__orbit--inner" />
      <div className="frost-graphic__mark"><Icon size={29} strokeWidth={1.55} /></div>
      <span className="frost-graphic__satellite frost-graphic__satellite--upper"><Check size={13} /></span>
      <span className="frost-graphic__satellite frost-graphic__satellite--lower" />
    </div>
  );
}

export function Snowfall() {
  return (
    <div className="frost-snow" aria-hidden="true">
      {[9, 29, 48, 68, 83, 96].map((left, index) => (
        <i key={left} style={{ '--snow-left': `${left}%`, '--snow-delay': `${index * -2.15}s`, '--snow-size': `${2 + index % 3}px` }} />
      ))}
    </div>
  );
}

export default function WorkspaceHero({ title, subtitle, icon, eyebrow = 'Investigation workspace' }) {
  return (
    <header className="workspace-hero">
      <div className="workspace-hero__copy">
        <span className="frost-kicker">{eyebrow}</span>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <FrostGraphic icon={icon} />
    </header>
  );
}

export function ScanStatus({ children }) {
  return (
    <div className="frost-status" role="status">
      <span className="frost-status__track" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
