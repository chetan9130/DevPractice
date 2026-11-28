'use client';

import React, { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  radius: number;
  depth: number;
  baseAlpha: number;
  phase: number;
  speed: number;
}

/**
 * Single-canvas StarrySky background isolated from React state via React.memo().
 * Replaces 12 nested DOM mask layers to eliminate scroll lag.
 */
function StarrySkyComponent() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Generate lightweight starfield across 3 depth layers
    const STAR_COUNT = 140;
    const stars: Star[] = Array.from({ length: STAR_COUNT }, (_, i) => {
      const depth = (i % 3) + 1;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: depth === 1 ? 1.4 : depth === 2 ? 1.0 : 0.7,
        depth,
        baseAlpha: depth === 1 ? 0.85 : depth === 2 ? 0.55 : 0.35,
        phase: Math.random() * Math.PI * 2,
        speed: 0.0012 + Math.random() * 0.0018,
      };
    });

    let isDark = document.documentElement.classList.contains('dark');
    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains('dark');
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

    let targetX = 0;
    let targetY = 0;
    let mouseX = 0;
    let mouseY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      targetX = (e.clientX / width - 0.5) * 24;
      targetY = (e.clientY / height - 0.5) * 24;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('resize', resize, { passive: true });

    let animationFrameId = 0;
    let lastDraw = 0;
    const FRAME_INTERVAL = 50; // ~20fps twinkle cap keeps main thread & scroll silky

    const draw = (now: number) => {
      if (!document.hidden && (now - lastDraw >= FRAME_INTERVAL || prefersReducedMotion)) {
        lastDraw = now;
        mouseX += (targetX - mouseX) * 0.08;
        mouseY += (targetY - mouseY) * 0.08;

        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const twinkle = prefersReducedMotion
            ? 1
            : 0.55 + 0.45 * Math.sin(now * s.speed + s.phase);
          const alpha = s.baseAlpha * twinkle;

          const px = (s.x - mouseX * (s.depth * 0.35) + width) % width;
          const py = (s.y - mouseY * (s.depth * 0.35) + height) % height;

          ctx.fillStyle = isDark
            ? `rgba(224, 231, 255, ${alpha})`
            : `rgba(112, 56, 240, ${alpha * 0.55})`;

          ctx.beginPath();
          ctx.arc(px, py, s.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        animationFrameId = requestAnimationFrame(draw);
      }
    };

    animationFrameId = requestAnimationFrame(draw);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', resize);
      themeObserver.disconnect();
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 opacity-75 dark:opacity-95 transition-opacity duration-500"
    />
  );
}

const StarrySky = React.memo(StarrySkyComponent);
export default StarrySky;
