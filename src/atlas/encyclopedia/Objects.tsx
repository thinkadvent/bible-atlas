import { useEffect, useRef } from "react";
import { ChevronRight, Landmark } from "lucide-react";
import {
  periodById,
  periods,
  personById,
  placeById,
  sameNames,
} from "../data";
import {
  buildings,
  objectNames,
  otherAccounts,
  structure,
  type ObjectRecord,
} from "../objects";
import { Citations, type Reference } from "./Citations";
import { Tabernacle } from "./Tabernacle";
import "./objects.css";

function personLabel(id: string) {
  if (id === "joshua") return "约书亚 · 嫩之子";
  if (id === "joshua-priest") return "约书亚（耶书亚） · 归回大祭司";
  if (id === "zechariah-prophet") return "撒迦利亚 · 归回先知";
  const { name, identity } = personById[id];
  return sameNames(id).length ? `${name} · ${identity.split(" · ")[0]}` : name;
}

export function sceneName(record: ObjectRecord) {
  return record.place ? placeById[record.place].name : "会幕结构";
}

type Links = {
  reference?: Reference;
  person: (id: string) => void;
  openRecord: (record: ObjectRecord) => void;
  openStructure: (id: string) => void;
  locate?: (id: string, record: ObjectRecord) => void;
};

function RecordDetail({
  record,
  reference,
  person,
  openRecord,
  openStructure,
  locate,
}: Links & { record: ObjectRecord }) {
  const place = record.place ? placeById[record.place] : undefined;
  const others = otherAccounts(record);
  const shilohTent = buildings.get("shiloh")?.find((row) => row.id === "tabernacle-at-shiloh");
  return (
    <article className="object-detail">
      <p className="object-kicker">
        {periodById[record.period].name} · {record.item.kind}
      </p>
      <h4>{record.item.name}</h4>
      <p>{record.summary}</p>
      <Citations text={record.ref} reference={reference} />
      {record.note && <p className="object-note">{record.note}</p>}
      {record.people.length > 0 && (
        <div className="catalog-tags">
          {record.people.map((id) => (
            <button key={id} onClick={() => person(id)}>
              {personLabel(id)}
            </button>
          ))}
        </div>
      )}
      <div className="object-actions">
        {place && locate && (
          <button type="button" onClick={() => locate(place.id, record)}>
            定位{place.name}
            <ChevronRight aria-hidden />
          </button>
        )}
        {record.id === "tabernacle-at-shiloh" && (
          <button type="button" onClick={() => openStructure("ark")}>
            查看会幕结构示意
            <ChevronRight aria-hidden />
          </button>
        )}
        {record.place === null && shilohTent && (
          <button type="button" onClick={() => openRecord(shilohTent)}>
            对照示罗支搭会幕的记载
            <ChevronRight aria-hidden />
          </button>
        )}
      </div>
      {others.length > 0 && (
        <div className="object-others">
          <p>其他记载分开列出，不表示行程。</p>
          {others.map((row) => (
            <button key={row.id} type="button" onClick={() => openRecord(row)}>
              <span>
                {row.item.name} · {sceneName(row)}
                <small>
                  {row.action} · {row.ref}
                </small>
              </span>
              <ChevronRight aria-hidden />
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

export function PlaceObjects({
  place,
  open,
  era,
  objectId,
  change,
  ...links
}: Links & {
  place: string;
  open: boolean;
  era: string;
  objectId: string;
  change: (filters: { objectsOpen?: boolean; objectEra?: string; objectId?: string }) => void;
}) {
  const rows = buildings.get(place) ?? [];
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open && objectId) panel.current?.scrollIntoView({ block: "nearest" });
  }, [open, objectId]);
  if (!rows.length) return null;
  const eras = periods.filter((period) => rows.some((row) => row.period === period.id));
  const selectedEra = eras.some((period) => period.id === era) ? era : eras[0].id;
  const visible = rows.filter((row) => row.period === selectedEra);
  const selected = visible.find((row) => row.id === objectId) ?? visible[0];
  return (
    <section className="place-objects">
      <button
        type="button"
        className="object-toggle"
        aria-label="建筑与器物"
        aria-expanded={open}
        onClick={() =>
          change({
            objectsOpen: !open,
            objectEra: selectedEra,
            objectId: selected.id,
          })
        }
      >
        <Landmark aria-hidden />
        建筑与器物
        <small>{rows.length}</small>
      </button>
      {open && selected && (
        <section ref={panel} className="object-panel" aria-label="建筑与器物">
          <p>各条记载分开保存。地图只标所属城镇，不标建筑或器物的具体位置。</p>
          {eras.length > 1 && (
            <div className="catalog-tags">
              {eras.map((period) => (
                <button
                  key={period.id}
                  type="button"
                  aria-pressed={selectedEra === period.id}
                  onClick={() => {
                    const first = rows.find((row) => row.period === period.id)!;
                    change({ objectsOpen: true, objectEra: period.id, objectId: first.id });
                  }}
                >
                  {period.name}
                </button>
              ))}
            </div>
          )}
          <div className="catalog-tags object-picks">
            {visible.map((row) => (
              <button
                key={row.id}
                type="button"
                aria-pressed={selected.id === row.id}
                onClick={() =>
                  change({ objectsOpen: true, objectEra: selectedEra, objectId: row.id })
                }
              >
                {row.item.name}
              </button>
            ))}
          </div>
          <RecordDetail record={selected} {...links} />
        </section>
      )}
    </section>
  );
}

export function StructurePage({
  id,
  select,
  ...links
}: Links & { id: string; select: (id: string) => void }) {
  const record = structure.get(id) ?? structure.get("ark")!;
  return (
    <div className="structure-page">
      <p className="object-note">相对位置示意，非实测，也不是示罗会幕的复原图。这里没有城镇定位。</p>
      <Tabernacle selected={record.item.id} select={select} names={objectNames} />
      <div className="catalog-tags object-picks">
        {[...structure.values()].map((row) => (
          <button
            key={row.id}
            type="button"
            aria-pressed={row.item.id === record.item.id}
            onClick={() => select(row.item.id)}
          >
            {row.item.name}
          </button>
        ))}
      </div>
      <RecordDetail record={record} {...links} />
    </div>
  );
}
