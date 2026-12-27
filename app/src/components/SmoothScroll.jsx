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
            // Cancelling the click also cancels the URL change, so record the section here:
            // Back then returns to the previous one, and the address can be copied or reloaded
            if (window.location.hash !== id) window.history.pushState(null, '', id);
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

    // Back and Forward: the browser restores the position itself, but a smooth scroll
    // still in flight would carry the page past it, so drop that scroll
    const handlePopState = () => {
      lenis.stop();
      lenis.start();
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      cancelAnimationFrame(animationFrameId);
      document.removeEventListener('click', handleAnchorClick);
      window.removeEventListener('popstate', handlePopState);
      lenis.destroy();
      lenisRef.current = null;
      window.lenis = null;
    };
  }, []);

  return children;
}
