//! Small, dependency-free numerical kernels for the browser worker.
//! RGBA is packed with red in the least-significant byte, independent of host memory layout.
use std::f64::consts::PI;

#[unsafe(no_mangle)]
pub extern "C" fn domain_color(re: f64, im: f64) -> u32 {
    let magnitude = re.hypot(im);
    if !magnitude.is_finite() {
        return 0;
    }
    if magnitude < 1e-14 {
        return 4 | (6 << 8) | (12 << 16) | (255 << 24);
    }
    let h = (im.atan2(re) / (2.0 * PI)).rem_euclid(1.0);
    let ring = 0.86 + 0.14 * (2.0 * PI * magnitude.log2()).cos();
    let l = (0.20 + 0.48 * magnitude / (1.0 + magnitude)) * ring;
    let chroma = (1.0 - (2.0 * l - 1.0).abs()) * 0.79;
    let hue6 = h * 6.0;
    let secondary = chroma * (1.0 - (hue6 % 2.0 - 1.0).abs());
    let base = l - chroma / 2.0;
    let rgb = match (hue6.floor() as usize).min(5) {
        0 => [chroma, secondary, 0.0],
        1 => [secondary, chroma, 0.0],
        2 => [0.0, chroma, secondary],
        3 => [0.0, secondary, chroma],
        4 => [secondary, 0.0, chroma],
        _ => [chroma, 0.0, secondary],
    };
    let channel = |v: f64| ((v + base) * 255.0).round() as u32;
    channel(rgb[0]) | (channel(rgb[1]) << 8) | (channel(rgb[2]) << 16) | (255 << 24)
}
