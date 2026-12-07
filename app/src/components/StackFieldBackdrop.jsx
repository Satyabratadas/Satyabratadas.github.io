import React, { useEffect, useRef } from 'react';

const devicon = (path) => `https://cdn.jsdelivr.net/gh/devicons/devicon/icons/${path}.svg`;

const solanaSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 397 311" fill="none"><path d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7zM64.6 3.8C67 1.4 70.3 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1L333.1 73.8c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8zm267.8 117c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-63-62.7z" fill="%2314F195"/></svg>`;

const LEFT_TILES = [
  { name: 'Python', icon: devicon('python/python-original') },
  { name: 'PyTorch', icon: devicon('pytorch/pytorch-original') },
  { name: 'OpenCV', icon: devicon('opencv/opencv-original') },
  { name: 'Docker', icon: devicon('docker/docker-original') },
  { name: 'Solana', icon: solanaSvg },
  { name: 'Linux', icon: devicon('linux/linux-original') },
];

const RIGHT_TILES = [
  { name: 'FastAPI', icon: devicon('fastapi/fastapi-original') },
  { name: 'TypeScript', icon: devicon('typescript/typescript-original') },
  { name: 'C++', icon: devicon('cplusplus/cplusplus-original') },
  { name: 'React', icon: devicon('react/react-original') },
  { name: 'PostgreSQL', icon: devicon('postgresql/postgresql-original') },
  { name: 'Git', icon: devicon('git/git-original') },
];

const TILES = [
  ...LEFT_TILES.map((t, i) => ({ ...t, side: 'left', idx: i })),
  ...RIGHT_TILES.map((t, i) => ({ ...t, side: 'right', idx: i })),
];

const SIZE = 40;
const R = SIZE / 2 + 2; // collision radius
const RAIL_GAP = 72;
const RETURN_AFTER = 1400; // ms of calm before a thrown tile floats home

/**
 * Tech-stack tiles on the side rails, as little physics toys:
 * grab & throw them, they spin, bounce off the screen edges and each other,
 * then float back to their rail spot. Hover tilts them in 3D and shows the name.
 */
export default function StackFieldBackdrop() {
  const rootRef = useRef(null);
  const tileRefs = useRef([]);

  useEffect(() => {
    const root = rootRef.current;
    const els = tileRefs.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = window.innerWidth;
    let H = window.innerHeight;
    let raf = 0;
    let running = true;
    let last = performance.now();
    const cursor = { x: -9999, y: -9999 };

    const homeOf = (t) => ({
      x: t.side === 'left' ? 24 : W - 24 - SIZE,
      y: (t.side === 'left' ? 0.12 : 0.16) * H + t.idx * RAIL_GAP,
    });

    const bodies = TILES.map((t, i) => {
      const h = homeOf(t);
      return {
        t,
        el: els[i],
        x: h.x,
        y: h.y,
        vx: 0,
        vy: 0,
        a: 0, // rotation (deg)
        va: 0,
        tiltX: 0,
        tiltY: 0,
        tx: 0, // tilt targets
        ty: 0,
        drag: null,
        free: false, // knocked out of its rail slot
        calmSince: 0,
        phase: i * 0.7,
      };
    });

    function step(now) {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const f = dt * 60; // frame-normalised factor

      for (const b of bodies) {
        const h = homeOf(b.t);
        const bob = reduced ? 0 : Math.sin(now * 0.0012 + b.phase) * 5;

        if (b.drag) {
          // follow the pointer; velocity comes from pointer motion
          const nx = b.drag.px - b.drag.ox;
          const ny = b.drag.py - b.drag.oy;
          b.vx = (nx - b.x) / Math.max(f, 0.5);
          b.vy = (ny - b.y) / Math.max(f, 0.5);
          b.x = nx;
          b.y = ny;
          b.va += (b.vx * 0.6 - b.va) * 0.2;
        } else if (b.free) {
          // flying: light drag, spin decays, bounce off edges
          b.vx *= Math.pow(0.955, f);
          b.vy *= Math.pow(0.955, f);
          b.va *= Math.pow(0.97, f);
          b.x += b.vx * f;
          b.y += b.vy * f;
          const minX = 6;
          const maxX = W - SIZE - 6;
          const minY = 70;
          const maxY = H - SIZE - 6;
          if (b.x < minX) { b.x = minX; b.vx = Math.abs(b.vx) * 0.72; b.va += b.vy * 0.8; }
          if (b.x > maxX) { b.x = maxX; b.vx = -Math.abs(b.vx) * 0.72; b.va -= b.vy * 0.8; }
          if (b.y < minY) { b.y = minY; b.vy = Math.abs(b.vy) * 0.72; b.va -= b.vx * 0.8; }
          if (b.y > maxY) { b.y = maxY; b.vy = -Math.abs(b.vy) * 0.72; b.va += b.vx * 0.8; }

          const speed = Math.hypot(b.vx, b.vy);
          if (speed > 2) b.calmSince = now;
          if (now - b.calmSince > RETURN_AFTER) {
            // float home on a soft spring
            const k = 0.06;
            b.vx += (h.x - b.x) * k * f;
            b.vy += (h.y + bob - b.y) * k * f;
            b.vx *= Math.pow(0.82, f);
            b.vy *= Math.pow(0.82, f);
            b.a += (0 - b.a) * 0.08 * f;
            if (Math.hypot(h.x - b.x, h.y + bob - b.y) < 1.5 && speed < 0.4) b.free = false;
          }
        } else {
          // resting on the rail: bob, and lean toward a nearby cursor
          let lx = 0;
          let ly = 0;
          const dx = cursor.x - (h.x + SIZE / 2);
          const dy = cursor.y - (h.y + SIZE / 2);
          const d = Math.hypot(dx, dy);
          if (d < 130 && d > 0) {
            const pull = (1 - d / 130) * 9;
            lx = (dx / d) * pull;
            ly = (dy / d) * pull;
          }
          b.x += (h.x + lx - b.x) * 0.15 * f;
          b.y += (h.y + bob + ly - b.y) * 0.15 * f;
          b.vx = 0;
          b.vy = 0;
          b.a += ((reduced ? 0 : Math.sin(now * 0.0009 + b.phase) * 2) - b.a) * 0.1 * f;
          b.va = 0;
        }
        b.a += b.va * f;
        b.tiltX += (b.tx - b.tiltX) * 0.2 * f;
        b.tiltY += (b.ty - b.tiltY) * 0.2 * f;
      }

      // tile-vs-tile collisions (12 tiles -> 66 pairs, cheap)
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const p = bodies[i];
          const q = bodies[j];
          if (!p.free && !p.drag && !q.free && !q.drag) continue;
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d >= R * 2) continue;
          const nx = dx / d;
          const ny = dy / d;
          const overlap = R * 2 - d;
          const pm = p.drag ? 0 : 1; // dragged tile acts like an immovable hand
          const qm = q.drag ? 0 : 1;
          const tot = pm + qm || 1;
          p.x -= nx * overlap * (pm / tot);
          p.y -= ny * overlap * (pm / tot);
          q.x += nx * overlap * (qm / tot);
          q.y += ny * overlap * (qm / tot);
          const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
          if (rel < 0) {
            const imp = -1.8 * rel / tot;
            if (pm) { p.vx -= imp * nx * pm; p.vy -= imp * ny * pm; p.va -= imp * 2; }
            if (qm) { q.vx += imp * nx * qm; q.vy += imp * ny * qm; q.va += imp * 2; }
          }
          // a hit knocks a resting tile out of its slot
          for (const b of [p, q]) {
            if (!b.free && !b.drag) {
              b.free = true;
              b.calmSince = now;
            }
          }
          if (p.free) p.calmSince = now;
          if (q.free) q.calmSince = now;
        }
      }

      for (const b of bodies) {
        if (!b.el) continue;
        b.el.style.transform =
          `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) perspective(300px) ` +
          `rotateX(${b.tiltX.toFixed(1)}deg) rotateY(${b.tiltY.toFixed(1)}deg) rotate(${b.a.toFixed(1)}deg)` +
          (b.drag ? ' scale(1.15)' : '');
      }
      raf = requestAnimationFrame(step);
    }

    // --- input -------------------------------------------------------------
    const bodyOf = (el) => bodies.find((b) => b.el === el);

    function onDown(e) {
      const b = bodyOf(e.currentTarget);
      if (!b) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic or already-released pointer */
      }
      b.drag = { px: e.clientX, py: e.clientY, ox: e.clientX - b.x, oy: e.clientY - b.y };
      b.free = true;
      b.tx = 0;
      b.ty = 0;
      b.el.classList.add('is-dragging');
      root.classList.add('was-dragged');
    }
    function onMove(e) {
      cursor.x = e.clientX;
      cursor.y = e.clientY;
      for (const b of bodies) {
        if (b.drag) {
          b.drag.px = e.clientX;
          b.drag.py = e.clientY;
        }
      }
    }
    function onUp() {
      for (const b of bodies) {
        if (!b.drag) continue;
        b.drag = null;
        // clamp the throw so tiles don't teleport
        const s = Math.hypot(b.vx, b.vy);
        if (s > 38) {
          b.vx *= 38 / s;
          b.vy *= 38 / s;
        }
        b.calmSince = performance.now();
        b.el.classList.remove('is-dragging');
      }
    }
    function onHover(e) {
      const b = bodyOf(e.currentTarget);
      if (!b || b.drag) return;
      const r = e.currentTarget.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      b.ty = px * 40;
      b.tx = -py * 40;
    }
    function onLeave(e) {
      const b = bodyOf(e.currentTarget);
      if (!b) return;
      b.tx = 0;
      b.ty = 0;
    }
    function onResize() {
      W = window.innerWidth;
      H = window.innerHeight;
    }
    function onVis() {
      const was = running;
      running = !document.hidden;
      if (running && !was) {
        last = performance.now();
        raf = requestAnimationFrame(step);
      }
    }

    for (const el of els) {
      if (!el) continue;
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onHover);
      el.addEventListener('pointerleave', onLeave);
    }
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    raf = requestAnimationFrame(step);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      for (const el of els) {
        if (!el) continue;
        el.removeEventListener('pointerdown', onDown);
        el.removeEventListener('pointermove', onHover);
        el.removeEventListener('pointerleave', onLeave);
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="sagar-stackfield-backdrop"
      style={{ position: 'fixed', inset: 0, zIndex: 40, pointerEvents: 'none', overflow: 'hidden' }}
    >
      {TILES.map((tile, i) => (
        <div
          key={tile.name}
          ref={(el) => (tileRefs.current[i] = el)}
          className={`sagar-stack-tile stack-toy stack-toy--${tile.side}`}
        >
          <img src={tile.icon} alt="" width={20} height={20} loading="lazy" draggable={false} />
          <span className="stack-toy-label">
            {tile.name}
            <small>drag &amp; throw</small>
          </span>
        </div>
      ))}
    </div>
  );
}
