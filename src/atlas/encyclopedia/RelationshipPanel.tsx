import { useMemo, useRef, useState } from "react";
import {
  ArrowDownUp,
  ChevronDown,
  ChevronRight,
  GitFork,
  Search,
  Waypoints,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { familyMatches, kin, memberById, members } from "../compare";
import { familyBranches } from "../genealogy";
import { Citations, type Reference } from "./Citations";
import { descent, relationshipPath, type Step } from "./relationships";

type PickMember = (id: string) => void;
type Side = "from" | "to";
const labels = { from: "起点", to: "终点" };
const pageSize = 6;

function MemberPicker({
  side,
  choose,
  cancel,
}: {
  side: Side;
  choose: PickMember;
  cancel?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [browse, setBrowse] = useState(false);
  const [page, setPage] = useState(0);
  const first = useRef<HTMLButtonElement>(null);
  const text = query.trim();
  const hits = useMemo(
    () => (text ? familyMatches(text) : browse ? members : []),
    [text, browse],
  );
  const count = Math.ceil(hits.length / pageSize);
  const start = page * pageSize;
  function search(value: string) {
    setPage(0);
    setBrowse(false);
    setQuery(value);
  }
  return (
    <div className="relationship-picker">
      <div className="relationship-field">
        <span>{labels[side]}</span>
        <div className="book-query">
          <Search aria-hidden size={16} />
          <Input
            autoFocus
            type="search"
            aria-label={`查找${labels[side]}人物`}
            placeholder="姓名、别名或身份"
            value={query}
            onChange={(event) => search(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "ArrowDown" && first.current) {
                event.preventDefault();
                first.current.focus();
              }
              if (event.key === "Enter" && hits.length === 1) choose(hits[0].id);
              if (event.key === "Escape" && (query || browse || cancel)) {
                event.stopPropagation();
                if (query || browse) search("");
                else cancel?.();
              }
            }}
          />
        </div>
        {cancel && <button onClick={cancel}>取消</button>}
      </div>
      {!text && !browse ? (
        <button className="relationship-browse" onClick={() => setBrowse(true)}>
          浏览全部 {members.length} 人
          <ChevronRight aria-hidden />
        </button>
      ) : (
        <>
          <div className="relationship-count">
            <span role="status">
              {hits.length ? `${hits.length} 人 · 请核对身份` : "未找到人物，请尝试其他姓名或别名。"}
            </span>
            {count > 1 && (
              <>
                <button disabled={page === 0} onClick={() => setPage(page - 1)}>上一页</button>
                <span>{page + 1} / {count}</span>
                <button disabled={page + 1 === count} onClick={() => setPage(page + 1)}>下一页</button>
              </>
            )}
          </div>
          <div className="relationship-candidates">
            {hits.slice(start, start + pageSize).map((p, i) => (
              <button
                key={p.id}
                data-member={p.id}
                ref={i === 0 ? first : undefined}
                onClick={() => choose(p.id)}
              >
                <span>
                  {p.name}
                  {!!p.aliases?.length && <span>又名 {p.aliases.join("、")}</span>}
                  <small>{p.identity}</small>
                </span>
                <ChevronRight aria-hidden />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const kinds: Record<string, string> = {
  parent: "亲子",
  sibling: "手足",
  spouse: "配偶",
  guardian: "监护",
  lineage: "世系／支派",
};

function Evidence({ step, reference }: { step: Step; reference?: Reference }) {
  const { link, fromRole, toRole } = step;
  return (
    <div className="relationship-edge" data-kind={link.kind} data-basis={link.basis}>
      <div>
        <strong>{kinds[link.kind]}</strong>
        {fromRole} → {toRole}
        {link.basis === "inferred" && <b>推定</b>}
      </div>
      <p>{link.note}</p>
      <Citations text={link.ref} reference={reference} />
    </div>
  );
}

function MemberNode({ id, family }: { id: string; family: PickMember }) {
  const p = memberById[id];
  return (
    <button
      className="relationship-node"
      data-member={id}
      aria-label={`家谱 · ${p.name} · ${p.identity}`}
      onClick={() => family(id)}
    >
      <span>{p.name}<small>{p.identity}</small></span>
      <GitFork aria-hidden />
      家谱
    </button>
  );
}

// Follow this exact branch to reuse the family tree's maternal/paternal
// terminology. Do not borrow a title from a different path to the same person.
function ancestorTitle(path: Step[]) {
  const line = descent(path);
  if (!line) return;
  const child = line.at(-1)!.to;
  let branch = familyBranches(child, "祖先").root;
  for (const link of line.reverse()) {
    const next = branch.children.find((node) => node.id === link.from);
    if (!next) return;
    branch = next;
  }
  return `${memberById[branch.id].name}是${memberById[child].name}的${branch.label}`;
}

function RelationshipPath({
  from,
  to,
  family,
  reference,
}: {
  from: string;
  to: string;
  family: PickMember;
  reference?: Reference;
}) {
  const path = useMemo(() => relationshipPath(kin, from, to), [from, to]);
  if (!path) {
    return (
      <p className="empty" role="status">
        暂未找到已收录的关系路径。现有家谱资料不完整，不能据此断定两人没有关系。
      </p>
    );
  }
  if (!path.length) {
    return <p className="empty" role="status">起点和终点是同一人，请另选一位。</p>;
  }
  const title = ancestorTitle(path);
  const alternate = path.length > 1 && kin.get(from)?.find(
    (link) => link.kind === "lineage" && (link.from === to || link.to === to),
  );
  return (
    <div className="relationship-path">
      <h4 role="status">
        {title ?? "已收录关系路径"} · {path.length} 段
        {!title && path.some(({ link }) => link.basis === "inferred") && " · 含推定"}
      </h4>
      <p>
        {title
          ? "按家谱的亲子记录逐代列出。"
          : "段数不是代数。监护、世系不作直接亲子关系，也不从配偶推定父母。"}
      </p>
      {alternate && (
        <details className="event-parallel">
          <summary>另见世系记载{alternate.basis === "inferred" && "（推定）"}</summary>
          <p>{alternate.note}</p>
          <Citations text={alternate.ref} reference={reference} />
        </details>
      )}
      <ol aria-label="已收录关系路径">
        <li><MemberNode id={from} family={family} /></li>
        {path.map((step) => (
          <li key={step.to}>
            <Evidence step={step} reference={reference} />
            <MemberNode id={step.to} family={family} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export type Pair = { from: string; to: string; open: boolean };

export function RelationshipPanel({
  id,
  pair,
  change,
  family,
  reference,
}: {
  id: string;
  pair: Pair;
  change: (next: Pair) => void;
  family: PickMember;
  reference?: Reference;
}) {
  const [editing, setEditing] = useState<Side | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { from, to, open } = pair;
  const side = editing ?? (to ? null : "to");
  function select(next: Pair) {
    setEditing(null);
    change(next);
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  }
  return (
    <>
      <div className="profile-actions">
        {kin.has(id) && (
          <button className="jump-book profile-family" onClick={() => family(id)}>
            <GitFork aria-hidden />
            查看{memberById[id].name}的家谱
            <ChevronRight aria-hidden />
          </button>
        )}
        <button
          className="jump-book relationship-toggle"
          aria-expanded={open}
          onClick={() => {
            setEditing(null);
            change({ ...pair, open: !open });
          }}
        >
          <Waypoints aria-hidden />
          查两人关系
          <ChevronDown aria-hidden />
        </button>
      </div>
      {open && (
        <div
          className="relationship-panel"
          role="region"
          aria-label="两人关系查询"
          tabIndex={-1}
          ref={panel}
        >
          <div className="relationship-pair">
            {(["from", "to"] as const).map((key) => {
              const p = memberById[pair[key]];
              return p && (
                <button
                  key={key}
                  className="relationship-endpoint"
                  aria-label={`更换${labels[key]}：${p.name} · ${p.identity}`}
                  onClick={() => setEditing(key)}
                >
                  {labels[key]}
                  <span>{p.name}<small>{p.identity}</small></span>
                  更换
                </button>
              );
            })}
            {to && !editing && (
              <button
                className="relationship-swap"
                aria-label="交换起点和终点"
                onClick={() => select({ from: to, to: from, open })}
              >
                <ArrowDownUp aria-hidden />
              </button>
            )}
          </div>
          {side ? (
            <MemberPicker
              key={side}
              side={side}
              choose={(value) => select({ ...pair, [side]: value })}
              cancel={pair[side] ? () => setEditing(null) : undefined}
            />
          ) : (
            <RelationshipPath from={from} to={to} family={family} reference={reference} />
          )}
        </div>
      )}
    </>
  );
}
