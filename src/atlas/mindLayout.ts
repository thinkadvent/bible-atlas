import { memberById, relatives } from "./compare";
import { groupChildren, type Branch } from "./genealogy";

export type MindNode = {
  key: string;
  id?: string;
  label: string;
  name: string;
  kind: "root" | "ancestor" | "child" | "parent" | "relative";
  tone: string;
  x: number;
  y: number;
  width: number;
  height: number;
  expanded?: boolean;
  parent?: string;
  ref?: string;
};

export type MindEdge = {
  from: string;
  to: string;
  path: string;
  tone: string;
  dashed: boolean;
};

type Limb = MindNode & { branches: Limb[]; span: number };
type Options = {
  ancestors: Branch;
  descendants: Branch;
  up: number;
  down: number;
  compact: boolean;
  overrides: Map<string, boolean>;
};

const inks = ["clay", "lake", "iris", "ochre", "pine"];

// Give each subtree a continuous band so distant cousins cannot overlap. On
// phones the top generations grow vertically, leaving the full width for kids.
export function mindLayout({
  ancestors,
  descendants,
  up,
  down,
  compact,
  overrides,
}: Options) {
  const nodes: MindNode[] = [];
  const edges: MindEdge[] = [];
  const column = compact ? 168 : 198;
  const space = compact ? 9 : 13;

  function make(
    key: string,
    kind: MindNode["kind"],
    id: string | undefined,
    label: string,
    tone: string,
  ): Limb {
    const name = id ? memberById[id].name : "暂未收录";
    const big = kind === "root";
    const stacked = kind === "ancestor" || kind === "parent" || big;
    const width = big
      ? compact
        ? 132
        : 166
      : stacked
        ? compact
          ? 108
          : 124
        : compact
          ? 122
          : 146;
    const height = big
      ? compact
        ? 60
        : 86
      : stacked || label.length + name.length > 9
        ? compact
          ? 48
          : 62
        : compact
          ? 38
          : 44;
    return {
      key,
      id,
      kind,
      name,
      label,
      tone,
      x: 0,
      y: 0,
      width,
      height,
      span: height + space,
      branches: [],
    };
  }

  function branch(
    person: Branch,
    upward: boolean,
    depth: number,
    tone: string,
  ): Limb {
    const node = make(
      upward ? `ancestor:${person.id}` : person.id,
      upward ? "ancestor" : "child",
      person.id,
      person.label,
      tone,
    );
    if (person.children.length) {
      node.expanded = overrides.get(node.key) ?? depth < (upward ? up : down);
      if (node.expanded) {
        node.branches = upward
          ? person.children.map((p) => branch(p, true, depth + 1, tone))
          : households(person, depth + 1, tone);
      }
    }
    return node;
  }

  function households(
    person: Branch,
    depth: number,
    inherited?: string,
  ): Limb[] {
    return groupChildren(person).map((siblings, i) => {
      const { id, role, inferred, ref } = siblings[0].other!;
      const tone = inherited ?? inks[i % inks.length];
      const node = make(
        `group:${person.id}:${siblings[0].id}`,
        "parent",
        id,
        inferred ? `${role}（推定）` : `子女的${role}`,
        tone,
      );
      node.ref = ref;
      if (siblings.length > 1) node.expanded = overrides.get(node.key) ?? true;
      if (node.expanded !== false)
        node.branches = siblings.map((kid) => branch(kid, false, depth, tone));
      return node;
    });
  }

  const root = make("root", "root", ancestors.id, "本人", "pine");
  const left = ancestors.children.map((p) => branch(p, true, 1, "pine"));
  const right = households(descendants, 1);
  // Relatives without a parent-child link get an explicitly labelled dashed
  // branch. Never route a child through a spouse on the basis of marriage.
  for (const link of relatives(ancestors.id)) {
    if (link.kind === "lineage" || link.kind === "parent") continue;
    if (right.some((n) => n.id === link.member.id)) continue;
    const node = make(
      `related:${link.member.id}`,
      "relative",
      link.member.id,
      link.label + (link.basis === "inferred" ? "（推定）" : ""),
      "sand",
    );
    if (link.row === "长辈" || (link.kind === "sibling" && !compact))
      left.push(node);
    else right.push(node);
  }

  function measure(node: Limb, vertical: boolean): number {
    const size = vertical ? node.width + 24 : node.height + space;
    const total = node.branches.reduce(
      (sum, child) => sum + measure(child, vertical),
      0,
    );
    node.span = Math.max(size, total);
    if (node.kind === "parent") node.span += compact ? 5 : 16;
    return node.span;
  }

  function connect(a: MindNode, b: MindNode, path: string, tone = b.tone) {
    b.parent = a.key;
    edges.push({
      from: a.key,
      to: b.key,
      path,
      tone,
      dashed: b.kind === "relative" || !b.id || b.label.includes("推定"),
    });
  }

  function place(
    origin: Limb,
    limbs: Limb[],
    sign: 1 | -1,
    level: number,
    singleChain = true,
  ) {
    const vertical = compact && sign === -1;
    const phoneFork = compact && origin === root && sign === 1;
    const span = limbs.reduce((s, child) => s + child.span, 0);
    let start = phoneFork
      ? root.height / 2 + 18
      : (vertical ? origin.x : origin.y) - span / 2;
    for (const n of limbs) {
      const middle = start + n.span / 2;
      start += n.span;
      if (vertical) {
        n.x = middle;
        n.y = origin.y - 84;
        const y = (origin.y + n.y) / 2;
        connect(
          origin,
          n,
          `M${origin.x},${origin.y} C${origin.x},${y} ${n.x},${y} ${n.x},${n.y}`,
        );
      } else if (phoneFork) {
        n.x = -69;
        n.y = middle;
        // A shared trunk runs down the left margin to each parent on mobile.
        const y = root.height / 2 + 9;
        connect(
          root,
          n,
          `M0,0 V${y - 9} Q0,${y} -10,${y} H-132 Q-145,${y} -145,${y + 13} V${n.y - 12} Q-145,${n.y} -133,${n.y} H${n.x}`,
          "sand",
        );
      } else {
        n.x =
          origin.x +
          sign *
            (sign < 0
              ? origin === root
                ? 204
                : 177
              : origin === root
                ? 244
                : column);
        n.y = middle;
        // A single chain reads more clearly as a gently rising stem.
        if (sign < 0 && singleChain && limbs.length === 1 && level <= 3)
          n.y -= [0, 54, 34, 16][level];
        const x1 = origin.x + sign * (origin.width / 2 - 3);
        const x2 = n.x - sign * (n.width / 2 - 3);
        const cx = x1 + (x2 - x1) * 0.5;
        connect(
          origin,
          n,
          `M${x1},${origin.y} C${cx},${origin.y} ${cx},${n.y} ${x2},${n.y}`,
        );
      }
      nodes.push(n);
      place(n, n.branches, sign, level + 1, singleChain && limbs.length === 1);
    }
  }
  nodes.push(root);
  left.forEach((n) => measure(n, compact));
  right.forEach((n) => measure(n, false));
  place(root, left, -1, 1);
  place(root, right, 1, 1);
  return { nodes, edges };
}
