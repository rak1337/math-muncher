/** A bounded set of 1/2/5 ticks, independent of the numerical span. */
export function plotTicks(min: number, max: number, target = 6): number[] {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0 || !Number.isFinite(min) || !Number.isFinite(max)) return [];
  const count = Number.isFinite(target) ? Math.max(2, Math.min(12, Math.floor(target))) : 6;
  const raw = span / count;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map(factor => factor * unit).find(value => value >= raw);
  if (!step || !Number.isFinite(step)) return [];
  const start = Math.ceil(min / step);
  const ticks: number[] = [];
  for (let i = 0; i <= count + 1; i++) {
    const value = Number(((start + i) * step).toPrecision(15));
    if (value > max) break;
    if (value >= min && Number.isFinite(value) && value !== ticks.at(-1)) ticks.push(Object.is(value, -0) ? 0 : value);
  }
  return ticks;
}

export function tickLabel(value: number): string {
  if (value === 0) return '0';
  // Do not round distinct ticks into the same displayed number at large offsets.
  const short = value.toExponential(3);
  if ((Math.abs(value) >= 1e6 || Math.abs(value) < 1e-3) && Number(short) === value)
    return short.replace(/\.?(0+)e/, 'e').replace('e+', 'e');
  return value.toLocaleString('en', { maximumSignificantDigits: 15 });
}
