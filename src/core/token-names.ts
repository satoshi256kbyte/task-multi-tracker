// 画面が「ある」「ない」を調べる環境変数の名前(FR-014、research R-08、R-10)。純粋関数。

/** 割り当ての `tokenEnv` と、キーのある案件ごとの `<tokenEnv>_<キー>`。重複しない */
export function tokenEnvNames(
  credentials: readonly { tokenEnv: string }[],
  projects: readonly { key?: string }[],
): string[] {
  const keys = [
    ...new Set(projects.flatMap((p) => (p.key === undefined || p.key === "" ? [] : [p.key]))),
  ];
  const names = new Set<string>();
  for (const { tokenEnv } of credentials) {
    names.add(tokenEnv);
    for (const key of keys) names.add(`${tokenEnv}_${key}`);
  }
  return [...names];
}
