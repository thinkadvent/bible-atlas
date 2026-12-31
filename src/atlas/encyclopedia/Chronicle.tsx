import type { ReactNode } from "react";
import { world } from "../compare";
import {
  periods,
  personById,
  placeById,
  sameNames,
  type Story,
} from "../data";
import { Citations, type Reference } from "./Citations";
import { groupEvents } from "./events";

type Props = {
  subject: "person" | "place";
  events: Story[];
  era: string;
  changeEra: (id: string) => void;
  related: (id: string) => void;
  storyItem: (story: Story) => ReactNode;
  reference?: Reference;
};

function personLabel(id: string) {
  const { name, identity } = personById[id];
  return sameNames(id).length ? `${name} · ${identity.split(" · ")[0]}` : name;
}

function Event({
  story,
  subject,
  related,
  storyItem,
  reference,
}: Pick<Props, "subject" | "related" | "storyItem" | "reference"> & {
  story: Story;
}) {
  const sites = subject === "person";
  const ids = sites ? story.places : story.people;
  // Only display a world-history parallel if the editor paired this exact
  // story with it. Sharing a period alone does not establish a connection.
  const parallels = world[story.period].events.filter((e) => e.story === story.id);
  return (
    <li className="profile-event" data-story={story.id}>
      <div className="event-opener">
        {storyItem(story)}
        {reference && <Citations text={story.ref} reference={reference} compact />}
      </div>
      <p>{story.summary}</p>
      {ids.length > 0 && (
        <div className="catalog-tags event-tags">
          <span>{sites ? "涉及地点" : "故事人物"}</span>
          {ids.map((id) => (
            <button key={id} onClick={() => related(id)}>
              {sites ? placeById[id].name : personLabel(id)}
            </button>
          ))}
        </div>
      )}
      {parallels.map((event) => (
        <details key={event.title} className="event-parallel">
          <summary>世界史对读 · {event.title}</summary>
          <p>{event.date} · {event.summary}</p>
          <small>史料：{event.source}</small>
        </details>
      ))}
    </li>
  );
}

export function Chronicle({
  events,
  era,
  changeEra,
  ...props
}: Props) {
  const groups = groupEvents(periods, events);
  const personal = props.subject === "person";
  const heading = personal ? "生平脉络" : "历史脉络";
  return (
    <section className="profile-chronicle" aria-label={heading}>
      <h4>
        {heading}
        <small>{groups.length} 个时期 · 经文与故事 {events.length} 则</small>
      </h4>
      <p>
        {personal
          ? "按故事分期，可能包含后世追述。所列地点不一定是本人到访之地。"
          : "故事分期可能重叠，提及地名不等于故事中的人物曾经到访。"}
      </p>
      {groups.length > 1 && (
        <div className="catalog-tags era-tags">
          <button aria-pressed={!era} onClick={() => changeEra("")}>
            全部时期
          </button>
          {groups.map(({ era: period }) => (
            <button
              key={period.id}
              aria-pressed={era === period.id}
              onClick={() => changeEra(period.id)}
            >
              {period.name}
            </button>
          ))}
        </div>
      )}
      {!groups.length && <p className="empty">尚未收录相关故事。</p>}
      {groups.map(({ era: period, stories }) =>
        !era || period.id === era ? (
          <section className="profile-era" key={period.id} data-period={period.id}>
            <h5>
              {period.name} · {stories.length} 则
              <small>{period.date}</small>
            </h5>
            <p>{period.summary}</p>
            <ol>
              {stories.map((story) => (
                <Event key={story.id} story={story} {...props} />
              ))}
            </ol>
          </section>
        ) : null,
      )}
    </section>
  );
}
