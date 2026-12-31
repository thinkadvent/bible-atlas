import { kin, relatives } from "./compare";

export type Direction = "祖先" | "后裔";
export type Branch = {
  id: string;
  label: string;
  children: Branch[];
  // The other parent is looked up from this child's links, never from a marriage.
  other?: { role: string; id?: string; inferred?: boolean; ref?: string };
};

function ancestorLabel(path: string[]): string {
  const role = path.at(-1)!;
  if (path.length === 1 || role === "亲长") return role;
  const suffix = role === "母亲" ? "母" : "父";
  if (path.length === 2 && path[0] !== "亲长")
    return (path[0] === "母亲" ? "外祖" : "祖") + suffix;
  if (path.length <= 4) {
    // E.g. 祖母的父亲 and 外祖父的父亲 are different branches.
    if (path.slice(0, -1).every((parent) => parent === "父亲"))
      return (path.length === 3 ? "曾祖" : "高祖") + suffix;
    return ancestorLabel(path.slice(0, -1)) + "的" + role;
  }
  return `${path.length}世祖${suffix === "母" ? "母" : ""}`;
}

function descendantLabel(path: string[]) {
  if (path.length === 1) return path[0];
  const daughter = path.at(-1) === "女儿";
  if (path.length === 2)
    return path[0] === "女儿"
      ? daughter
        ? "外孙女"
        : "外孙"
      : daughter
        ? "孙女"
        : "孙子";
  if (path.length === 3)
    return (
      (path.slice(0, -1).includes("女儿") ? "外曾孙" : "曾孙") +
      (daughter ? "女" : "")
    );
  return path.length === 4
    ? daughter
      ? "玄孙女"
      : "玄孙"
    : `第${path.length}代后裔`;
}

function otherParent(child: string, parent: string, parentRole: string) {
  const link = kin
    .get(child)
    ?.find(
      (edge) =>
        edge.kind === "parent" && edge.to === child && edge.from !== parent,
    );
  if (!link)
    return {
      role:
        parentRole === "父亲"
          ? "母亲"
          : parentRole === "母亲"
            ? "父亲"
            : "另一方",
    };
  return {
    id: link.from,
    role: link.role,
    inferred: link.basis === "inferred",
    ref: link.ref,
  };
}

export function familyBranches(id: string, direction: Direction) {
  const root: Branch = { id, label: "本人", children: [] };
  const queue = [{ node: root, path: [] as string[], inferred: false }];
  const seen = new Set([id]);
  const up = direction === "祖先";
  let previewCount = 0;
  // Shared relatives appear once, on the shortest path.
  for (const { node, path, inferred } of queue) {
    for (const link of relatives(node.id)) {
      if (link.kind !== "parent" || link.row !== (up ? "长辈" : "晚辈"))
        continue;
      const next = link.member.id;
      if (seen.has(next)) continue;
      seen.add(next);
      const steps = [...path, link.label];
      const uncertain = inferred || link.basis === "inferred";
      const child: Branch = {
        id: next,
        label:
          (up ? ancestorLabel(steps) : descendantLabel(steps)) +
          (uncertain ? "（推定）" : ""),
        children: [],
        other: up ? undefined : otherParent(next, node.id, link.role),
      };
      node.children.push(child);
      queue.push({ node: child, path: steps, inferred: uncertain });
      if (steps.length <= 3) previewCount++;
    }
  }
  return {
    root,
    levels: queue.at(-1)!.path.length,
    count: queue.length - 1,
    defaultDepth: !up && previewCount > 12 ? 1 : 3,
  };
}

export function groupChildren(node: Branch) {
  const groups = new Map<string, Branch[]>();
  for (const child of node.children) {
    const other = child.other!;
    const key = [other.role, other.id, other.inferred].join(":");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(child);
  }
  // Follow the order in the family profile. Unidentified parents come last.
  const partners = relatives(node.id)
    .filter((r) => r.kind === "spouse")
    .map((r) => r.member.id);
  function rank(children: Branch[]) {
    const id = children[0].other!.id;
    if (!id) return partners.length + 1;
    return partners.includes(id) ? partners.indexOf(id) : partners.length;
  }
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
}
