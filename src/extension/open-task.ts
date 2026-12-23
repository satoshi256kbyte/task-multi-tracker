// 課題を元のサービスで開く(FR-009、SC-008)。Webview から受けるのは id だけで、URL は控えから引く。
// vscode に依存せず、ブラウザで開く処理は引数で受ける(ユニットテストできるように)。
import type { ResolvedSource } from "../config/settings";
import type { CacheFile } from "../core/types";

function parse(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** ポートの書き方の違い(省略とデフォルト値)をなくして比べる */
function effectivePort(url: URL): string {
  if (url.port !== "") return url.port;
  return url.protocol === "https:" ? "443" : "80";
}

/** `https://`、ユーザー情報なし、hostname(小文字)とポートが取得元と完全に同じときだけ true */
function matchesSource(url: URL, source: ResolvedSource): boolean {
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return false;
  const base = parse(source.url);
  if (base === null) return false;
  return (
    url.hostname.toLowerCase() === base.hostname.toLowerCase() &&
    effectivePort(url) === effectivePort(base)
  );
}

/** 案件の取得元の控えから id を探し、開いてよい URL だけ返す。なければ null */
export function resolveOpenableUrl(
  id: string,
  sources: readonly ResolvedSource[],
  cache: CacheFile,
): string | null {
  for (const source of sources) {
    const task = cache.sources[source.key]?.tasks.find((t) => t.id === id);
    if (task === undefined) continue;
    const url = parse(task.url);
    return url !== null && matchesSource(url, source) ? task.url : null;
  }
  return null;
}

/** 開いてよいときだけ open を呼ぶ。開けない id は何もしない */
export async function openTask(
  id: string,
  sources: readonly ResolvedSource[],
  cache: CacheFile,
  open: (url: string) => PromiseLike<unknown>,
): Promise<void> {
  const url = resolveOpenableUrl(id, sources, cache);
  if (url !== null) await open(url);
}
