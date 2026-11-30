import { useEffect, useRef } from 'react';

export type StreakMilestone = 7 | 30;

interface StreakConfettiProps {
  active: boolean;
  burstKey: number;
  onComplete: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tiltAngle: number;
  tiltSpeed: number;
  opacity: number;
}

const CONFETTI_COLORS = [
  '#2563EB', // Royal Blue
  '#22C55E', // Success Green
  '#FFFFFF', // Crisp White
  '#F59E0B', // Amber Gold
  '#38BDF8', // Sky Blue
];

export function StreakConfetti({ active, burstKey, onComplete }: StreakConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!active) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const doneTimer = window.setTimeout(() => {
        onCompleteRef.current();
      }, 600);
      return () => window.clearTimeout(doneTimer);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let viewWidth = window.innerWidth;
    let viewHeight = window.innerHeight;

    const resizeCanvas = () => {
      viewWidth = window.innerWidth;
      viewHeight = window.innerHeight;
      canvas.width = Math.floor(viewWidth * dpr);
      canvas.height = Math.floor(viewHeight * dpr);
      canvas.style.width = `${viewWidth}px`;
      canvas.style.height = `${viewHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const particleCount = 100;
    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => {
      // Launch from three top-band emitters for balanced coverage on desktop & mobile
      const emitter = i % 3;
      const originX =
        emitter === 0
          ? viewWidth * 0.22
          : emitter === 1
          ? viewWidth * 0.5
          : viewWidth * 0.78;
      const originY = Math.min(120, viewHeight * 0.14);
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.65;
      const speed = 5 + Math.random() * 7.5;

      return {
        x: originX + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 20,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 1.5,
        width: 6 + Math.random() * 5,
        height: 8 + Math.random() * 6,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.22,
        tiltAngle: Math.random() * Math.PI * 2,
        tiltSpeed: 0.06 + Math.random() * 0.08,
        opacity: 1,
      };
    });

    const startTime = performance.now();
    const durationMs = 3600;
    let rafId = 0;

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const fadeProgress = Math.max(0, (elapsed - (durationMs - 900)) / 900);

      ctx.clearRect(0, 0, viewWidth, viewHeight);

      let visibleCount = 0;
      for (const p of particles) {
        p.vy += 0.22; // gentle gravity
        p.vx *= 0.99; // subtle air drag
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.tiltAngle += p.tiltSpeed;
        p.opacity = Math.max(0, 1 - fadeProgress);

        if (p.y < viewHeight + 40 && p.opacity > 0.02) {
          visibleCount += 1;
          ctx.save();
          ctx.globalAlpha = p.opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          const scaleY = Math.cos(p.tiltAngle);
          ctx.scale(1, Math.abs(scaleY) < 0.2 ? 0.2 : scaleY);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
          ctx.restore();
        }
      }

      if (elapsed < durationMs && visibleCount > 0) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        ctx.clearRect(0, 0, viewWidth, viewHeight);
        onCompleteRef.current();
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      ctx.clearRect(0, 0, viewWidth, viewHeight);
    };
  }, [active, burstKey]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 pointer-events-none"
    />
  );
}
