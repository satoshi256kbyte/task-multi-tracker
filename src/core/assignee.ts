// 担当者の名寄せの型。VS Code に依存しない。形の正本は docs/データ構造.md。
import type { Service } from "./types";

/** 設定 `taskMultiTracker.members` の1行(検査済み) */
export interface Member {
  name: string;
  accounts: string[];
}

/** 自動でまとめた1組 */
export interface AssigneeGroup {
  /** 元の表記の集合 */
  spellings: Set<string>;
  /** 各表記を出したサービスの集合 */
  services: Set<Service>;
  /** 元の表記 → その表記を出したサービス */
  origins: Map<string, Set<Service>>;
  /** 元の表記のコードポイント順の最小(FR-004) */
  displayName: string;
}

/** メモリの中だけで持つ索引 */
export interface AssigneeIndex {
  /** そろえた文字列 → メンバーの番号 */
  byAccount: Map<string, number>;
  /** そろえた文字列 → 組 */
  groups: Map<string, AssigneeGroup>;
  /** 対応表(上のメンバーが先) */
  members: readonly Member[];
  /** メンバーの番号 → 見つかった元の表記とサービス */
  memberSpellings: Map<number, Map<string, Set<Service>>>;
  /** そろえた文字列が空の表記 → サービス。組にしない(FR-004) */
  unmatched: Map<string, Set<Service>>;
}

/** コマンドの一覧の1行 */
export interface Person {
  kind: "member" | "auto" | "unmatched";
  displayName: string;
  spellings: { spelling: string; service: Service }[];
  auto: boolean;
}

/** 索引を作るときに渡す、課題の担当とサービス */
export interface AssigneeEntry {
  assignee: string | null;
  service: Service;
}

/** 画面に出す文字列の上限(FR-009) */
const MAX_DISPLAY = 100;

/**
 * 比べる前にそろえる(FR-004、research R-02)。
 * 空白(`\s` と全角の空白)と ASCII の記号を取り除き、小文字にする。NFKC は使わない。
 */
