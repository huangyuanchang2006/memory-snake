import { useCallback, useEffect, useRef, useState } from 'react';
import { findYardPath, getYardPathDurationMs, sampleYardPath, sampleYardPoints, yardDistance, yardDuration,
  YARD_NODES, type YardNodeId, type YardSpotId } from '../lib/yardPath';
import { PHASE_MS } from '../lib/petMotion';

const home = sampleYardPath(['courtyard'], 0);

export function useYardWalk(inYard: boolean, paused: boolean, instant: boolean) {
  const [position, setPosition] = useState(home);
  const [target, setTarget] = useState<YardSpotId>('courtyard');
  const [phase, setPhase] = useState<'idle' | 'walking' | 'settling'>('idle');
  const foot = useRef(home);
  const edge = useRef<YardNodeId[]>(['courtyard']);
  const frame = useRef(0);
  const settle = useRef(0);
  const stop = useCallback(() => {
    window.cancelAnimationFrame(frame.current);
    window.clearTimeout(settle.current);
  }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (!inYard || paused || instant) {
      stop();
      setPhase('idle');
      if (!inYard || (instant && !paused)) {
        const id = inYard ? target : 'courtyard';
        edge.current = [id];
        foot.current = { ...foot.current, ...YARD_NODES[id] };
        setPosition(foot.current);
        setTarget(id);
      }
    }
  }, [inYard, paused, instant, target, stop]);

  function walk(to: YardSpotId) {
    if (!inYard) return;
    stop();
    setTarget(to);
    const start = foot.current;
    const previousEdge = edge.current;
    // A mid-stride turn may leave through either end of the occupied edge.
    const routes = previousEdge.map(id => {
      const nodes = findYardPath(id, to);
      const points = [start, ...nodes.map(node => YARD_NODES[node])];
      const length = nodes.reduce((sum, _, i) => sum + yardDistance(points[i], points[i + 1]), 0);
      return { nodes, points, length };
    });
    const { nodes, points, length } = routes.reduce((a, b) => a.length <= b.length ? a : b);
    const startsAtNode = yardDistance(start, points[1]) === 0;
    const duration = startsAtNode ? getYardPathDurationMs(nodes) : yardDuration(points);
    const sampleAt = (progress: number) => startsAtNode
      ? sampleYardPath(nodes, progress) : sampleYardPoints(points, progress);
    function arrive() {
      edge.current = [to];
      foot.current = { ...sampleAt(1), ...YARD_NODES[to] };
      setPosition(foot.current);
      setPhase(instant || !length ? 'idle' : 'settling');
      if (!instant && length) settle.current = window.setTimeout(() => setPhase('idle'), PHASE_MS.settling);
    }
    if (instant || !length) return arrive();
    setPhase('walking');
    const started = performance.now();
    function tick(now: number) {
      const t = Math.min(1, (now - started) / duration);
      if (t >= 1) return arrive();
      const sample = sampleAt(t);
      const i = sample.segmentIndex + (startsAtNode ? 1 : 0);
      edge.current = i === 0 ? previousEdge : [nodes[i - 1], nodes[i]];
      foot.current = sample;
      setPosition(sample);
      frame.current = window.requestAnimationFrame(tick);
    }
    frame.current = window.requestAnimationFrame(tick);
  }
  return { position, target, phase, walk };
}
