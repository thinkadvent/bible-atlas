import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Landmark,
  MapPinned,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { periods, periodById, personById, storyById, type Story } from "./data";
import {
  familyMatches,
  kin,
  memberById,
  members,
  relatives,
  world,
} from "./compare";
import "./compare.css";
import { MindMap } from "./MindMap";

type Pick = (id: string) => void;
const highlights = [
  "adam",
  "noah",
  "abraham",
  "jacob",
  "ruth",
  "david",
  "jesus",
];

// An editorial selection, not a shortest path through extended family members.
const line = [
  [
    "亚当到先祖",
    [
      "adam",
      "seth",
      "bd-enosh_1",
      "bd-kenan_1",
      "bd-mahalalel_1",
      "bd-jared_1",
      "enoch-seth",
      "methuselah",
      "lamech-noah",
      "noah",
      "shem",
      "bd-arpachshad_1",
      "bd-shelah_1",
      "eber",
      "bd-peleg_1",
      "bd-reu_1",
      "bd-serug_1",
      "bd-nahor_1",
      "terah",
      "abraham",
    ],
  ],
  [
    "先祖到大卫",
    [
      "isaac",
      "jacob",
      "judah",
      "perez",
      "bd-hezron_2",
      "bd-ram_1",
      "amminadab",
      "nahshon",
      "salmon",
      "boaz",
      "obed",
      "jesse",
      "david",
    ],
  ],
  [
    "犹大王室",
    [
      "solomon",
      "rehoboam",
      "bd-abijam_1",
      "bd-asa_1",
      "bd-jehoshaphat_3",
      "jehoram-judah",
      "uzziah",
      "bd-jotham_2",
      "ahaz",
      "hezekiah",
      "manasseh-king",
      "amon-king",
      "josiah",
      "jeconiah",
    ],
  ],
  [
    "被掳以后",
    [
      "shealtiel",
      "zerubbabel",
      "bd-abihud_2",
      "bd-eliakim_4",
      "bd-azor_1",
      "bd-zadok_7",
      "bd-achim_1",
      "bd-eliud_1",
      "bd-eleazar_9",
      "bd-matthan_1",
      "jacob-matthew",
      "joseph-nazareth",
      "jesus",
    ],
  ],
] as const;

