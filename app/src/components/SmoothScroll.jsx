import { useEffect, useRef } from 'react';
import Lenis from 'lenis';

export default function SmoothScroll({ children }) {
  const lenisRef = useRef(null);

  useEffect(() => {
    // Initialize Lenis smooth scroll
    const lenis = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
      wheelMultiplier: 1.05,
      touchMultiplier: 1.2,
      syncTouch: false,
    });
    lenisRef.current = lenis;
    window.lenis = lenis;

    let animationFrameId;
    function raf(time) {
      lenis.raf(time);
      animationFrameId = requestAnimationFrame(raf);
    }
    animationFrameId = requestAnimationFrame(raf);

    // Smooth scroll for anchor clicks
    const handleAnchorClick = (e) => {
      const target = e.target.closest('a[href^="#"]');
      if (target) {
        const id = target.getAttribute('href');
        if (id && id !== '#') {
          const el = document.querySelector(id);
          if (el) {
            e.preventDefault();
            // Measured from the real scroll position: Lenis's own can lag a frame behind a native jump
            lenis.scrollTo(el.getBoundingClientRect().top + window.scrollY - 70, {
              duration: 1.2,
              immediate: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
              onComplete: () => {
                // A card reached from a skill or from the hero shows which one it is
                if (!el.matches('.timeline-item, .project-card, .hack-card')) return;
                el.classList.add('is-found');
                setTimeout(() => el.classList.remove('is-found'), 1900);
              },
            });
          }
        }
      }
    };

    document.addEventListener('click', handleAnchorClick);

    return () => {
      cancelAnimationFrame(animationFrameId);
      document.removeEventListener('click', handleAnchorClick);
      lenis.destroy();
      lenisRef.current = null;
      window.lenis = null;
    };
  }, []);

  return children;
}
