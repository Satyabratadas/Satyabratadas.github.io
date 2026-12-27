import { useEffect, useRef } from 'react';

export default function ScrollProgress() {
  const ref = useRef(null);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = 0;
      const total = document.documentElement.scrollHeight - window.innerHeight;
      const done = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
      ref.current.style.transform = `scaleX(${done})`;
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(draw);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return <div ref={ref} className="scroll-progress" aria-hidden="true" />;
}
