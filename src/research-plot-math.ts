import { compileResearchExpression, type ComplexValue, type PlotParameters, type ResearchPlotMode, type ResearchExpression } from '@one-more-dimension/math-core';
export { compileResearchExpression, type ComplexValue, type PlotParameters, type ResearchPlotMode, type ResearchExpression } from '@one-more-dimension/math-core';
export { boundedPlotResolution, implicitContours, type PlotPoint, type ContourSegment } from '@one-more-dimension/math-core';

/** Hue = argument; luminosity = bounded magnitude plus periodic log-magnitude rings. */
export function domainColor(value: ComplexValue | null): [number, number, number, number] {
  if (!value) return [0, 0, 0, 0];
  const magnitude = Math.hypot(value.re, value.im);
  if (!Number.isFinite(magnitude)) return [0, 0, 0, 0];
  if (magnitude < 1e-14) return [4, 6, 12, 255];
  const h = ((Math.atan2(value.im, value.re) / (2 * Math.PI)) % 1 + 1) % 1;
  const ring = 0.86 + 0.14 * Math.cos(2 * Math.PI * Math.log2(magnitude));
  const l = (0.20 + 0.48 * magnitude / (1 + magnitude)) * ring;
  const s = 0.79;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const hue6 = h * 6, secondary = chroma * (1 - Math.abs(hue6 % 2 - 1)), base = l - chroma / 2;
  const sectors = [[chroma, secondary, 0], [secondary, chroma, 0], [0, chroma, secondary], [0, secondary, chroma], [secondary, 0, chroma], [chroma, 0, secondary]];
  const rgb = sectors[Math.min(5, Math.floor(hue6))].map(v => Math.round((v + base) * 255));
  return [rgb[0], rgb[1], rgb[2], 255];
}
