import { useEffect, useRef, useState } from 'react';

function shouldPlay() {
  if (window.location.hash || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    return !sessionStorage.getItem('portfolio_intro_seen');
  } catch {
    return true;
  }
}

/**
 * Sagar Gupta style opening curtain:
 * Satyabrata Das is signed on in the Yellowtail cursive script face (stroke draw, then fill),
 * then the curtain slides up smoothly out of view.
 */
export default function IntroSplash() {
  const [visible, setVisible] = useState(shouldPlay);
  const [isLifting, setIsLifting] = useState(false);
  const curtainRef = useRef(null);

  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    let done = 0;
    root.classList.add('intro-playing');

    // A finger that lands on the curtain must not click what the curtain uncovers. Its touchend
    // still arrives here after the curtain has moved or gone, so the listener is never removed
    curtainRef.current.addEventListener('touchend', (e) => e.preventDefault());

    const leave = () => {
      if (done) return;
      setIsLifting(true);
      root.classList.remove('intro-playing');
      try {
        sessionStorage.setItem('portfolio_intro_seen', 'true');
      } catch {
        // private mode: the curtain simply plays again next time
      }
      done = setTimeout(() => setVisible(false), 700);
    };
    const timer = setTimeout(leave, 1250);
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    events.forEach((name) => window.addEventListener(name, leave, { once: true, passive: true }));

    return () => {
      clearTimeout(timer);
      clearTimeout(done);
      root.classList.remove('intro-playing');
      events.forEach((name) => window.removeEventListener(name, leave));
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      ref={curtainRef}
      aria-hidden="true"
      className="intro-splash"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 24px',
        background: '#0b1012',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        transition: 'transform 0.7s cubic-bezier(0.16, 1, 0.3, 1)',
        transform: isLifting ? 'translateY(-100%)' : 'translateY(0)',
        pointerEvents: isLifting ? 'none' : 'auto',
      }}
    >
      <svg
        className="intro-splash-name"
        viewBox="0 0 1000 240"
        preserveAspectRatio="xMidYMid meet"
        style={{
          width: 'min(88vw, 840px)',
          height: 'auto',
          overflow: 'visible',
        }}
      >
        <text
          x="500"
          y="160"
          textAnchor="middle"
          style={{
            fontFamily: "'Yellowtail', cursive",
            fontSize: '136px',
            fontWeight: 400,
            fill: '#f4f6f7',
            stroke: '#f4f6f7',
            strokeWidth: '1.6px',
            strokeLinecap: 'round',
          }}
        >
          Satyabrata Das
        </text>
      </svg>
      <p
        style={{
          fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
          fontSize: '12px',
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: '#8a97a0',
          marginTop: '6px',
        }}
      >
        Machine Learning Engineer
      </p>
    </div>
  );
}
