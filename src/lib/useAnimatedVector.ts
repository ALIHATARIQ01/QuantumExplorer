import { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import type { Vec3 } from '../engine';
import { useSettings } from './settings';

const len = (v: Vec3) => Math.hypot(v.x, v.y, v.z);

/**
 * Interpolate between two Bloch vectors along the sphere: direction by
 * spherical linear interpolation (slerp), length linearly. The start and end
 * points are always real engine outputs; this only fills in the frames between.
 */
export function interpolateBloch(a: Vec3, b: Vec3, t: number): Vec3 {
  const la = len(a);
  const lb = len(b);
  const l = la + (lb - la) * t;
  if (la < 1e-9 || lb < 1e-9) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }
  const ua = { x: a.x / la, y: a.y / la, z: a.z / la };
  const ub = { x: b.x / lb, y: b.y / lb, z: b.z / lb };
  const dot = Math.max(-1, Math.min(1, ua.x * ub.x + ua.y * ub.y + ua.z * ub.z));
  if (dot > 0.99999) {
    return { x: ua.x * l, y: ua.y * l, z: ua.z * l };
  }
  if (dot < -0.99999) {
    // Antipodal points: the great circle is not unique, so route through a
    // perpendicular midpoint and interpolate each half separately.
    const perp = Math.abs(ua.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
    const d = perp.x * ua.x + perp.y * ua.y + perp.z * ua.z;
    const p = { x: perp.x - d * ua.x, y: perp.y - d * ua.y, z: perp.z - d * ua.z };
    const k = (la + lb) / 2 / len(p);
    const mid = { x: p.x * k, y: p.y * k, z: p.z * k };
    return t < 0.5 ? interpolateBloch(a, mid, t * 2) : interpolateBloch(mid, b, (t - 0.5) * 2);
  }
  const omega = Math.acos(dot);
  const s = Math.sin(omega);
  const wa = Math.sin((1 - t) * omega) / s;
  const wb = Math.sin(t * omega) / s;
  return { x: (ua.x * wa + ub.x * wb) * l, y: (ua.y * wa + ub.y * wb) * l, z: (ua.z * wa + ub.z * wb) * l };
}

/** Returns a vector that animates toward `target` whenever it changes. */
export function useAnimatedVector(target: Vec3, enabledProp: boolean, duration = 0.45): Vec3 {
  const { reducedMotion } = useSettings();
  const enabled = enabledProp && !reducedMotion;
  const [current, setCurrent] = useState<Vec3>(target);
  const currentRef = useRef<Vec3>(target);

  useEffect(() => {
    const from = currentRef.current;
    if (!enabled) {
      currentRef.current = target;
      setCurrent(target);
      return;
    }
    const controls = animate(0, 1, {
      duration,
      ease: 'easeInOut',
      onUpdate: (t) => {
        const v = interpolateBloch(from, target, t);
        currentRef.current = v;
        setCurrent(v);
      },
    });
    return () => controls.stop();
  }, [target.x, target.y, target.z, enabled, duration]);

  return current;
}
