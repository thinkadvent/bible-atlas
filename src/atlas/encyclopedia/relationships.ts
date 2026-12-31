import type { kin } from "../compare";

type Link = NonNullable<ReturnType<typeof kin.get>>[number];
type Graph = ReadonlyMap<string, readonly Link[]>;

export type Step = {
  from: string;
  to: string;
  fromRole: string;
  toRole: string;
  link: Link;
};

export function relationshipPath(
  graph: Graph,
  from: string,
  to: string,
): Step[] | null {
  if (from === to) return [];
  if (!graph.has(from) || !graph.has(to)) return null;

  // Match the family tree's tie-break by always tracing parents from the
  // descendant. For mixed paths, stable IDs fix the search order both ways.
  const [a, b] = from < to ? [from, to] : [to, from];
  const path =
    walk(graph, a, b, "up") ??
    walk(graph, b, a, "up") ??
    walk(graph, a, b, "any");
  if (!path || path[0].from === from) return path;
  return path.reverse().map((step) => ({
    from: step.to,
    to: step.from,
    fromRole: step.toRole,
    toRole: step.fromRole,
    link: step.link,
  }));
}

// A step is one recorded link, not one generation. Keep the original record
// intact even when walking backwards: its direction matters for the evidence.
function walk(graph: Graph, from: string, to: string, direction: "up" | "any") {
  const queue = [from];
  const arrival = new Map<string, Step>();
  for (const id of queue) {
    for (const link of graph.get(id) ?? []) {
      const forward = id === link.from;
      if (direction === "up" && (link.kind !== "parent" || forward)) continue;
      const next = forward ? link.to : link.from;
      if (next === from || arrival.has(next)) continue;
      arrival.set(next, {
        from: id,
        to: next,
        fromRole: forward ? link.role : link.inverse,
        toRole: forward ? link.inverse : link.role,
        link,
      });
      if (next === to) {
        const path: Step[] = [];
        for (let step = arrival.get(next); step; step = arrival.get(step.from)) {
          path.push(step);
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

// Use terms like 曾祖母 only for a chain that never changes direction.
export function descent(path: Step[]) {
  const first = path[0];
  if (!first) return null;
  const down = first.from === first.link.from;
  if (path.some((s) => s.link.kind !== "parent" || (s.from === s.link.from) !== down)) {
    return null;
  }
  const links = path.map((s) => s.link);
  return down ? links : links.reverse();
}