function Lineage({ id, choose }: { id: string; choose: Pick }) {
  return (
    <details className="lineage" name="family-panel">
      <summary>
        <span>从亚当到耶稣 · </span>家谱主线 <ChevronDown size={14} />
      </summary>
      <div className="family-panel">
        <h3>从亚当到耶稣</h3>
        <p>
          选读《创世记》5、11 章及《马太福音》1
          章。按记载次序排列，省略部分世代，不与《路加福音》3
          章的名单合并。约瑟是耶稣的监护人，不标为生父。
        </p>
        {line.map(([title, ids]) => (
          <section key={title}>
            <h4>{title}</h4>
            <div>
              {ids.map((key) => (
                <button
                  key={key}
                  data-member={key}
                  title={memberById[key].identity}
                  aria-pressed={id === key}
                  onClick={(e) => {
                    e.currentTarget.closest("details")!.open = false;
                    choose(key);
                  }}
                >
                  {memberById[key].name}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </details>
  );
}

const pageSize = 40;
// Each relationship is indexed at both ends, including non-parent links.
const linkCount =
  [...kin.values()].reduce((n, links) => n + links.length, 0) / 2;
function kinLabel(link: ReturnType<typeof relatives>[number]) {
  return link.label + (link.basis === "inferred" ? "（推定）" : "");
}

function ExtendedFamily({
  links,
  choose,
  reference,
}: {
  links: ReturnType<typeof relatives>;
  choose: Pick;
  reference: Pick;
}) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  if (!links.length) return null;
  return (
    <details
      className="extended-family"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>跨代世系与支派 · {links.length} 条</summary>
      {open && (
        <>
          <p className="tree-note">
            这些记载可能省略世代，不作为直接亲子关系连线。
          </p>
          {links.slice(0, limit).map((link) => (
            <div className="kin-source" key={`${link.member.id}:${link.ref}`}>
              <button
                title={link.member.identity}
                onClick={() => choose(link.member.id)}
              >
                {kinLabel(link)} · {link.member.name}
              </button>
              <span>{link.note}</span>
              <button onClick={() => reference(link.ref)}>
                <BookOpen />
                {link.ref}
              </button>
            </div>
          ))}
          {links.length > limit && (
            <button
              className="family-more"
              onClick={() => setLimit(limit + pageSize)}
            >
              查看更多（已显示 {limit} / {links.length} 条）
            </button>
          )}
        </>
      )}
    </details>
  );
}

export function FamilyTree({
  id,
  select,
  profile,
  reference,
  note,
}: {
  id: string;
  note: ReactNode;
  select: Pick;
  profile: Pick;
  reference: (ref: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const member = memberById[id];
  const details = useRef<HTMLDetailsElement>(null);
  const records = relatives(id);
  const links = records.filter((link) => link.kind !== "lineage");
  const extended = records.filter((link) => link.kind === "lineage");
  const hits = query.trim() ? familyMatches(query) : [];
  function choose(next: string) {
    setQuery("");
    if (next !== id) select(next);
  }
  return (
    <>
      <div className="book-query family-search">
        <Search size={16} />
        <Input
          value={query}
          aria-label="查找家谱人物"
          placeholder="姓名、别名或身份"
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(pageSize);
          }}
        />
        {query && (
          <button aria-label="清空家谱搜索" onClick={() => setQuery("")}>
            <X />
          </button>
        )}
      </div>
      {query.trim() ? (
        <div className="results">
          {hits.slice(0, limit).map((p) => (
            <button key={p.id} className="result" onClick={() => choose(p.id)}>
              <UserRound />
              <span>
                {p.name}
                <small>{p.identity}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
          {hits.length > limit && (
            <button
              className="family-more"
              onClick={() => setLimit(limit + pageSize)}
            >
              查看更多（已显示 {limit} / {hits.length} 人）
            </button>
          )}
          {!hits.length && (
            <p className="empty">
              家谱尚未收录这个名字，可在「搜索」中选「人物」查找其他人物。
            </p>
          )}
        </div>
      ) : (
        <div className="family-scroll" key={id}>
          <div className="family-nav">
            <div className="family-shortcuts">
              <span>快速定位</span>
              {highlights.map((key) => (
                <button
                  key={key}
                  aria-pressed={key === id}
                  onClick={() => choose(key)}
                >
                  {memberById[key].name}
                </button>
              ))}
            </div>
            <Lineage id={id} choose={choose} />
          </div>
          <MindMap
            id={id}
            choose={choose}
            showDetails={() => {
              if (details.current) details.current.open = !details.current.open;
            }}
          />
          <div className="family-caption">
            <div className="kin-self">
              <h3>{member.name}</h3>
              <span>{member.identity}</span>
            </div>
            {personById[id] && (
              <button className="mind-story" onClick={() => profile(id)}>
                <UserRound size={16} /> 人物与故事
              </button>
            )}
            <details
              ref={details}
              className="family-evidence"
              name="family-panel"
            >
              <summary>
                <BookOpen size={16} /> 亲属与经文 <ChevronDown size={14} />
              </summary>
              <div className="family-panel">
                <h3>{member.name}的亲属与经文</h3>
                {note}
                <p className="tree-note">
                  {member.identity} · 全谱 {members.length} 人，{linkCount}{" "}
                  组关系
                </p>
                {!records.length && (
                  <p className="empty">已收录此人，暂无可查的亲属关系。</p>
                )}
                <ExtendedFamily
                  links={extended}
                  choose={choose}
                  reference={reference}
                />
                {!!links.length && <h4 className="evidence-title">经文依据</h4>}
                {links.map((link) => (
                  <div className="kin-source" key={link.member.id}>
                    <button
                      title={link.member.identity}
                      onClick={() => choose(link.member.id)}
                    >
                      {kinLabel(link)} · {link.member.name}
                    </button>
                    <span>{link.note}</span>
                    <button onClick={() => reference(link.ref)}>
                      <BookOpen />
                      {link.ref}
                    </button>
                  </div>
                ))}
              </div>
            </details>
          </div>
        </div>
      )}
    </>
  );
}

export function WorldHistory({
  id,
  select,
  viewMap,
  story,
}: {
  id: string;
  select: Pick;
  viewMap: Pick;
  story: (s: Story) => void;
}) {
  const active = useRef<HTMLButtonElement>(null);
  const era = periodById[id];
  const { note, events } = world[id];
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [id]);
  return (
    <div className="world-history">
      <div className="world-periods" aria-label="选择历史时期">
        {periods.map((p, i) => (
          <button
            key={p.id}
            ref={p.id === id ? active : null}
            aria-pressed={p.id === id}
            onClick={() => select(p.id)}
          >
            <span>{String(i + 1).padStart(2, "0")}</span>
            {p.name}
          </button>
        ))}
      </div>
      <div className="world-events results" key={id}>
        <div className="world-heading">
          <div>
            <h3>{era.name}</h3>
            <small>{era.date}</small>
          </div>
          <Button className="catalog-map" onClick={() => viewMap(id)}>
            <MapPinned />
            查看时期地图
          </Button>
        </div>
        <p>{era.summary}</p>
        <div className="world-note">
          <Landmark />
          {note}
        </div>
        {events.map((event) => {
          const s = storyById[event.story];
          return (
            <article key={event.title}>
              <time>{event.date}</time>
              <h4>{event.title}</h4>
              <p>{event.summary}</p>
              <details className="source">
                <summary>史料与出处</summary>
                {event.source}
              </details>
              <button className="parallel-story" onClick={() => story(s)}>
                <BookOpen />
                <span>
                  对读 · {s.title}
                  <small>{s.ref}</small>
                </span>
                <ArrowRight />
              </button>
            </article>
          );
        })}
        {!events.length && (
          <button className="jump-book" onClick={() => select(periods[1].id)}>
            从先祖时期开始对照 <ChevronRight />
          </button>
        )}
      </div>
    </div>
  );
}
