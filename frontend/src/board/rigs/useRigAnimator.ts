/* The board's motion clock.

   One requestAnimationFrame loop for the whole board advances each live rig's
   phase and writes its pose straight onto the SVG — attributes and inline
   styles on the wrapper <g> that RenderDrawCommand puts around every rig
   primitive. Nothing goes through React state: a 60 fps setState would
   re-render, re-layout and re-diff the entire board every frame.

   React never sets the attributes written here (the wrappers carry no
   transform/style props, and a finished primitive's props stop changing), so
   the two never fight over the DOM.

   The clock stops when the lesson is paused or the tab is hidden, and a rig
   only starts moving once it has finished drawing itself in — the "draw, then
   run" order the promo video uses. */

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { advancePhase, posePoint, poseTransform, type ResolvedDirective } from './motion';
import type { Rig, RigPose } from './types';

export interface LiveRig {
  /** Unique per drawn instance: `${step}:${rigName}`. */
  id: string;
  rig: Rig;
  /** False while the figure is still being drawn in. */
  running: boolean;
  directive: ResolvedDirective;
}

/** Longest frame step honoured — a backgrounded tab must not jump the crank. */
const MAX_DT = 0.1;

const SHAPES = 'path,line,circle,rect,ellipse,text';

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Write one pose onto every primitive of one rig instance. */
export function applyPose(root: ParentNode, id: string, pose: RigPose): void {
  const wrappers = root.querySelectorAll<SVGGElement>(`g[data-rig-inst="${id}"]`);
  wrappers.forEach((g) => {
    const p = g.dataset.part ? pose[g.dataset.part] : undefined;
    if (!p) return;

    if (g.dataset.follow === 'end') {
      // A leader: the label end is fixed, the far end rides on the part.
      const line = g.querySelector('line');
      const x2 = Number(g.dataset.x2);
      const y2 = Number(g.dataset.y2);
      if (!line || !Number.isFinite(x2) || !Number.isFinite(y2)) return;
      const [x, y] = posePoint(p, x2, y2);
      line.setAttribute('x2', x.toFixed(2));
      line.setAttribute('y2', y.toFixed(2));
      return;
    }

    if (p.line) {
      const line = g.querySelector('line');
      if (line) {
        line.setAttribute('x1', String(p.line[0]));
        line.setAttribute('y1', String(p.line[1]));
        line.setAttribute('x2', String(p.line[2]));
        line.setAttribute('y2', String(p.line[3]));
      }
    }
    const tf = poseTransform(p);
    if (tf) g.setAttribute('transform', tf);
    else g.removeAttribute('transform');
    g.style.opacity = p.opacity === undefined ? '' : String(Math.round(p.opacity * 1000) / 1000);

    if (p.fill === undefined && p.stroke === undefined && p.dash === undefined && p.text === undefined) return;
    g.querySelectorAll<SVGElement>(SHAPES).forEach((el, i) => {
      const isText = el.tagName.toLowerCase() === 'text';
      if (p.fill !== undefined) el.style.fill = p.fill;
      if (p.stroke !== undefined && !isText) el.style.stroke = p.stroke;
      // Dashes go on the first shape only: an arrow is a shaft plus two head
      // strokes, and a dashed arrowhead stops reading as an arrowhead.
      if (p.dash !== undefined && !isText && i === 0) {
        el.style.strokeDasharray = p.dash;
        el.style.strokeDashoffset = String(Math.round((p.dashOffset ?? 0) * 100) / 100);
      }
      if (p.text !== undefined && isText && el.textContent !== p.text) el.textContent = p.text;
    });
  });
}

export function useRigAnimator(
  svgRef: RefObject<SVGSVGElement | null>,
  rigs: LiveRig[],
  paused: boolean,
): void {
  const live = useRef<LiveRig[]>(rigs);
  const pausedRef = useRef(paused);
  const phases = useRef(new Map<string, number>());

  // Refs are written after render, never during it.
  useLayoutEffect(() => {
    live.current = rigs;
    pausedRef.current = paused;
  });

  const hasRigs = rigs.length > 0;

  useEffect(() => {
    if (!hasRigs) return;
    const reduced = prefersReducedMotion();
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
      last = now;
      const svg = svgRef.current;
      const seen = new Set<string>();
      const frozen = pausedRef.current || (typeof document !== 'undefined' && document.hidden);

      for (const r of live.current) {
        seen.add(r.id);
        let phase = phases.current.get(r.id) ?? 0;
        // Still drawing in: leave the rest pose alone and keep the clock at 0,
        // so motion starts from the picture the student just watched appear.
        if (!r.running) {
          phases.current.set(r.id, phase);
          if (r.rig.poseAtRest && svg) applyPose(svg, r.id, r.rig.pose(0));
          continue;
        }
        if (!frozen) phase = advancePhase(r.rig, phase, dt, r.directive, reduced);
        phases.current.set(r.id, phase);
        if (svg) applyPose(svg, r.id, r.rig.pose(phase));
      }
      // A rig that left the board starts from rest if it comes back.
      for (const id of [...phases.current.keys()]) if (!seen.has(id)) phases.current.delete(id);

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hasRigs, svgRef]);
}
