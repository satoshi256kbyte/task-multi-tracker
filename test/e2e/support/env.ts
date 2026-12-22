// 偽の API の待ち受けポート。settings.json が拡張機能に渡す取得元の URL と同じ値にする。
export const FAKE_API_PORTS = { backlog: 18080, github: 18081, gitlab: 18082 } as const;