export function normalizeKey(text: string): string {
  return text.replace(/[\s\u3000!-/:-@[-`{-~]/g, "").toLowerCase();
}

/** 100文字(コードポイント)を超える分を切り、`…` を付ける。比べるのは切る前 */
function clip(text: string): string {
  const points = Array.from(text);
  return points.length > MAX_DISPLAY ? `${points.slice(0, MAX_DISPLAY).join("")}…` : text;
}

const SERVICE_NAMES: Record<Service, string> = {
  backlog: "Backlog",
  github: "GitHub",
  gitlab: "GitLab",
};

/** コードポイント単位で比べる。JS の `<` は UTF-16 の単位で比べるので使わない(research R-03) */
export function compareCodePoints(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  const length = Math.min(x.length, y.length);
  for (let i = 0; i < length; i++) {
    const diff = (x[i]?.codePointAt(0) ?? 0) - (y[i]?.codePointAt(0) ?? 0);
    if (diff !== 0) return diff;
  }
  return x.length - y.length;
}

function addService<K>(map: Map<K, Set<Service>>, key: K, service: Service): void {
  const found = map.get(key);
  if (found === undefined) map.set(key, new Set([service]));
  else found.add(service);
}

/** 対応表と、全案件の保存済みの課題から索引を作る。上のメンバーが先に入る(FR-003) */
export function buildAssigneeIndex(
  entries: readonly AssigneeEntry[],
  members: readonly Member[],
): AssigneeIndex {
  const byAccount = new Map<string, number>();
  members.forEach((member, number) => {
    for (const account of member.accounts) {
      const key = normalizeKey(account);
      if (key !== "" && !byAccount.has(key)) byAccount.set(key, number);
    }
  });
  const groups = new Map<string, AssigneeGroup>();
  const memberSpellings = new Map<number, Map<string, Set<Service>>>();
  const unmatched = new Map<string, Set<Service>>();
  for (const { assignee, service } of entries) {
    if (assignee === null) continue;
    const key = normalizeKey(assignee);
    if (key === "") {
      addService(unmatched, assignee, service);
      continue;
    }
    const number = byAccount.get(key);
    if (number !== undefined) {
      const spellings = memberSpellings.get(number) ?? new Map<string, Set<Service>>();
      memberSpellings.set(number, spellings);
      addService(spellings, assignee, service);
      continue;
    }
    let group = groups.get(key);
    if (group === undefined) {
      group = {
        spellings: new Set(),
        services: new Set(),
        origins: new Map(),
        displayName: assignee,
      };
      groups.set(key, group);
    }
    group.spellings.add(assignee);
    group.services.add(service);
    addService(group.origins, assignee, service);
    if (compareCodePoints(assignee, group.displayName) < 0) group.displayName = assignee;
  }
  return { byAccount, groups, members, memberSpellings, unmatched };
}

function describeOrigins(origins: ReadonlyMap<string, ReadonlySet<Service>>): string[] {
  return [...origins.keys()]
    .sort(compareCodePoints)
    .flatMap((spelling) =>
      [...(origins.get(spelling) ?? [])]
        .sort()
        .map((service) => `${clip(spelling)}(${SERVICE_NAMES[service]})`),
    );
}

/** 担当 `null` のときだけ `name` が `null`。決まらない担当者は元の表記を返す */
export function resolve(
  index: AssigneeIndex,
  assignee: string | null,
): { name: string | null; tip: string | null } {
  if (assignee === null) return { name: null, tip: null };
  const key = normalizeKey(assignee);
  if (key === "") return { name: clip(assignee), tip: null };
  const number = index.byAccount.get(key);
  const member = number === undefined ? undefined : index.members[number];
  if (member !== undefined) return { name: clip(member.name), tip: null };
  const group = index.groups.get(key);
  if (group === undefined) return { name: clip(assignee), tip: null };
  const tip = group.spellings.size >= 2 ? describeOrigins(group.origins).join("、") : null;
  return { name: clip(group.displayName), tip };
}

function spellingList(origins: ReadonlyMap<string, ReadonlySet<Service>>): Person["spellings"] {
  return [...origins.keys()]
    .sort(compareCodePoints)
    .flatMap((spelling) =>
      [...(origins.get(spelling) ?? [])].sort().map((service) => ({ spelling, service })),
    );
}

/** コマンドの一覧。対応表の人は `members` の順、自動の人は表示名の順、決まらない人は元の表記の順(R-09) */
export function listPeople(index: AssigneeIndex): Person[] {
  const people: Person[] = index.members.map((member, number) => ({
    kind: "member",
    displayName: clip(member.name),
    spellings: spellingList(index.memberSpellings.get(number) ?? new Map<string, Set<Service>>()),
    auto: false,
  }));
  const autos: { key: string; person: Person; sort: string }[] = [];
  const singles: { sort: string; person: Person }[] = [];
  for (const [key, group] of index.groups) {
    const auto = group.spellings.size >= 2;
    const person: Person = {
      kind: auto ? "auto" : "unmatched",
      displayName: clip(group.displayName),
      spellings: spellingList(group.origins),
      auto,
    };
    if (auto) autos.push({ key, person, sort: group.displayName });
    else singles.push({ sort: group.displayName, person });
  }
  for (const [spelling, services] of index.unmatched) {
    singles.push({
      sort: spelling,
      person: {
        kind: "unmatched",
        displayName: clip(spelling),
        spellings: spellingList(new Map<string, Set<Service>>([[spelling, services]])),
        auto: false,
      },
    });
  }
  autos.sort((a, b) => compareCodePoints(a.sort, b.sort) || compareCodePoints(a.key, b.key));
  singles.sort((a, b) => compareCodePoints(a.sort, b.sort));
  return [...people, ...autos.map((a) => a.person), ...singles.map((s) => s.person)];
}
