import { memo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, Link2, MapPin, Plus, Route, Trash2, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { byId, describe, kinds, matches, original, rowAt, title, type Atlas, type Issue, type Row, type Sheet } from "./model";
import { CoordinatePicker } from "./Preview";

type SelectProps = {
  field: string; label: string; value: string; choices: Row[]; set: (id: string) => void;
};

const Options = memo(function Options({ choices }: { choices: Row[] }) {
  return choices.map((choice) => <option value={choice.id} key={choice.id}>
      {title(choice)} · {choice.id}
    </option>);
});

function Select({ field, label, value, choices, set }: SelectProps) {
  return <select id={field} aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
    {!byId(choices, value) && <option value={value}>{value ? `未知：${value}` : "请选择"}</option>}
    <Options choices={choices} />
  </select>;
}

function Relations({ kind, atlas, ids, update }: {
  kind: "places" | "people"; atlas: Atlas; ids: string[]; update: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const label = kinds[kind];
  const Icon = kind === "places" ? MapPin : UserRound;
  const list: Row[] = atlas[kind];
  const options = list.filter((row) => matches(row, query, atlas));
  const remove = (index: number) => update(ids.filter((_, i) => i !== index));
  return <div className="relation-set">
    {ids.map((id, index) => {
      const row = byId(list, id);
      const name = row ? title(row) : id || "未知";
      return <Button key={index} className="chip" variant="secondary" title={`${name} · ${id}`}
        aria-label={`移除${label} ${name} · ${id}`} onClick={() => remove(index)}>
        <Icon />{name}<X />
      </Button>;
    })}
    <Dialog onOpenChange={() => setQuery("")}>
      <DialogTrigger render={<Button variant="outline" id={kind} className="add-link" />}>
        <Plus />添加{label}
      </DialogTrigger>
      <DialogContent className="editor-dialog">
        <DialogTitle>关联{label}</DialogTitle>
        <DialogDescription>按 ID 区分同名{label}，点击即可添加或移除。</DialogDescription>
        <Input aria-label={`搜索${label}`} value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={`搜索${label}、ID`} />
        <div className="choice-list">
          {options.map((option) => {
            const index = ids.indexOf(option.id);
            return <button key={option.id} type="button" aria-pressed={index !== -1}
              onClick={() => index !== -1 ? remove(index) : update([...ids, option.id])}>
              <span>{title(option)} · {option.id}<small>{describe(option)}</small></span>
              {index !== -1 && <Check />}
            </button>;
          })}
          {!options.length && <p className="empty">未找到匹配的{label}</p>}
        </div>
        <DialogClose render={<Button />}>完成</DialogClose>
      </DialogContent>
    </Dialog>
  </div>;
}

type Stations = Atlas["journeys"][number]["stops"];
function Stops({ atlas, stops, set, issues }: {
  atlas: Atlas; stops: Stations; set: (stops: Stations) => void; issues: Issue[];
}) {
  function move(index: number, delta: number) {
    const next = stops.slice();
    const [stop] = next.splice(index, 1);
    next.splice(index + delta, 0, stop);
    set(next);
  }
  return <div className="stops">
    <h3><Route />旅程站次 <small>{stops.length}</small></h3>
    <p className="hint">可重复经过同一地点。每站选一则对应的故事，连线仅表示站次顺序。</p>
    {stops.map((stop, i) => {
      const name = `第 ${i + 1} 站`;
      return <div className="stop" key={i}>
        <div className="stop-head">{name}
          <Button variant="ghost" size="icon" disabled={!i} aria-label={`上移${name}`}
            onClick={() => move(i, -1)}><ArrowUp /></Button>
          <Button variant="ghost" size="icon" disabled={i === stops.length - 1} aria-label={`下移${name}`}
            onClick={() => move(i, 1)}><ArrowDown /></Button>
          <Button variant="ghost" size="icon" aria-label={`移除${name}`}
            onClick={() => set(stops.filter((_, n) => i !== n))}><Trash2 /></Button>
        </div>
        {(["place", "story"] as const).map((field) => {
          const label = field === "place" ? "地点" : "故事";
          return <label key={field}>{label}
            <Select field={`stops[${i}].${field}`} label={name + label} value={stop[field]}
              choices={field === "place" ? atlas.places : atlas.stories}
              set={(id) => set(stops.map((s, n) => n === i ? { ...s, [field]: id } : s))} />
          </label>;
        })}
        {issues.filter((issue) => issue.path.includes(`.stops[${i}]`)).map((issue, n) =>
          <p className={issue.severity} key={n}>{issue.message}</p>)}
      </div>;
    })}
    <Button variant="outline" id="stops" onClick={() => set([...stops, { place: "", story: "" }])}>
      <Plus />添加站次
    </Button>
  </div>;
}

const certaintyLevels = [...new Set(original.atlas.places.map((place) => place.certainty))];
export function Fields({ sheet, change, issues }: {
  sheet: Sheet; change: (row: Row) => void; issues: Issue[];
}) {
  const { atlas } = sheet;
  const row = rowAt(sheet);
  function field(key: string, label: string, control: ReactNode, hint?: string) {
    const errors = issues.filter((issue) =>
      issue.path.split(".")[1]?.split("[")[0] === key && !issue.path.includes(".stops["));
    const group = ["aliases", "people", "places"].includes(key);
    return <div className="field" key={key} data-error={errors.some((issue) => issue.severity === "error")}>
      {label && <div className="field-name">
        {group ? <span>{label}</span> : <label htmlFor={key}>{label}</label>}
        {hint && <small>{hint}</small>}
      </div>}
      {control}
      {errors.map((issue, i) => <div key={i} className={issue.severity}>
        {key === "stops" && <code>{issue.path.slice(issue.path.indexOf(".") + 1)} · </code>}{issue.message}
      </div>)}
    </div>;
  }
  function text(key: string, label: string, value: string, lines?: number, placeholder?: string) {
    const props = { id: key, value, placeholder, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      change({ ...row, [key]: e.target.value }) };
    return field(key, label, lines ? <textarea {...props} rows={lines} /> : <Input {...props} />,
      lines ? `${Array.from(value).length} 字` : undefined);
  }
  return <div className="form-fields">
    {"title" in row ? text("title", "标题", row.title, undefined, "输入标题") : text("name", "名称", row.name)}
    {"period" in row && <div className="field-pair">
      {field("period", "时期", <Select field="period" label="时期" value={row.period}
        choices={atlas.periods} set={(period) => change({ ...row, period })} />)}
      {"ref" in row ? text("ref", "出处", row.ref, undefined, "书卷 章:节，多段用分号分隔") :
        field("person", "主角", <Select field="person" label="主角" value={row.person}
          choices={atlas.people} set={(person) => change({ ...row, person })} />)}
    </div>}
    {"date" in row && text("date", "年代", row.date)}
    {"identity" in row && text("identity", "身份", row.identity)}
    {"summary" in row && text("summary", "摘要", row.summary, 5, "自行撰写简述，不粘贴经文原文")}
    {"people" in row && <section>
      <h3><Link2 />关联资料</h3>
      {(["people", "places"] as const).map((key) => field(key, kinds[key],
        <Relations kind={key} atlas={atlas} ids={row[key]} update={(ids) => change({ ...row, [key]: ids })} />))}
      <p className="hint">关联地点仅表示故事提及，不等同于人物到访。</p>
    </section>}
    {"aliases" in row && <>
      {field("aliases", "别名", <div className="aliases">
        {row.aliases.map((alias, i) => <div key={i}>
          <Input aria-label={`别名 ${i + 1}`} value={alias} id={`aliases[${i}]`}
            onChange={(e) => change({ ...row, aliases: row.aliases.map((a, n) => n === i ? e.target.value : a) })} />
          <Button variant="ghost" size="icon" aria-label={`移除别名 ${i + 1}`}
            onClick={() => change({ ...row, aliases: row.aliases.filter((_, n) => i !== n) })}><X /></Button>
        </div>)}
        <Button id="aliases" variant="outline" onClick={() => change({ ...row, aliases: [...row.aliases, ""] })}>
          <Plus />添加别名
        </Button>
      </div>)}
      {text("aliasRef", "别名出处", row.aliasRef)}
    </>}
    {"lon" in row && <>
      <div className="field-pair">
        {(["lon", "lat"] as const).map((key) => field(key, key === "lon" ? "经度" : "纬度",
          <Input id={key} type="number" step="any" value={Number.isFinite(row[key]) ? row[key] : ""}
            onChange={(e) => change({ ...row, [key]: e.target.valueAsNumber })} />))}
      </div>
      <CoordinatePicker place={row} pick={(point) => change({ ...row, ...point })} />
      {field("certainty", "确定程度", <select id="certainty" value={row.certainty}
        onChange={(e) => change({ ...row, certainty: e.target.value })}>
        {!certaintyLevels.includes(row.certainty) && <option>{row.certainty}</option>}
        {certaintyLevels.map((level) => <option key={level}>{level}</option>)}
      </select>)}
      {text("source", "来源链接", row.source)}
    </>}
    {"stops" in row && <>
      {text("note", "旅程说明", row.note, 3)}
      {field("stops", "", <Stops atlas={atlas} stops={row.stops} issues={issues} set={(stops) => change({ ...row, stops })} />)}
    </>}
  </div>;
}
