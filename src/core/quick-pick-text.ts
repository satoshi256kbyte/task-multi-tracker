// QuickPick は `$(名前)` をアイコンとして描く。外部由来の文字は、文字のまま出すために通す(FR-009、R-08)。
export function escapeQuickPickText(text: string): string {
  return text.replaceAll("$(", "\\$(");
}
