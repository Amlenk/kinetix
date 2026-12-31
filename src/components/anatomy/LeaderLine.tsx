import { useEffect, useState, type RefObject } from 'react';
import type { AnatomyHandle } from './AnatomyViewport';

interface LeaderLineProps {
  /** Positioned ancestor that spans both the figure and the panel. */
  stage: RefObject<HTMLElement | null>;
  figure: RefObject<AnatomyHandle | null>;
  /** Changes whenever the target may have moved. */
  watch: string;
}
interface Geometry {
  points: string;
  x: number;
  y: number;
}

/**
 * A 1px angled callout from the selected muscle to the title that names it.
 * The title is whichever element was marked data-leader-target last.
 */
export function LeaderLine({ stage, figure, watch }: LeaderLineProps) {
  const [geometry, setGeometry] = useState<Geometry | null>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let frame = 0;
    let until = 0;

    const measure = () => {
      const from = figure.current?.anchor();
      const targets = el.querySelectorAll('[data-leader-target]');
      const target = targets[targets.length - 1];
      if (!from || !target) return setGeometry(null);
      const box = el.getBoundingClientRect();
      const t = target.getBoundingClientRect();
      const x = from.x - box.x;
      const y = from.y - box.y;
      let points: string;
      if (t.x > from.x + 40) {
        // Side by side: run at 45 degrees until level with the title, then straight across.
        const ex = t.x - box.x - 12;
        const ey = t.y - box.y + t.height / 2;
        const bend = Math.min(Math.abs(ey - y), (ex - x) * 0.6);
        points = `${x},${y} ${x + bend},${ey} ${ex},${ey}`;
      } else {
        // Stacked on a phone: out past the body, down the margin, then back along the top of the title.
        const ex = box.width - 22;
        const ey = t.y - box.y - 7;
        points = `${x},${y} ${ex},${y + (ex - x) * 0.5} ${ex},${ey} ${t.x - box.x + t.width / 2},${ey}`;
      }
      setGeometry((old) => (old?.points === points ? old : { points, x, y }));
    };

    // Follow the drawer and zoom transitions, then stop.
    const run = () => {
      measure();
      if (performance.now() < until) frame = requestAnimationFrame(run);
    };
    const start = () => {
      until = performance.now() + 450;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    };
    start();
    const observer = new ResizeObserver(start);
    observer.observe(el);
    window.addEventListener('scroll', start, { passive: true, capture: true });
    el.addEventListener('pointermove', measure);
    void document.fonts?.ready.then(start);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', start, { capture: true });
      el.removeEventListener('pointermove', measure);
    };
  }, [stage, figure, watch]);

  if (!geometry) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-hidden" aria-hidden="true">
      <polyline key={watch} className="draw" points={geometry.points} pathLength={1} fill="none" stroke="#f5f5f5" strokeWidth="1" strokeOpacity="0.85" />
      <circle cx={geometry.x} cy={geometry.y} r="3.5" fill="#111" stroke="#f5f5f5" strokeWidth="1.25" />
    </svg>
  );
}
