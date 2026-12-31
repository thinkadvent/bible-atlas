import {
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ChevronDown,
  Focus,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
} from "lucide-react";
import { familyBranches } from "./genealogy";
import { mindLayout, type MindNode } from "./mindLayout";
import "./mind-map.css";

type Point = { x: number; y: number };
type View = Point & { scale: number };
type Size = { width: number; height: number };
const center = ({ width, height }: Size) => ({ x: width / 2, y: height / 2 });
const midpoint = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function bounds(nodes: MindNode[]) {
  return {
    left: Math.min(...nodes.map((n) => n.x - n.width / 2)) - 28,
    right: Math.max(...nodes.map((n) => n.x + n.width / 2)) + 28,
    top: Math.min(...nodes.map((n) => n.y - n.height / 2)) - 25,
    bottom: Math.max(...nodes.map((n) => n.y + n.height / 2)) + 20,
  };
}

function fit(
  nodes: MindNode[],
  size: Size,
  minimum: number,
  focus = nodes,
): View {
  const { left, right, top, bottom } = bounds(focus);
  const scale = Math.max(
    minimum,
    Math.min(1, size.width / (right - left), size.height / (bottom - top)),
  );
  const all = bounds(nodes);
  const x = (size.width - (all.right + all.left) * scale) / 2;
  const y = (size.height - (all.bottom + all.top) * scale) / 2;
  if (!minimum) {
    // Use the spare space around a focused branch to retain context instead
    // of leaving half the screen empty beyond the outermost child.
    return {
      x: Math.max(-left * scale, Math.min(x, size.width - right * scale)),
      y: Math.max(-top * scale, Math.min(y, size.height - bottom * scale)),
      scale,
    };
  }
  // With a large family start at the focal person, not the distant leaves.
  const compact = size.width <= 660;
  const margin = compact ? size.width / 2 : 120 * scale;
  return {
    x:
      (right - left) * scale <= size.width + 1
        ? x
        : Math.max(margin, Math.min(size.width - margin, x)),
    y: Math.max(
      compact && top < -100 ? 132 * scale : 60,
      Math.min(size.height - 60, y),
    ),
    scale,
  };
}

function zoom(view: View, factor: number, point: Point): View {
  const scale = Math.max(0.001, Math.min(2.5, view.scale * factor));
  return {
    x: point.x + ((view.x - point.x) * scale) / view.scale,
    y: point.y + ((view.y - point.y) * scale) / view.scale,
    scale,
  };
}

// Move a newly opened branch into view without losing its point of origin.
function reveal(view: View, node: MindNode, size: Size, opening = false) {
  const { scale } = view;
  const inset = (node.width * scale) / 2 + 22;
  const far = node.kind === "ancestor" ? -1 : 1;
  const room = opening
    ? Math.min(395 * scale, Math.max(0, size.width - inset * 2))
    : 0;
  const x = Math.max(
    inset + (far < 0 ? room : 0),
    Math.min(
      size.width - inset - (far > 0 ? room : 0),
      view.x + node.x * scale,
    ),
  );
  const y = Math.max(65, Math.min(size.height - 65, view.y + node.y * scale));
  return { scale, x: x - node.x * scale, y: y - node.y * scale };
}

function frameLayout(
  nodes: MindNode[],
  size: Size,
  view: View,
  before: MindNode | null,
) {
  const after = before && nodes.find((n) => n.key === before.key);
  if (!before || !after)
    return fit(nodes, size, size.width <= 660 ? 0.68 : 0.58);
  if (after.expanded) {
    // Keep the diagram together if readable. Otherwise frame the opened
    // family, including the children beyond the other parent.
    const overview = fit(nodes, size, 0);
    if (overview.scale >= 0.78) return overview;
    const direct = nodes.filter((n) => n.parent === after.key);
    const partners = new Set(
      direct.filter((n) => n.kind === "parent").map((n) => n.key),
    );
    const opened = [
      after,
      ...direct,
      ...nodes.filter((n) => n.parent && partners.has(n.parent)),
    ];
    const target = fit(nodes, size, 0, opened);
    if (target.scale >= 0.58) return target;
  }
  return reveal(
    {
      ...view,
      x: view.x + (before.x - after.x) * view.scale,
      y: view.y + (before.y - after.y) * view.scale,
    },
    after,
    size,
    after.expanded,
  );
}

function depthLabel(n: number) {
  return n === Infinity ? "全部" : `${n}代`;
}

