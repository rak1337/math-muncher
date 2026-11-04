export type PlotPoint = { x: number; y: number };
export type ContourSegment = [PlotPoint, PlotPoint];

export function boundedPlotResolution(requested: number, minimum = 16, maximum = 160): number {
  return Math.max(minimum, Math.min(maximum, Number.isFinite(requested) ? Math.round(requested) : minimum));
}

/** Bracket roots and reject sign changes that do not approach zero, including poles. */
function crossing(f: (x: number, y: number) => number, p: PlotPoint, q: PlotPoint, fp: number, fq: number): PlotPoint | null {
  if (!Number.isFinite(fp) || !Number.isFinite(fq) || (fp > 0) === (fq > 0) && fp !== 0 && fq !== 0) return null;
  if (fp === 0) return p;
  if (fq === 0) return q;
  const tolerance = Math.max(1e-10, Math.min(Math.abs(fp), Math.abs(fq)) * 0.002);
  let lo = p, hi = q, flo = fp;
  let best = Math.abs(fp) < Math.abs(fq) ? p : q;
  let bestResidual = Math.min(Math.abs(fp), Math.abs(fq));
  for (let i = 0; i < 18; i++) {
    const mid = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 };
    const fm = f(mid.x, mid.y);
    if (!Number.isFinite(fm)) return null;
    if (Math.abs(fm) < bestResidual) { best = mid; bestResidual = Math.abs(fm); }
    if (fm === 0) return mid;
    if ((fm > 0) === (flo > 0)) { lo = mid; flo = fm; } else hi = mid;
  }
  return bestResidual <= tolerance ? best : null;
}

/** Bounded marching squares. This samples geometry; it cannot certify topology or all roots. */
export function implicitContours(f: (x: number, y: number) => number, extent: number, requestedResolution = 88): ContourSegment[] {
  if (!Number.isFinite(extent) || extent <= 0 || extent > 1e4) return [];
  const n = boundedPlotResolution(requestedResolution);
  const step = 2 * extent / n;
  const values = new Float64Array((n + 1) * (n + 1));
  for (let row = 0; row <= n; row++) for (let col = 0; col <= n; col++) values[row * (n + 1) + col] = f(-extent + col * step, -extent + row * step);
  const segments: ContourSegment[] = [];
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    const x = -extent + col * step, y = -extent + row * step;
    const points = [{ x, y }, { x: x + step, y }, { x: x + step, y: y + step }, { x, y: y + step }];
    const val = [values[row * (n + 1) + col], values[row * (n + 1) + col + 1], values[(row + 1) * (n + 1) + col + 1], values[(row + 1) * (n + 1) + col]];
    if (val.some(v => !Number.isFinite(v))) continue;
    const edges: { edge: number; point: PlotPoint }[] = [];
    for (let edge = 0; edge < 4; edge++) {
      const next = (edge + 1) % 4;
      if (val[edge] === 0 && val[next] === 0) continue;
      const point = crossing(f, points[edge], points[next], val[edge], val[next]);
      if (point && !edges.some(entry => Math.hypot(entry.point.x - point.x, entry.point.y - point.y) < step * 1e-8)) edges.push({ edge, point });
    }
    if (edges.length === 2) segments.push([edges[0].point, edges[1].point]);
    else if (edges.length === 4) {
      const center = f(x + step / 2, y + step / 2);
      if (!Number.isFinite(center)) continue;
      const matching = (center > 0) === (val[0] > 0);
      const pairs = matching ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
      for (const [a, b] of pairs) segments.push([edges[a].point, edges[b].point]);
    }
  }
  return segments;
}

