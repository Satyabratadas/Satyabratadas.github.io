import { useEffect, useRef } from 'react';

/**
 * ProximityText: Each character's variable font weight swells
 * smoothly when the mouse pointer is near it (Bricolage Grotesque's wght axis).
 */
export default function ProximityText({ text, accentWord }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;

    const chars = [...el.querySelectorAll('.prox-char')];
    const radius = 130;
    let centers = null; // read once, and again after a scroll or resize
    let frame = 0;
    let mouse = { x: -999, y: -999 };

    const rest = (charEl) => {
      charEl.style.fontVariationSettings = `'wght' 680`;
      charEl.style.color = '';
    };

    const draw = () => {
      frame = 0;
      centers ??= chars.map((c) => {
        const r = c.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      chars.forEach((charEl, i) => {
        const dist = Math.hypot(mouse.x - centers[i].x, mouse.y - centers[i].y);
        if (dist < radius) {
          // Scale weight from 680 to 880
          const intensity = 1 - dist / radius;
          charEl.style.fontVariationSettings = `'wght' ${Math.round(680 + intensity * intensity * 200)}`;
          charEl.style.color = '#ffffff';
        } else if (charEl.style.color) {
          rest(charEl);
        }
      });
    };

    const handleMouseMove = (e) => {
      mouse = { x: e.clientX, y: e.clientY };
      frame ||= requestAnimationFrame(draw);
    };
    const forget = () => {
      centers = null;
    };
    const handleMouseLeave = () => chars.forEach(rest);

    window.addEventListener('scroll', forget, { passive: true });
    window.addEventListener('resize', forget);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', forget);
      window.removeEventListener('resize', forget);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <span ref={containerRef} className="proximity-text-wrapper">
      <span className="sr-only">{text}</span>
      {text.split(' ').map((word, wordIdx) => {
        const isAccent = accentWord && word.toLowerCase().includes(accentWord.toLowerCase());
        if (isAccent) {
          return (
            <span key={wordIdx} aria-hidden="true" className="hero-word accent-serif" style={{ '--w': wordIdx, marginRight: '0.28em' }}>
              {word}{' '}
            </span>
          );
        }

        return (
          <span key={wordIdx} aria-hidden="true" className="hero-word" style={{ '--w': wordIdx, display: 'inline-block', whiteSpace: 'nowrap', marginRight: '0.28em' }}>
            {word.split('').map((char, charIdx) => (
              <span
                key={charIdx}
                className="prox-char"
                style={{
                  display: 'inline-block',
                  transition: 'color 0.15s ease',
                  fontVariationSettings: "'wght' 680",
                }}
              >
                {char}
              </span>
            ))}
          </span>
        );
      })}
    </span>
  );
}

