import { useEffect, useState } from 'react';
import { BrandMark } from './BrandMark';

export function SplashScreen() {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'gone'>('visible');

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReducedMotion ? 120 : 580;
    const fadeMs = prefersReducedMotion ? 80 : 280;

    const fadeTimer = window.setTimeout(() => setPhase('fading'), holdMs);
    const doneTimer = window.setTimeout(() => setPhase('gone'), holdMs + fadeMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'gone') return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#fafaf9] transition-opacity duration-300 ease-out dark:bg-[#0c0d10] ${
        phase === 'fading' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="animate-splash-pop flex flex-col items-center">
        <BrandMark className="h-16 w-16 rounded-2xl shadow-lg ring-1 ring-black/5 dark:ring-white/10" />
        <h1 className="mt-4 text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          포커스 매트릭스
        </h1>
        <p className="mt-0.5 text-[11px] font-medium tracking-wide text-zinc-400 dark:text-zinc-500">
          Focus Matrix
        </p>
      </div>
    </div>
  );
}
