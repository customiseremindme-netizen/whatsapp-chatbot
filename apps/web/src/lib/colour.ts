import {
  defaultConfiguration,
  type PlatformConfiguration,
} from "@portalflow/shared";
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
/** The hue, saturation and lightness of a colour, the last two from 0 to 1. */
function hsl(hex: string) {
  const [red, green, blue] = channels(hex).map((value) => value / 255);
  const high = Math.max(red!, green!, blue!),
    low = Math.min(red!, green!, blue!),
    range = high - low,
    light = (high + low) / 2;
  if (!range) return { hue: 0, strength: 0, light };
  const part =
    high === red
      ? (green! - blue!) / range
      : high === green
        ? (blue! - red!) / range + 2
        : (red! - green!) / range + 4;
  return {
    hue: (((part * 60) % 360) + 360) % 360,
    strength: range / (1 - Math.abs(2 * light - 1)),
    light,
  };
}
function fromHsl(hue: number, strength: number, light: number) {
  const reach = strength * Math.min(light, 1 - light);
  return `#${[0, 8, 4]
    .map((start) => {
      const step = (start + hue / 30) % 12;
      return Math.round(
        255 * (light - reach * Math.max(-1, Math.min(step - 3, 9 - step, 1))),
      )
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}
/**
 * A light tint of a colour for links on a dark page. Mixing in white alone turns a deep
 * blue grey, and the link then looks like ordinary text, so this keeps the colour strong.
 */
function glow(colour: string, background: string) {
  const { hue, strength, light } = hsl(colour);
  // Greys stay grey, and very strong colours calm down, so no link shines like a neon sign.
  const kept = strength < 0.25 ? strength : 0.75;
  for (
    let lightness = Math.max(light, 0.68);
    lightness < 1;
    lightness += 0.02
  ) {
    const shade = fromHsl(hue, kept, lightness);
    if (contrast(shade, background) >= 6) return shade;
  }
  return white;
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
    "--link-dark": glow(brand, mix("#191c28", brand, 0.36)),
  };
}
export type Colours = Pick<
  PlatformConfiguration,
  "primaryColor" | "accentColor"
>;
/** Pairs that go well together, for people who do not want to pick colours themselves. */
export const colourPairs: (Colours & { name: string })[] = [
  {
    name: "Blue and lime",
    primaryColor: defaultConfiguration.primaryColor,
    accentColor: defaultConfiguration.accentColor,
  },
  { name: "Forest and amber", primaryColor: "#14532D", accentColor: "#FBBF24" },
  { name: "Violet and mint", primaryColor: "#5B21B6", accentColor: "#6EE7B7" },
  { name: "Teal and coral", primaryColor: "#0F5C58", accentColor: "#FF9A76" },
  { name: "Wine and peach", primaryColor: "#7A1F3D", accentColor: "#FFC48C" },
  { name: "Black and yellow", primaryColor: "#23262F", accentColor: "#FACC15" },
];