function Depth({
  title,
  value,
  family,
  change,
}: {
  title: string;
  value?: number;
  family: ReturnType<typeof familyBranches>;
  change: (depth: number) => void;
}) {
  return (
    <label
      className="mind-depth"
      title={`已收录${family.count}位${title}，共${family.levels}代`}
    >
      {title}
      <select
        aria-label={`${title}代数`}
        value={!family.count ? "empty" : (value ?? "custom")}
        disabled={!family.count}
        onChange={(e) => change(Number(e.target.value))}
      >
        {!family.count && (
          <option disabled value="empty">
            暂无
          </option>
        )}
        {value === undefined && (
          <option disabled value="custom">
            自定
          </option>
        )}
        {[1, 2, 3, 5, Infinity].map((n) => (
          <option key={n} value={n}>
            {depthLabel(n)}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}

function toggleLabel(n: MindNode) {
  const action = n.expanded ? "收起" : "展开";
  if (n.kind === "parent") return `${action}${n.name}这一支`;
  return `${action}${n.name}的${n.kind === "ancestor" ? "祖先" : "子女"}`;
}

type DiagramProps = {
  layout: ReturnType<typeof mindLayout>;
  choose: (id: string) => void;
  toggle: (node: MindNode) => void;
  showDetails: () => void;
};

// The camera moves often. Only rebuild the nodes and curves when the family changes.
const Diagram = memo(function Diagram({
  layout,
  choose,
  toggle,
  showDetails,
}: DiagramProps) {
  const rootName = layout.nodes[0].name;
  return (
    <>
      <svg aria-hidden="true" className="mind-links" width="1" height="1">
        {layout.edges.map((edge) => (
          <path
            key={edge.to}
            data-from={edge.from}
            data-to={edge.to}
            data-tone={edge.tone}
            d={edge.path}
            strokeDasharray={edge.dashed ? "5 5" : undefined}
          />
        ))}
      </svg>
      {layout.nodes.map((n) => {
        const root = n.kind === "root";
        const title =
          n.kind === "parent"
            ? `${n.label}：${n.name}`
            : `${rootName}的${n.label}：${n.name}`;
        return (
          <div
            key={n.key}
            data-key={n.key}
            data-person={n.id}
            data-kind={n.kind}
            data-parent={n.parent}
            className="mind-node"
            data-tone={n.tone}
            data-dense={
              n.label.length > 3 ||
              n.name.length > 4 ||
              n.label.length + n.name.length > 6
            }
            style={{
              left: n.x - n.width / 2,
              top: n.y - n.height / 2,
              width: n.width,
              height: n.height,
            }}
          >
            <button
              type="button"
              className="mind-name"
              disabled={!n.id}
              title={
                root ? "查看亲属与经文" : title + (n.ref ? ` · ${n.ref}` : "")
              }
              onClick={() => (root ? showDetails() : choose(n.id!))}
            >
              <small>{n.label}</small>
              <strong data-long={n.name.length > 4}>{n.name}</strong>
            </button>
            {n.expanded !== undefined && (
              <button
                className="mind-toggle"
                aria-label={toggleLabel(n)}
                title={toggleLabel(n)}
                aria-expanded={n.expanded}
                onClick={() => toggle(n)}
              >
                {n.expanded ? <Minus /> : <Plus />}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
});

export function MindMap({
  id,
  choose,
  showDetails,
}: {
  id: string;
  choose: (id: string) => void;
  showDetails: () => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const compact = size.width <= 660;
  const [large, setLarge] = useState(false);
  const ancestors = useMemo(() => familyBranches(id, "祖先"), [id]);
  const descendants = useMemo(() => familyBranches(id, "后裔"), [id]);
  const [upChoice, setUp] = useState<number>();
  const up = upChoice ?? (compact && descendants.count ? 1 : 3);
  const [down, setDown] = useState(descendants.defaultDepth);
  const [overrides, setOverrides] = useState(new Map<string, boolean>());
  const layout = useMemo(
    () =>
      mindLayout({
        ancestors: ancestors.root,
        descendants: descendants.root,
        up,
        down,
        compact,
        overrides,
      }),
    [ancestors, descendants, up, down, compact, overrides],
  );
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [frame, setFrame] = useState({
    layout,
    size,
    anchor: null as MindNode | null,
  });
  // A changed diagram and its new camera position should be painted together.
  if (frame.layout !== layout || frame.size !== size) {
    setView(frameLayout(layout.nodes, size, view, frame.anchor));
    setFrame({ layout, size, anchor: null });
  }
  const pointers = useRef(new Map<number, Point>());
  const start = useRef<Point | null>(null);
  const moved = useRef(false);

  useLayoutEffect(() => {
    const el = viewport.current!;
    const observer = new ResizeObserver(() => {
      setSize({ width: el.clientWidth, height: el.clientHeight });
    });
    observer.observe(el);
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      setView((v) =>
        zoom(
          v,
          Math.exp(-Math.max(-150, Math.min(150, e.deltaY)) * 0.002),
          point,
        ),
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  const toggle = useCallback((node: MindNode) => {
    setFrame((previous) => ({ ...previous, anchor: node }));
    setOverrides((old) => {
      const next = new Map(old);
      if (!next.delete(node.key)) next.set(node.key, !node.expanded);
      return next;
    });
  }, []);

  const manual = (upward: boolean) =>
    [...overrides.keys()].some((key) => key.startsWith("ancestor:") === upward);

  function changeDepth(upward: boolean, value: number) {
    if (upward) setUp(value);
    else setDown(value);
    setOverrides(
      (old) =>
        new Map(
          [...old].filter(([key]) => key.startsWith("ancestor:") !== upward),
        ),
    );
  }

  function position(e: ReactPointerEvent) {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }
  function pointerDown(e: ReactPointerEvent) {
    if (e.button !== 0) return;
    const point = position(e);
    if (!pointers.current.size) {
      moved.current = false;
      start.current = point;
    }
    pointers.current.set(e.pointerId, point);
    // Retain a normal click for names and toggles until dragging starts.
    (e.target as Element).setPointerCapture(e.pointerId);
  }
  function pointerMove(e: ReactPointerEvent) {
    const tracked = pointers.current;
    const prev = tracked.get(e.pointerId);
    if (!prev || !start.current) return;
    const next = position(e);
    if (
      !moved.current &&
      tracked.size === 1 &&
      distance(start.current, next) < 5
    )
      return;
    moved.current = true;
    tracked.set(e.pointerId, next);
    const second = [...tracked.values()].find((p) => p !== next);
    const from = second ? midpoint(prev, second) : prev;
    const to = second ? midpoint(next, second) : next;
    const factor = second
      ? distance(next, second) / Math.max(1, distance(prev, second))
      : 1;
    setView((v) => {
      const scaled = zoom(v, factor, from);
      return {
        ...scaled,
        x: scaled.x + to.x - from.x,
        y: scaled.y + to.y - from.y,
      };
    });
  }
  function pointerEnd(e: ReactPointerEvent) {
    pointers.current.delete(e.pointerId);
    if (!pointers.current.size) start.current = null;
  }
  function zoomStep(factor: number) {
    setView((v) => zoom(v, factor, center(size)));
  }
  function fitAll() {
    setView(fit(layout.nodes, size, 0));
  }

  return (
    <div
      className={"mind-map" + (large ? " mind-large" : "")}
      data-compact={compact}
    >
      <div className="mind-toolbar">
        <Depth
          title="祖先"
          family={ancestors}
          value={manual(true) ? undefined : up}
          change={(depth) => changeDepth(true, depth)}
        />
        <Depth
          title="后裔"
          family={descendants}
          value={manual(false) ? undefined : down}
          change={(depth) => changeDepth(false, depth)}
        />
        <span className="mind-tip">
          拖动画布 · 点姓名切换人物 · 点 ⊕ 展开分支
        </span>
        <div className="mind-controls">
          <button
            title="缩小家谱"
            aria-label="缩小家谱"
            onClick={() => zoomStep(0.8)}
          >
            <Minus />
          </button>
          <output>{Math.max(1, Math.round(view.scale * 100))}%</output>
          <button
            title="放大家谱"
            aria-label="放大家谱"
            onClick={() => zoomStep(1.25)}
          >
            <Plus />
          </button>
          <button title="适应画布" aria-label="适应画布" onClick={fitAll}>
            <Focus />
          </button>
          <button
            title="回到本人"
            aria-label="回到本人"
            onClick={() => setView({ ...center(size), scale: 1 })}
          >
            <LocateFixed />
          </button>
          <button
            title={large ? "退出大图" : "大图"}
            aria-label={large ? "退出大图" : "大图"}
            onClick={() => setLarge(!large)}
          >
            {large ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <div
        className="mind-viewport"
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label={`${layout.nodes[0].name}的家谱思维导图`}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerCancel={pointerEnd}
        onLostPointerCapture={pointerEnd}
        onClickCapture={(e) => {
          if (moved.current && e.detail) e.stopPropagation();
        }}
        onFocus={(e) => {
          if (!e.target.matches(":focus-visible")) return;
          const key = e.target.closest<HTMLElement>(".mind-node")?.dataset.key;
          const focused = layout.nodes.find((n) => n.key === key);
          if (focused) setView((v) => reveal(v, focused, size));
        }}
        onKeyDown={(e) => {
          const moves: Record<string, [number, number]> = {
            ArrowLeft: [64, 0],
            ArrowRight: [-64, 0],
            ArrowUp: [0, 64],
            ArrowDown: [0, -64],
          };
          const move = moves[e.key];
          if (move)
            setView((v) => ({ ...v, x: v.x + move[0], y: v.y + move[1] }));
          else if (e.key === "+" || e.key === "=") zoomStep(1.25);
          else if (e.key === "-") zoomStep(0.8);
          else if (e.key === "Home") fitAll();
          else return;
          e.preventDefault();
        }}
      >
        <div
          className="mind-world"
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <Diagram
            layout={layout}
            choose={choose}
            toggle={toggle}
            showDetails={showDetails}
          />
        </div>
        {layout.nodes.length === 1 && (
          <p className="mind-empty">
            暂无直接亲属记录，可在「亲属与经文」中查阅其他资料。
          </p>
        )}
      </div>
    </div>
  );
}
