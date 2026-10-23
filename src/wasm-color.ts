import { domainColor, type ComplexValue } from "./research-plot-math";
export type Colorizer = (
  value: ComplexValue | null,
) => [number, number, number, number];
/** No memory or pointers cross this ABI; nonfinite inputs remain transparent. */
export function colorizerFromWasm(instance: WebAssembly.Instance): Colorizer {
  const color = instance.exports.domain_color;
  if (typeof color !== "function") throw Error("Missing domain-color kernel.");
  return (value) => {
    if (!value) return [0, 0, 0, 0];
    // libm and JS hypot can straddle the near-zero threshold by one ULP.
    if (Math.abs(value.re) < 2e-14 && Math.abs(value.im) < 2e-14)
      return domainColor(value);
    const packed = color(value.re, value.im) as number;
    return [
      packed & 255,
      (packed >>> 8) & 255,
      (packed >>> 16) & 255,
      packed >>> 24,
    ];
  };
}
export async function loadWasmColor(): Promise<Colorizer | undefined> {
  try {
    const response = await fetch(
      new URL("./engine/numerics.wasm", import.meta.url),
      { signal: AbortSignal.timeout(1500) },
    );
    if (!response.ok) return undefined;
    const { instance } = await WebAssembly.instantiate(
      await response.arrayBuffer(),
    );
    return colorizerFromWasm(instance);
  } catch {
    return undefined;
  } // Unsupported WASM, load failure, or restrictive CSP: use the reference implementation.
}
