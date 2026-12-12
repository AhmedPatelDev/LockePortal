'use client';

import { useEffect, useRef } from 'react';

export default function ParticleBackground({
  enabled = true,
  count = 60,
  speed = 0.6,
  opacity = 0.45,
  links = true,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let particleColor = 'rgba(228, 228, 231, 0.75)';
    let particleColorAlt = '';
    let linkColor = 'rgba(161, 161, 170, 0.35)';

    function readThemeColors() {
      const styles = getComputedStyle(document.documentElement);
      const pCol = styles.getPropertyValue('--lp-particle-color').trim();
      const pAlt = styles.getPropertyValue('--lp-particle-color-alt').trim();
      const lCol = styles.getPropertyValue('--lp-particle-link').trim();
      if (pCol) particleColor = pCol;
      particleColorAlt = pAlt || '';
      if (lCol) linkColor = lCol;
    }

    readThemeColors();

    const observer = new MutationObserver(readThemeColors);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: light)');
    colorSchemeQuery.addEventListener?.('change', readThemeColors);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    const safeCount = Math.max(15, Math.min(140, Math.round(Number(count) || 60)));
    const safeSpeed = Math.max(0.1, Math.min(2.0, Number(speed) || 0.6));
    const particles = Array.from({ length: safeCount }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const velocity = (0.25 + Math.random() * 0.75) * safeSpeed;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        radius: 1 + Math.random() * 1.4,
        useAlt: i % 2 === 1,
      };
    });

    const linkDist = 135;
    const linkDistSq = linkDist * linkDist;
    let rafId = 0;

    function drawFrame() {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (!reducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = width;
          else if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          else if (p.y > height) p.y = 0;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle =
          p.useAlt && particleColorAlt ? particleColorAlt : particleColor;
        ctx.fill();
      }

      if (links) {
        ctx.strokeStyle = linkColor;
        ctx.lineWidth = 0.8;
        for (let i = 0; i < particles.length; i += 1) {
          const a = particles[i];
          for (let j = i + 1; j < particles.length; j += 1) {
            const b = particles[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < linkDistSq) {
              ctx.globalAlpha = 1 - dSq / linkDistSq;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
        ctx.globalAlpha = 1;
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    }

    drawFrame();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      observer.disconnect();
      colorSchemeQuery.removeEventListener?.('change', readThemeColors);
    };
  }, [enabled, count, speed, links]);

  if (!enabled) return null;

  const safeOpacity = Math.max(0.05, Math.min(1, Number(opacity) || 0.45));

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
      style={{ opacity: safeOpacity }}
    />
  );
}
