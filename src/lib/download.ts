/** Browser downloads for exports. Everything is generated locally; nothing is uploaded. */

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadText = (text: string, filename: string, type = 'text/plain') => downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), filename);

export interface ResultRow {
  label: string;
  probability: number;
  re: number;
  im: number;
  counts?: number;
}

/** CSV of a simulation result: one row per basis state. */
export function resultsCsv(rows: ResultRow[], shots?: number): string {
  const head = ['outcome', 'probability', 'amplitude_re', 'amplitude_im'];
  if (shots !== undefined) head.push(`counts_${shots}_shots`);
  const body = rows.map((r) => {
    const cells = [`"|${r.label}>"`, r.probability.toFixed(6), r.re.toFixed(6), r.im.toFixed(6)];
    if (shots !== undefined) cells.push(String(r.counts ?? 0));
    return cells.join(',');
  });
  return [head.join(','), ...body].join('\n') + '\n';
}

/** Draw a probability/count bar chart to a canvas and return it (null where canvas is unavailable, e.g. tests). */
export function drawResultsChart(rows: ResultRow[], title: string, dark: boolean, shots?: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  const scale = 2;
  const W = Math.max(520, rows.length * 44 + 80);
  const H = 320;
  canvas.width = W * scale;
  canvas.height = H * scale;
  ctx.scale(scale, scale);
  const ink = dark ? '#ede6da' : '#2b2620';
  const muted = dark ? '#a99f90' : '#6b6257';
  const bg = dark ? '#1f1b16' : '#faf6ef';
  const bar = dark ? '#818cf8' : '#4f46e5';
  const counts = dark ? '#fb923c' : '#ea580c';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ink;
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText(title, 24, 30);
  ctx.font = '11px "JetBrains Mono", monospace';
  ctx.fillStyle = muted;
  ctx.fillText(shots !== undefined ? `bars = probability · dots = measured frequency (${shots} shots)` : 'bars = probability', 24, 48);
  const left = 48;
  const top = 64;
  const bottom = H - 48;
  const plotW = W - left - 24;
  ctx.strokeStyle = muted;
  ctx.lineWidth = 1;
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    const y = bottom - v * (bottom - top);
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + plotW, y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillText(v.toFixed(2), 8, y + 4);
  }
  const slot = plotW / rows.length;
  rows.forEach((r, i) => {
    const x = left + i * slot;
    const h = r.probability * (bottom - top);
    ctx.fillStyle = bar;
    ctx.fillRect(x + slot * 0.18, bottom - h, slot * 0.64, h);
    if (shots !== undefined && r.counts !== undefined) {
      const f = r.counts / shots;
      ctx.fillStyle = counts;
      ctx.beginPath();
      ctx.arc(x + slot / 2, bottom - f * (bottom - top), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ink;
    ctx.save();
    ctx.translate(x + slot / 2, bottom + 14);
    if (rows.length > 8) ctx.rotate(-Math.PI / 4);
    ctx.textAlign = rows.length > 8 ? 'right' : 'center';
    ctx.fillText(`|${r.label}⟩`, 0, 4);
    ctx.restore();
  });
  return canvas;
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => blob && downloadBlob(blob, filename), 'image/png');
}

/** Copy text to the clipboard; resolves false if the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
