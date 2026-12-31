import { useState, type ReactNode } from "react";
import {
  ChevronRight,
  Crosshair,
  Globe2,
  MapPin,
  Route,
  Users,
} from "lucide-react";
import { modern } from "./compare";
import { Button } from "@/components/ui/button";
import relief from "/data/maps/relief.webp";
import { Chronicle } from "./encyclopedia/Chronicle";
import { Citations, type Reference } from "./encyclopedia/Citations";
import { PlaceObjects } from "./encyclopedia/Objects";
import type { ObjectRecord } from "./objects";
import { RelationshipPanel, type Pair } from "./encyclopedia/RelationshipPanel";
import "./encyclopedia/encyclopedia.css";
import {
  related,
  journeysForPlace,
  journeysForPerson,
  placeById,
  personById,
  periodById,
  places,
  placeNotes,
  storiesForPerson,
  sameNames,
  unique,
  type Place,
  type Story,
  type Journey,
} from "./data";

interface Links {
  inspect: (id: string) => void;
  person: (id: string) => void;
  storyItem: (s: Story) => ReactNode;
  journeyItem: (j: Journey) => ReactNode;
  reference?: Reference;
  note?: ReactNode;
}
function nearby(p: Place) {
  const radians = Math.PI / 180;
  return places
    .filter((q) => p !== q)
    .map((q) => {
      const a =
        Math.sin(((p.lat - q.lat) * radians) / 2) ** 2 +
        Math.cos(p.lat * radians) *
          Math.cos(q.lat * radians) *
          Math.sin(((p.lon - q.lon) * radians) / 2) ** 2;
      return { place: q, km: Math.round(12742 * Math.asin(Math.sqrt(a))) };
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, 5);
}

export function PersonLink({
  id,
  onClick,
}: {
  id: string;
  onClick: Links["person"];
}) {
  const p = personById[id];
  return (
    <button className="result" onClick={() => onClick(id)}>
      <Users />
      <span>
        {p.name}
        {p.aliases.length > 0 && <em>又名 {p.aliases.join("、")}</em>}
        <small>{p.identity}</small>
      </span>
      <ChevronRight />
    </button>
  );
}

// Keep selections only for the lifetime of this library history entry. Opening
// another profile (even the same person) starts a fresh lookup.
type ProfileState = { pair: Pair; era: string };
const selections = new WeakMap<object, ProfileState>();

export function PersonProfile({
  id,
  entry,
  family,
  person,
  inspect,
  storyItem,
  journeyItem,
  reference,
  note,
}: Links & { id: string; entry?: object; family: (id: string) => void }) {
  const p = personById[id],
    events = storiesForPerson(id),
    trips = journeysForPerson(id);
  const sites = unique(events.flatMap((s) => s.places));
  const others = sameNames(id);
  const [state, setState] = useState<ProfileState>(
    () => (entry && selections.get(entry)) ?? {
      pair: { from: id, to: "", open: false },
      era: "",
    },
  );
  function update(change: Partial<ProfileState>) {
    const next = { ...state, ...change };
    if (entry) selections.set(entry, next);
    setState(next);
  }
  return (
    <div className="profile">
      <div className="identity">{p.identity}</div>
      {p.aliases.length > 0 && (
        <p className="aliases">
          又名：{p.aliases.join("、")}
          <small><Citations text={p.aliasRef} reference={reference} /></small>
        </p>
      )}
      <p className="profile-blurb">{p.summary}</p>
      {note}
      <RelationshipPanel
        id={id}
        pair={state.pair}
        change={(pair) => update({ pair })}
        family={family}
        reference={reference}
      />
      {!!others.length && (
        <div className="distinguish">
          <h4>同名辨析 · 另一个人</h4>
          {others.map((other) => (
            <PersonLink key={other.id} id={other.id} onClick={person} />
          ))}
        </div>
      )}
      {trips.length > 0 && (
        <>
          <h4>人物旅程 · {trips.length}</h4>
          {trips.map(journeyItem)}
        </>
      )}
      {sites.length > 0 && (
        <details className="profile-sites">
          <summary>故事涉及地点 · {sites.length}</summary>
          <p>这些地名来自相关故事，不表示{p.name}曾逐一到访。</p>
          <div className="catalog-tags">
            {sites.map((key) => (
              <button key={key} onClick={() => inspect(key)}>
                {placeById[key].name}
              </button>
            ))}
          </div>
        </details>
      )}
      <Chronicle
        subject="person"
        events={events}
        era={state.era}
        changeEra={(era) => update({ era })}
        related={inspect}
        storyItem={storyItem}
        reference={reference}
      />
    </div>
  );
}

export function PlaceProfile({
  id,
  section,
  era,
  sourceOpen = false,
  objectsOpen = false,
  objectEra = "",
  objectId = "",
  change,
  inspect,
  person,
  storyItem,
  locate,
  showRecord,
  showStructure,
  compare,
  visit,
  reference,
  note,
}: Links & {
  id: string;
  section: string;
  era: string;
  sourceOpen?: boolean;
  objectsOpen?: boolean;
  objectEra?: string;
  objectId?: string;
  change: (filters: {
    section?: string;
    era?: string;
    sourceOpen?: boolean;
    objectsOpen?: boolean;
    objectEra?: string;
    objectId?: string;
  }) => void;
  locate: (id: string, record?: ObjectRecord) => void;
  showRecord: (record: ObjectRecord) => void;
  showStructure: (id?: string) => void;
  compare: (id: string) => void;
  visit: (j: Journey, idx: number) => void;
}) {
  const p = placeById[id],
    description = placeNotes[id];
  const today = modern[id];
  const events = related(id),
    journeys = journeysForPlace(id);
  const persons = unique(events.flatMap((s) => s.people));
  const counts = {
    故事: events.length,
    相关人物: persons.length,
    途经旅程: journeys.length,
    附近地点: 5,
  };
  return (
    <div className="profile">
      <div className="place-banner">
        <img
          src={relief}
          alt=""
          style={{
            left: `calc(76% - ${p.lon * 80}px)`,
            top: `calc(50% - ${(53 - p.lat) * 95.2}px)`,
          }}
        />
        <div>
          <h3>{p.name}</h3>
          <small>
            定位{p.certainty} · {p.lat.toFixed(2)}°N，{p.lon.toFixed(2)}°E
          </small>
          <Button className="catalog-map" onClick={() => locate(id)}>
            <Crosshair />
            在地图上定位
          </Button>
        </div>
        <MapPin className="pin" />
      </div>
      {description && (
        <>
          <p className="aliases">{description.aliases.join(" · ")}</p>
          <p className="profile-blurb">{description.summary}</p>
        </>
      )}
      {note}
      <PlaceObjects
        place={id}
        open={objectsOpen}
        era={objectEra}
        objectId={objectId}
        change={change}
        reference={reference}
        person={person}
        openRecord={showRecord}
        openStructure={showStructure}
        locate={locate}
      />
      <section className="today-place">
        <h4>
          <Globe2 />今 · {today.name} <small>{today.kind}</small>
        </h4>
        <b>{today.region}</b>
        <p>{today.note}</p>
        <button onClick={() => compare(id)}>
          在图上对照古今
          <ChevronRight />
        </button>
      </section>
      <details
        className="source"
        open={sourceOpen}
        onToggle={(e) => {
          if (sourceOpen !== e.currentTarget.open)
            change({ sourceOpen: e.currentTarget.open });
        }}
      >
        <summary>定位依据与出处</summary>
        <p>古今对照：{today.source}</p>
        {description && <Citations text={description.ref} reference={reference} />}
        <p>
          底图为现代自然地貌。坐标表示选定的城址或区域参考点，不是事件的精确发生位置。
        </p>
        <p>
          OpenBible.info · CC BY 4.0
          <br />
          {p.source}
        </p>
      </details>
      <div className="segments profile-sections">
        {Object.entries(counts).map(([label, count]) => (
          <button
            key={label}
            aria-pressed={section === label}
            onClick={() => change({ section: label })}
          >
            {label} <small>{count}</small>
          </button>
        ))}
      </div>
      {section === "故事" && (
        <Chronicle
          subject="place"
          events={events}
          era={era}
          changeEra={(era) => change({ era })}
          related={person}
          storyItem={storyItem}
          reference={reference}
        />
      )}
      {section === "相关人物" && (
        <>
          <p className="summary">按同一则故事关联，不代表每个人都曾到此。</p>
          {persons.map((key) => (
            <PersonLink id={key} key={key} onClick={person} />
          ))}
        </>
      )}
      {section === "途经旅程" && (
        <>
          {!journeys.length && (
            <p className="empty">目前没有以此地为站点的旅程。</p>
          )}
          {journeys.map((j) =>
            j.stops.map(
              (stop, i) =>
                stop.place === id && (
                  <button
                    key={`${j.id}-${i}`}
                    className="result"
                    onClick={() => visit(j, i)}
                  >
                    <Route />
                    <span>
                      {j.title}
                      <small>
                        {periodById[j.period].name} · 第 {i + 1} /{" "}
                        {j.stops.length} 站
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                ),
            ),
          )}
        </>
      )}
      {section === "附近地点" && (
        <>
          <p className="summary">按图上参考点估算直线距离，不等于实际路程。</p>
          {nearby(p).map(({ place, km }) => (
            <button
              className="result"
              key={place.id}
              onClick={() => inspect(place.id)}
            >
              <MapPin />
              <span>
                {place.name}
                <small>
                  {km ? `约 ${km} 公里` : "不足 1 公里"} · 定位{place.certainty}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </>
      )}
    </div>
  );
}
