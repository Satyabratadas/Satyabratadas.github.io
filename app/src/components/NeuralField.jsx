import { useEffect, useRef } from 'react';

/**
 * Animated "neural constellation" background for the classic site.
 * - drifting nodes on 3 depth layers with scroll parallax
 * - nearby nodes link up; signal pulses hop node-to-node like a firing network
 * - cursor acts as a lens (links to the cursor, gentle repel, soft spotlight)
 * - click sends a ripple through the field
 * - in the hero, a few points are followed like tracked features: corner brackets, an id, the live position,
 *   coordinate ticks along the edges and a slow scan line
 * - tint follows the section you're reading; dimmed below the hero so text stays readable
 * Respects prefers-reduced-motion (static frame) and pauses when the tab is hidden.
 */

// section id -> RGB tint
const SECTION_TINT = {
  home: [96, 165, 250],
  about: [56, 189, 248],
  education: [129, 140, 248],
  experience: [74, 222, 128],
  skills: [167, 139, 250],
  hackathons: [251, 191, 36],
  projects: [34, 211, 238],
  contact: [244, 114, 182],
};
const SECTIONS = Object.keys(SECTION_TINT);
const CONTENT_OPACITY = 0.4;

export default function NeuralField() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let nodes = [];
    let raf = 0;
    let running = true;
    const pulses = [];
    const ripples = [];
    const mouse = { x: -9999, y: -9999, active: false, sx: -9999, sy: -9999 };
    const tint = [...SECTION_TINT.home];
    let target = SECTION_TINT.home;
    let lastSectionCheck = 0;
    let lastPulse = 0;
    let home = true;
    let cv = 1; // how visible the hero's vision details are
    let tracks = [];
    let lastTrack = -Infinity;
    let lastNow = performance.now();

    const LINK = () => (W < 700 ? 95 : 140);

    function seed() {
      const area = W * H;
      const count = Math.round(Math.min(coarse ? 55 : 130, Math.max(36, area / 11500)));
      nodes = Array.from({ length: count }, () => {
        const z = [0.35, 0.65, 1][Math.floor(Math.random() * 3)];
        return {
          x: Math.random() * W,
          y: Math.random() * H,
          z,
          vx: (Math.random() - 0.5) * 0.18 * z,
          vy: (Math.random() - 0.5) * 0.18 * z,
          ox: 0, // offset from cursor/ripple forces
          oy: 0,
          r: 0.7 + z * 1.5,
          tw: Math.random() * Math.PI * 2, // twinkle phase
          accent: Math.random() < 0.08,
          px: 0, // projected (drawn) position
          py: 0,
        };
      });
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
      // pulses point at node indices; the old field is gone, so drop them
      pulses.length = 0;
      tracks = [];
      lastTrack = -Infinity;
    }

    function pickSection(now) {
      if (now - lastSectionCheck < 350) return;
      lastSectionCheck = now;
      const mid = H * 0.45;
      for (const id of SECTIONS) {
        const el = document.getElementById(id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) {
          target = SECTION_TINT[id];
          home = id === 'home';
          canvas.style.opacity = id === 'home' ? 1 : CONTENT_OPACITY;
          return;
        }
      }
    }

    const rgba = (c, a) => `rgba(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0}, ${a})`;

    function neighbours(i) {
      const a = nodes[i];
      const L = LINK();
      const out = [];
      for (let j = 0; j < nodes.length; j++) {
        if (j === i) continue;
        const b = nodes[j];
        if (b.z !== a.z) continue;
        const dx = a.px - b.px;
        const dy = a.py - b.py;
        if (dx * dx + dy * dy < L * L) out.push(j);
      }
      return out;
    }

    function spawnPulse(from) {
      const i = from ?? Math.floor(Math.random() * nodes.length);
      const nb = neighbours(i);
      if (!nb.length) return;
      pulses.push({ a: i, b: nb[Math.floor(Math.random() * nb.length)], t: 0, hops: 0 });
    }

    // Keeps the points nearest the cursor. Without a cursor it settles on points beside the headline.
    function pickTracks(now) {
      if (now - lastTrack < (mouse.active ? 260 : 2600)) return;
      lastTrack = now;
      const want = W < 700 ? 2 : 4;
      const near = nodes
        .map((n, i) => ({ i, n }))
        .filter(({ n }) => n.z > 0.5 && n.py > 90 && n.py < H - 40 && n.px > 90 && n.px < W - 170)
        .filter(({ n }) => mouse.active || Math.abs(n.px - W / 2) > Math.min(460, W * 0.34))
        .map(({ i, n }) => ({ i, d: mouse.active ? Math.hypot(n.px - mouse.sx, n.py - mouse.sy) : Math.random() }))
        .filter(({ d }) => !mouse.active || d < 260)
        .sort((a, b) => a.d - b.d)
        .slice(0, want)
        .map(({ i }) => i);
      for (const i of near) if (!tracks.some((t) => t.i === i)) tracks.push({ i, life: reduced ? 1 : 0 });
      for (const t of tracks) t.keep = near.includes(t.i);
    }

    function drawVision(now, dt) {
      cv += ((home ? 1 : 0) - cv) * (reduced ? 1 : 1 - Math.exp(-dt * 4));
      if (cv < 0.02) return;
      ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
      ctx.lineWidth = 1;

      // image coordinates along the top and left edges
      ctx.fillStyle = rgba(tint, 0.2 * cv);
      for (let x = 100; x < W; x += 100) ctx.fillRect(x, 64, 1, x % 500 ? 4 : 8);
      for (let y = 100; y < H; y += 100) ctx.fillRect(0, y, y % 500 ? 4 : 8, 1);

      if (!reduced) {
        const y = ((now * 0.055) % (H + 500)) - 60;
        const g = ctx.createLinearGradient(0, y - 60, 0, y);
        g.addColorStop(0, rgba(tint, 0));
        g.addColorStop(1, rgba(tint, 0.05 * cv));
        ctx.fillStyle = g;
        ctx.fillRect(0, y - 60, W, 60);
        ctx.fillStyle = rgba(tint, 0.16 * cv);
        ctx.fillRect(0, y, W, 1);
      }

      pickTracks(now);
      tracks = tracks.filter((t) => t.keep || t.life > 0.03);
      for (const t of tracks) {
        if (!reduced) t.life += ((t.keep ? 1 : 0) - t.life) * (1 - Math.exp(-dt * 6));
        const n = nodes[t.i];
        const a = t.life * cv;
        const s = 9 + (1 - t.life) * 10; // the brackets close in on the point
        const c = 4;
        ctx.strokeStyle = rgba(tint, 0.75 * a);
        ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.moveTo(n.px + sx * s, n.py + sy * (s - c));
          ctx.lineTo(n.px + sx * s, n.py + sy * s);
          ctx.lineTo(n.px + sx * (s - c), n.py + sy * s);
        }
        ctx.stroke();
        ctx.fillStyle = rgba([148, 163, 184], 0.8 * a);
        ctx.fillText(`#${String(t.i).padStart(2, '0')}  ${Math.round(n.px)}, ${Math.round(n.py)}`, n.px + s + 6, n.py + 3.5);
      }
    }

    function frame(now) {
      if (!running) return;
      const scrollY = window.scrollY || 0;
      pickSection(now);
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      const ease = reduced ? 1 : 1 - Math.exp(-dt * 3);
      for (let k = 0; k < 3; k++) tint[k] += (target[k] - tint[k]) * ease;

      // eased cursor
      mouse.sx += (mouse.x - mouse.sx) * 0.18;
      mouse.sy += (mouse.y - mouse.sy) * 0.18;

      ctx.clearRect(0, 0, W, H);

      // cursor spotlight
      if (mouse.active) {
        const g = ctx.createRadialGradient(mouse.sx, mouse.sy, 0, mouse.sx, mouse.sy, 320);
        g.addColorStop(0, rgba(tint, 0.09));
        g.addColorStop(1, rgba(tint, 0));
        ctx.fillStyle = g;
        ctx.fillRect(mouse.sx - 320, mouse.sy - 320, 640, 640);
      }

      // update + project
      for (const n of nodes) {
        if (!reduced) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -20) n.x = W + 20;
          if (n.x > W + 20) n.x = -20;
        }
        // parallax: deeper layers move less with scroll; wrap vertically
        let py = (n.y - scrollY * 0.12 * n.z) % (H + 40);
        if (py < -20) py += H + 40;
        let px = n.x;

        // cursor lens: gentle repel
        if (mouse.active) {
          const dx = px - mouse.sx;
          const dy = py - mouse.sy;
          const d2 = dx * dx + dy * dy;
          if (d2 < 160 * 160 && d2 > 1) {
            const d = Math.sqrt(d2);
            const f = (1 - d / 160) * 26 * n.z;
            n.ox += ((dx / d) * f - n.ox) * 0.1;
            n.oy += ((dy / d) * f - n.oy) * 0.1;
          } else {
            n.ox *= 0.94;
            n.oy *= 0.94;
          }
        } else {
          n.ox *= 0.94;
          n.oy *= 0.94;
        }
        // ripples push outward
        for (const rp of ripples) {
          const dx = px - rp.x;
          const dy = py - rp.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const band = Math.abs(d - rp.r);
          if (band < 60) {
            const f = (1 - band / 60) * 3.2 * rp.life;
            n.ox += (dx / d) * f;
            n.oy += (dy / d) * f;
          }
        }
        n.px = px + n.ox;
        n.py = py + n.oy;
      }

      // links
      const L = LINK();
      ctx.lineWidth = 0.7;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          if (a.z !== b.z) continue;
          const dx = a.px - b.px;
          const dy = a.py - b.py;
          const d2 = dx * dx + dy * dy;
          if (d2 > L * L) continue;
          const alpha = (1 - Math.sqrt(d2) / L) * 0.3 * a.z;
          ctx.strokeStyle = rgba(tint, alpha);
          ctx.beginPath();
          ctx.moveTo(a.px, a.py);
          ctx.lineTo(b.px, b.py);
          ctx.stroke();
        }
        // link to cursor
        if (mouse.active) {
          const dx = a.px - mouse.sx;
          const dy = a.py - mouse.sy;
          const d2 = dx * dx + dy * dy;
          const R = 190;
          if (d2 < R * R) {
            ctx.strokeStyle = rgba(tint, (1 - Math.sqrt(d2) / R) * 0.45 * a.z);
            ctx.beginPath();
            ctx.moveTo(a.px, a.py);
            ctx.lineTo(mouse.sx, mouse.sy);
            ctx.stroke();
          }
        }
      }

      // nodes
      for (const n of nodes) {
        const tw = reduced ? 1 : 0.65 + 0.35 * Math.sin(now * 0.0016 + n.tw);
        const c = n.accent ? [226, 232, 240] : tint;
        ctx.fillStyle = rgba(c, (0.4 + 0.6 * n.z) * tw);
        ctx.beginPath();
        ctx.arc(n.px, n.py, n.r, 0, Math.PI * 2);
        ctx.fill();
        if (n.z === 1 && n.accent) {
          ctx.fillStyle = rgba(c, 0.08 * tw);
          ctx.beginPath();
          ctx.arc(n.px, n.py, n.r * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      drawVision(now, dt);

      if (!reduced) {
        // signal pulses hopping along links
        if (now - lastPulse > 420 && pulses.length < 10) {
          lastPulse = now;
          spawnPulse();
        }
        for (let k = pulses.length - 1; k >= 0; k--) {
          const p = pulses[k];
          const a = nodes[p.a];
          const b = nodes[p.b];
          if (!a || !b) {
            pulses.splice(k, 1);
            continue;
          }
          p.t += 0.022;
          const x = a.px + (b.px - a.px) * p.t;
          const y = a.py + (b.py - a.py) * p.t;
          const tx = a.px + (b.px - a.px) * Math.max(0, p.t - 0.25);
          const ty = a.py + (b.py - a.py) * Math.max(0, p.t - 0.25);
          const g = ctx.createLinearGradient(tx, ty, x, y);
          g.addColorStop(0, rgba(tint, 0));
          g.addColorStop(1, rgba([240, 249, 255], 0.85));
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.fillStyle = 'rgba(240, 249, 255, 0.95)';
          ctx.beginPath();
          ctx.arc(x, y, 1.6, 0, Math.PI * 2);
          ctx.fill();
          if (p.t >= 1) {
            pulses.splice(k, 1);
            // propagate like a firing neuron
            if (p.hops < 4 && Math.random() < 0.7) {
              const nb = neighbours(p.b).filter((j) => j !== p.a);
              if (nb.length) pulses.push({ a: p.b, b: nb[Math.floor(Math.random() * nb.length)], t: 0, hops: p.hops + 1 });
            }
          }
        }
        ctx.lineWidth = 0.7;

        // click ripples
        for (let k = ripples.length - 1; k >= 0; k--) {
          const rp = ripples[k];
          rp.r += 7;
          rp.life *= 0.965;
          ctx.strokeStyle = rgba(tint, 0.35 * rp.life);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.stroke();
          if (rp.life < 0.04) ripples.splice(k, 1);
        }
        ctx.lineWidth = 0.7;
        raf = requestAnimationFrame(frame);
      }
    }

    const onMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (!mouse.active) {
        mouse.sx = mouse.x;
        mouse.sy = mouse.y;
      }
      mouse.active = true;
    };
    const onLeave = () => {
      mouse.active = false;
      mouse.x = mouse.y = -9999;
    };
    const onDown = (e) => {
      if (reduced) return;
      ripples.push({ x: e.clientX, y: e.clientY, r: 4, life: 1 });
      // fire a burst of signals from the nearest nodes
      const near = nodes
        .map((n, i) => [i, (n.px - e.clientX) ** 2 + (n.py - e.clientY) ** 2])
        .sort((a, b) => a[1] - b[1])
        .slice(0, 3);
      near.forEach(([i]) => spawnPulse(i));
    };
    const onVis = () => {
      const was = running;
      running = !document.hidden;
      if (running && !was && !reduced) raf = requestAnimationFrame(frame);
    };
    let resizeT = 0;
    const onResize = () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => {
        resize();
        if (reduced) frame(performance.now());
      }, 120);
    };

    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    if (!coarse) {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
    }
    window.addEventListener('pointerdown', onDown, { passive: true });
    const onScrollStatic = () => frame(performance.now());
    if (reduced) window.addEventListener('scroll', onScrollStatic, { passive: true });

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(resizeT);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScrollStatic);
    };
  }, []);

  return <canvas ref={ref} className="neural-field" aria-hidden="true" style={{ transition: 'opacity 0.6s ease' }} />;
}
