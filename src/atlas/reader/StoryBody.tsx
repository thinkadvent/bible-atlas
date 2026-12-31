import { ChevronRight, MapPin, Route, UserRound } from "lucide-react";
import { Citations } from "../encyclopedia/Citations";
import { modern } from "../compare";
import { journeysForStory, personById, placeById } from "../data";
import { ContextTerms, StudyPrompt } from "../StudyPanel";
import type { Library } from "../library/useLibrary";
import type { Reader } from "./useReader";

export type StoryProps = {
  view: Reader;
  library: Library;
};

export function StoryBody({ view, library }: StoryProps) {
  const { story, here, trip, compare, chooseStory, period, begin } = view;
  const { inspect, person, explain } = library;
  if (!story) return null;
  return (
    <article className="reading-body" aria-live="polite">
      {here && (
        <button onClick={() => inspect(here.id)}>
          <MapPin />
          {here.name}
          <ChevronRight />
        </button>
      )}
      {compare && here && (
        <small className="today-name">
          今 · {modern[here.id].name}，{modern[here.id].region}
        </small>
      )}
      <p>{story.summary}</p>
      {story.ref.includes("；") && (
        <Citations text={story.ref} reference={library.cite} />
      )}
      <div className="catalog-tags">
        {story.people.map((id) => (
          <button
            className="person-chip"
            key={id}
            title={personById[id].identity}
            onClick={() => person(id)}
          >
            <UserRound />
            {personById[id].name}
          </button>
        ))}
        {story.places
          .filter((id) => here?.id !== id)
          .map((id) => (
            <button key={id} onClick={() => inspect(id)}>
              <MapPin />
              {placeById[id].name}
            </button>
          ))}
      </div>
      <small>
        {here
          ? `地点定位：${here.certainty}。`
          : "本则未标地点，仅显示时期背景。"}
        {here && !trip && "关联地名不代表所有人物都曾到访。"}
        {trip?.note}
      </small>
      {!trip &&
        journeysForStory(story.id).map((j) => (
          <button key={j.id} onClick={() => chooseStory(story, j)}>
            <Route />
            {j.title}
            <ChevronRight />
          </button>
        ))}
      <ContextTerms story={story} explain={explain} />
      <section>
        <StudyPrompt period={period} begin={begin} />
      </section>
    </article>
  );
}
