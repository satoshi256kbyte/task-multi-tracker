// 札とアイコンの色のコントラスト比(WCAG 2.x の相対輝度。research R-05)。
// 色はここが正本で、webview/index.html の CSS は同じ値を使う。テストが 4.5:1 と 3:1 を確かめる。

export interface TagColors {
  fill: string;
  text: string;
}

/** 塗りの札の色。塗りも文字も、明るいテーマと暗いテーマで同じ(札の色は固定) */
export const FILLED_TAG_COLORS = {
  approved: { fill: "#1b5e20", text: "#ffffff" },
  changes_requested: { fill: "#ff9800", text: "#000000" },
  ci_success: { fill: "#2e7d32", text: "#ffffff" },
  ci_failure: { fill: "#b71c1c", text: "#ffffff" },
  ci_running: { fill: "#fdd835", text: "#000000" },
  conflict: { fill: "#d32f2f", text: "#ffffff" },
} as const satisfies Record<string, TagColors>;

/** アイコンの色(テーマの文字の色の代表値)と、そのテーマの背景の色 */
export const ICON_COLORS = {
  light: { icon: "#3b3b3b", background: "#ffffff" },
  dark: { icon: "#cccccc", background: "#1f1f1f" },
} as const;

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function channels(color: string): [number, number, number] | null {
  if (!HEX.test(color)) return null;
  const digits = color.slice(1);
  const full = digits.length === 3 ? digits.replace(/./g, (c) => c + c) : digits;
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number];
}

function luminance(color: string): number {
  const rgb = channels(color);
  if (rgb === null) return Number.NaN;
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 2色のコントラスト比(1〜21)。色が #rgb か #rrggbb でなければ NaN */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
