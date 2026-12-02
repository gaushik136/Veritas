import { useEffect, useRef } from 'react';
import { ScanLine } from 'lucide-react';

export function EvidencePhoto({ priority } = {}) {
  const mediaRef = useRef(null);

  useEffect(() => {
    const media = mediaRef.current;
    const motion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let frame;

    function reset() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      media.style.removeProperty('--photo-x');
      media.style.removeProperty('--photo-y');
    }

    function move(event) {
      if (!motion.matches || event.pointerType === 'touch') return;
      if (frame !== undefined) cancelAnimationFrame(frame);
      const { clientX, clientY } = event;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        const { left, top, width, height } = media.getBoundingClientRect();
        if (!width || !height) return;
        const x = (clientX - left) / width - 0.5;
        const y = (clientY - top) / height - 0.5;
        media.style.setProperty('--photo-x', `${-x * Math.min(width * 0.075, 54)}px`);
        media.style.setProperty('--photo-y', `${-y * Math.min(height * 0.075, 34)}px`);
      });
    }

    media.addEventListener('pointermove', move, { passive: true });
    media.addEventListener('pointerleave', reset);
    motion.addEventListener('change', reset);
    return () => {
      media.removeEventListener('pointermove', move);
      media.removeEventListener('pointerleave', reset);
      motion.removeEventListener('change', reset);
      reset();
    };
  }, []);

  return (
    <div className="evidence-cover__media" ref={mediaRef}>
      <img className="evidence-cover__image" src="/evidence-desk-ice.webp" alt=""
        width="1536" height="1024" decoding="async" fetchpriority={priority} />
    </div>
  );
}

export default function WorkspaceHero({ title, subtitle, icon: Icon = ScanLine, children }) {
  return (
    <header className={`workspace-hero${children ? ' workspace-hero--with-visual' : ''}`}>
      <div className="workspace-hero__copy">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children || <div className="workspace-hero__symbol" aria-hidden="true"><Icon size={31} strokeWidth={1.4} /></div>}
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
