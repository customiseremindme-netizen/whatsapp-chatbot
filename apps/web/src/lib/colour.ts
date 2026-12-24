/** Readable colours for any brand colour that the super admin picks. */
const channels = (hex: string) =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
function luminance(hex: string) {
  const [red, green, blue] = channels(hex).map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}
/** Contrast from 1 to 21. Normal text needs at least 4.5. */
export function contrast(one: string, two: string) {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}
const mix = (from: string, to: string, share: number) =>
  `#${channels(from)
    .map((value, index) =>
      Math.round(value + (channels(to)[index]! - value) * share)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
const white = "#ffffff",
  dark = "#14151c";
const textOn = (background: string) =>
  contrast(background, white) >= 4.5 ||
  contrast(background, white) > contrast(background, dark)
    ? white
    : dark;
/** The colour itself, or the nearest shade of it that can be read on the background. */
function readable(colour: string, background: string) {
  const towards = textOn(background);
  for (let share = 0; share < 1; share += 0.05) {
    const shade = mix(colour, towards, share);
    if (contrast(shade, background) >= 4.6) return shade;
  }
  return towards;
}
export function brandColours(brand: string, accent: string) {
  return {
    "--brand": brand,
    "--on-brand": textOn(brand),
    "--accent": accent,
    "--on-accent": textOn(accent),
    "--accent-on-brand": readable(accent, brand),
    "--accent-on-ink": readable(accent, mix(dark, brand, 0.22)),
    "--link-light": readable(brand, mix(white, brand, 0.12)),
    "--link-dark": readable(brand, mix("#191c28", brand, 0.36)),
  };
}
