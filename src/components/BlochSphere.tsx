import { useCallback, useId, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Vec3 } from '../engine';
import { useAnimatedVector } from '../lib/useAnimatedVector';

/*
 * Orthographic projection of the Bloch sphere. We rotate the scene by YAW
 * about the z-axis and tilt it by PITCH toward the viewer, so +x points out of
 * the screen to the lower left, +y to the right and +z up.
 */
const YAW = (-30 * Math.PI) / 180;
const PITCH = (18 * Math.PI) / 180;
const cy = Math.cos(YAW);
const sy = Math.sin(YAW);
const cp = Math.cos(PITCH);
const sp = Math.sin(PITCH);

interface Projected {
  sx: number; // screen right, in sphere radii
  sy: number; // screen down, in sphere radii
  depth: number; // > 0 means in front of the sphere's centre plane
}

export function project(v: Vec3): Projected {
  const x1 = v.x * cy - v.y * sy;
  const y1 = v.x * sy + v.y * cy;
  const up = v.z * cp - x1 * sp;
  return { sx: y1, sy: -up, depth: x1 * cp + v.z * sp };
}

/** Inverse of `project` for a point on the visible (front) hemisphere. */
export function unproject(sx: number, syDown: number): Vec3 {
  let px = sx;
  let up = -syDown;
  const r2 = px * px + up * up;
  if (r2 > 1) {
    const r = Math.sqrt(r2);
    px /= r;
    up /= r;
  }
  const depth = Math.sqrt(Math.max(0, 1 - px * px - up * up));
  const x1 = depth * cp - up * sp;
  const z = depth * sp + up * cp;
  const y1 = px;
  return { x: x1 * cy + y1 * sy, y: -x1 * sy + y1 * cy, z };
}

interface BlochSphereProps {
  vector: Vec3;
  /** Called with a unit vector while the user drags the state point. */
  onDrag?: (v: Vec3) => void;
  size?: number;
  /** Animate between successive vectors (disabled automatically while dragging). */
  animated?: boolean;
  /** Optional faint reference vector (e.g. the ideal state in the noise lesson). */
  ghost?: Vec3;
  label?: string;
  color?: string;
  /** Path of earlier Bloch vectors to draw behind the arrow (from the engine). */
  trail?: Vec3[];
}

/** Points of a great circle, given two orthonormal vectors spanning its plane. */
function circlePoints(u: Vec3, w: Vec3, steps = 96): Projected[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * 2 * Math.PI;
    return project({
      x: u.x * Math.cos(t) + w.x * Math.sin(t),
      y: u.y * Math.cos(t) + w.y * Math.sin(t),
      z: u.z * Math.cos(t) + w.z * Math.sin(t),
    });
  });
}

/** Split a projected circle into front (solid) and back (dashed) path strings. */
function splitPaths(points: Projected[], R: number, c: number): { front: string; back: string } {
  let front = '';
  let back = '';
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = `M${c + a.sx * R},${c + a.sy * R}L${c + b.sx * R},${c + b.sy * R}`;
    if ((a.depth + b.depth) / 2 >= 0) front += seg;
    else back += seg;
  }
  return { front, back };
}

const AXES: { v: Vec3; label: string }[] = [
  { v: { x: 0, y: 0, z: 1 }, label: '|0⟩' },
  { v: { x: 0, y: 0, z: -1 }, label: '|1⟩' },
  { v: { x: 1, y: 0, z: 0 }, label: '|+⟩' },
  { v: { x: -1, y: 0, z: 0 }, label: '|−⟩' },
  { v: { x: 0, y: 1, z: 0 }, label: '|+i⟩' },
  { v: { x: 0, y: -1, z: 0 }, label: '|−i⟩' },
];

/**
 * SVG Bloch sphere. The drawn arrow is exactly the engine's Bloch vector; when
 * `onDrag` is given, the user can drag the tip across the front hemisphere.
 */
