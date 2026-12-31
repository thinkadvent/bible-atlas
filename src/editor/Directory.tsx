import { useEffect, useRef } from "react";
import { BookOpen, CalendarRange, CircleAlert, MapPin, Plus, Route, Search, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { describe, kinds, matches, pathOf, title, type Issue, type Kind, type Selection, type Sheet } from "./model";

const icons = { stories: BookOpen, people: UserRound, places: MapPin, journeys: Route, periods: CalendarRange };
type Props = {
  sheet: Sheet; issues: Issue[]; query: string; search: (query: string) => void;
  select: (at: Selection) => void; browse: (kind: Kind) => void; create: () => void;
};

export function Directory({ sheet, issues, query, search, select, browse, create }: Props) {
  const { atlas, at } = sheet;
  const rows = atlas[at.kind];
  const list = useRef<HTMLDivElement>(null);
  const results = rows.map((row, index) => ({ row, index })).filter(({ row }) => matches(row, query, atlas));
  useEffect(() => {
    list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [at.index, at.kind]);
  return <aside className="directory" aria-label="资料目录">
    <div className="directory-head">
      <h2>资料目录</h2>
      <Button variant="outline" size="sm" onClick={create}><Plus />新增故事</Button>
    </div>
    <nav aria-label="资料类型">
      {(Object.keys(kinds) as Kind[]).map((kind) => {
        const Icon = icons[kind];
        return <button key={kind} type="button" aria-pressed={kind === at.kind}
          onClick={() => browse(kind)}><Icon />{kinds[kind]}</button>;
      })}
    </nav>
    <div className="search">
      <Search />
      <Input id="search" aria-label="搜索资料" placeholder="名称、ID 或出处" value={query}
        onChange={(event) => search(event.target.value)} onKeyDown={(e) => {
          if (e.key === "Escape") search("");
          if (e.key === "Enter" && !e.nativeEvent.isComposing && results.length)
            select({ kind: at.kind, index: results[0].index });
        }} />
      {query ? <Button size="icon-sm" variant="ghost" aria-label="清空搜索" onClick={() => search("")}><X /></Button>
        : <kbd>/</kbd>}
    </div>
    <p className="result-count" aria-live="polite">{kinds[at.kind]} · {query && `${results.length} / `}{rows.length} 条</p>
    <div ref={list} className="entries">
      {results.map(({ row, index }) => {
        const atRow = { kind: at.kind, index };
        const errors = issues.some((issue) => issue.severity === "error" && issue.path.startsWith(pathOf(atRow)));
        return <button key={row.id} type="button" aria-current={index === at.index || undefined}
          onClick={() => select(atRow)} title={`${title(row)} · ${row.id}`}>
          <span className="entry-number">{String(index + 1).padStart(2, "0")}</span>
          <span className="entry-copy"><strong>{title(row)}</strong><small>{describe(row) || row.id}</small></span>
          {errors && <CircleAlert className="error" aria-label="有错误" />}
        </button>;
      })}
      {!results.length && <div className="empty">此分类下没有匹配的资料
        <Button variant="link" onClick={() => search("")}>清空搜索</Button>
      </div>}
    </div>
  </aside>;
}
