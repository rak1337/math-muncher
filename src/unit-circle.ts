const exact: Partial<Record<number, [string, string, string]>> = {
  0: ['0', '1', '0'], 30: ['π/6', '√3/2', '1/2'],
  45: ['π/4', '√2/2', '√2/2'], 60: ['π/3', '1/2', '√3/2'],
  90: ['π/2', '0', '1'], 180: ['π', '−1', '0'],
  270: ['3π/2', '0', '−1'], 360: ['2π', '1', '0'],
};
export const COMMON_ANGLES = [0, 30, 45, 60, 90, 180, 270, 360];
export function unitCircle(degrees: number) {
  if (!Number.isFinite(degrees) || degrees < 0 || degrees > 360)
    throw new Error('Choose an angle from 0° to 360°.');
  const radians = degrees * Math.PI / 180;
  // Preserve exact axis intersections without masking values near a tangent pole.
  const cosine = degrees === 90 || degrees === 270 ? 0 : Math.cos(radians);
  const sine = degrees === 0 || degrees === 180 || degrees === 360 ? 0 : Math.sin(radians);
  return { radians, cosine, sine, tangent: cosine === 0 ? null : sine / cosine, exact: exact[degrees] };
}