export function BlochSphere({ vector, onDrag, size = 280, animated = true, ghost, label, color = 'var(--q1)', trail }: BlochSphereProps) {
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const gradId = useId();
  const shown = useAnimatedVector(vector, animated && !dragging);

  const small = size < 200;
  const pad = small ? 24 : 34;
  const c = size / 2;
  const R = c - pad;

  const grid = useMemo(() => {
    const equator = splitPaths(circlePoints({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), R, c);
    const meridianXZ = splitPaths(circlePoints({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }), R, c);
    const meridianYZ = splitPaths(circlePoints({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }), R, c);
    return [equator, meridianXZ, meridianYZ];
  }, [R, c]);

  const pointerToVector = useCallback(
    (e: ReactPointerEvent<SVGSVGElement>): Vec3 | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      const scale = size / rect.width;
      const px = ((e.clientX - rect.left) * scale - c) / R;
      const py = ((e.clientY - rect.top) * scale - c) / R;
      return unproject(px, py);
    },
    [R, c, size],
  );

  const tip = project(shown);
  const tipFront = tip.depth >= -0.05;
  const ghostTip = ghost ? project(ghost) : null;
  const length = Math.hypot(shown.x, shown.y, shown.z);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${size} ${size}`}
      className="w-full select-none touch-none"
      style={{ maxWidth: size }}
      role="img"
      aria-label={
        label ??
        `Bloch sphere. Vector x ${shown.x.toFixed(2)}, y ${shown.y.toFixed(2)}, z ${shown.z.toFixed(2)}, length ${length.toFixed(2)}`
      }
      onPointerDown={(e) => {
        if (!onDrag) return;
        (e.target as Element).setPointerCapture?.(e.pointerId);
        setDragging(true);
        const v = pointerToVector(e);
        if (v) onDrag(v);
      }}
      onPointerMove={(e) => {
        if (!onDrag || !dragging) return;
        const v = pointerToVector(e);
        if (v) onDrag(v);
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      <defs>
        <radialGradient id={gradId} cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="var(--surface)" />
          <stop offset="65%" stopColor="var(--sphere-b)" />
          <stop offset="100%" stopColor="var(--sphere-c)" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r={R} fill={`url(#${gradId})`} stroke="var(--svg-ink)" strokeWidth={1.5} style={{ cursor: onDrag ? 'grab' : 'default' }} />
      {grid.map((g, i) => (
        <g key={i} fill="none">
          <path d={g.back} stroke="var(--sphere-grid)" strokeWidth={0.8} strokeDasharray="3 4" opacity={0.6} />
          <path d={g.front} stroke="var(--sphere-grid)" strokeWidth={1} opacity={0.8} />
        </g>
      ))}
      {AXES.map(({ v, label: l }) => {
        const p = project(v);
        const lp = project({ x: v.x * 1.22, y: v.y * 1.22, z: v.z * 1.22 });
        return (
          <g key={l}>
            <line x1={c} y1={c} x2={c + p.sx * R} y2={c + p.sy * R} stroke="var(--svg-muted)" strokeWidth={1} strokeDasharray={p.depth < -0.01 ? '3 3' : undefined} opacity={0.7} />
            <text x={c + lp.sx * R} y={c + lp.sy * R} fontSize={small ? 10 : 13} textAnchor="middle" dominantBaseline="middle" fill="var(--svg-ink)" className="ket" fontWeight={600}>
              {l}
            </text>
          </g>
        );
      })}
      {trail && trail.length > 1 && (
        <g fill="none" strokeLinecap="round">
          {trail.slice(1).map((v, i) => {
            const a = project(trail[i]);
            const b = project(v);
            const age = (i + 1) / trail.length;
            return (
              <line
                key={i}
                x1={c + a.sx * R}
                y1={c + a.sy * R}
                x2={c + b.sx * R}
                y2={c + b.sy * R}
                stroke={color}
                strokeWidth={2.5}
                opacity={(a.depth + b.depth >= 0 ? 0.7 : 0.25) * age}
              />
            );
          })}
        </g>
      )}
      {ghostTip && (
        <g opacity={0.45}>
          <line x1={c} y1={c} x2={c + ghostTip.sx * R} y2={c + ghostTip.sy * R} stroke="var(--svg-muted)" strokeWidth={2} strokeDasharray="5 4" />
          <circle cx={c + ghostTip.sx * R} cy={c + ghostTip.sy * R} r={5} fill="none" stroke="var(--svg-muted)" strokeWidth={2} />
        </g>
      )}
      {/* Shadow of the tip on the equatorial plane helps read depth. */}
      {(() => {
        const sh = project({ x: shown.x, y: shown.y, z: 0 });
        return <line x1={c + tip.sx * R} y1={c + tip.sy * R} x2={c + sh.sx * R} y2={c + sh.sy * R} stroke={color} strokeWidth={1} strokeDasharray="2 3" opacity={0.5} />;
      })()}
      <line x1={c} y1={c} x2={c + tip.sx * R} y2={c + tip.sy * R} stroke={color} strokeWidth={3} strokeLinecap="round" opacity={tipFront ? 1 : 0.55} />
      <circle
        cx={c + tip.sx * R}
        cy={c + tip.sy * R}
        r={onDrag ? 9 : 7}
        fill={color}
        stroke="var(--surface)"
        strokeWidth={2}
        opacity={tipFront ? 1 : 0.55}
        style={{ cursor: onDrag ? (dragging ? 'grabbing' : 'grab') : 'default' }}
      />
      <circle cx={c} cy={c} r={2.5} fill="var(--svg-text)" />
    </svg>
  );
}
