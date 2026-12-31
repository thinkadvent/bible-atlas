import type { PassageSelection } from "../catalog";
import type { Journey, Place, Story } from "../data";
import type { ObjectRecord } from "../objects";
import type { Lesson } from "../study";

type Atlas = Pick<
  typeof import("../data"),
  | "journeyById"
  | "journeys"
  | "journeysForStory"
  | "periodById"
  | "placeById"
  | "related"
  | "stories"
  | "storyById"
  | "unique"
>;

type Source = { rows: Story[] } & (
  | { kind: "journey"; trip: Journey }
  | { kind: "period" }
  | { kind: "history" }
  | {
      kind: "topic";
      title: string;
      summary: string;
      passage?: never;
      place?: never;
    }
  | {
      kind: "passage";
      title: string;
      passage: PassageSelection;
      place?: never;
      mentions: string[];
      background: string;
    }
  | { kind: "place"; title: string; place: string; passage?: never; record?: ObjectRecord }
);

type Mode =
  | { kind: "overview" | "detail" | "playing" }
  | {
      kind: "study";
      reader: { lesson: Lesson; step: number };
      back: "overview" | "detail";
    };

type State = {
  source: Source;
  current: number;
  mode: Mode;
  hidden: boolean;
  locked: boolean;
  compare: boolean;
  reset: number;
};

type Action =
  | { type: "period"; id: string }
  | { type: "history"; rows: Story[]; at: number }
  | { type: "topic"; title: string; summary: string; rows: Story[] }
  | { type: "journey"; trip: Journey; at: number; show: boolean }
  | { type: "story"; story: Story; match?: Journey }
  | {
      type: "passage";
      passage: PassageSelection;
      title: string;
      rows: Story[];
      mentions: string[];
      background: string;
      story?: Story;
    }
  | { type: "locate"; id: string; record?: ObjectRecord; showStory?: boolean }
  | { type: "begin"; lesson: Lesson; step: number }
  | { type: "leaveStudy" | "overview" | "toggle" | "tick" | "pause" }
  | { type: "select"; index: number }
  | { type: "hidden" | "locked" | "compare"; value: boolean };

const kingdom = (id: string) => id === "united" || id === "divided";

function returnMode(mode: Mode) {
  if (mode.kind === "study") return mode.back;
  return mode.kind === "overview" ? "overview" : "detail";
}

function pause(state: State): State {
  return state.mode.kind === "playing"
    ? { ...state, mode: { kind: "detail" } }
    : state;
}

export function createReaderModel(atlas: Atlas, kin: Pick<Set<string>, "has">) {
  const home = atlas.journeyById.abraham;
  const journey = (trip: Journey): Source => ({
    kind: "journey",
    trip,
    rows: trip.stops.map((stop) => atlas.storyById[stop.story]),
  });
  const events = (id: string): Source => ({
    kind: "period",
    rows: atlas.stories.filter((s) => s.period === id),
  });
  const initial: State = {
    source: journey(home),
    current: 0,
    mode: { kind: "overview" },
    hidden: false,
    locked: false,
    compare: false,
    reset: 0,
  };

  function reduce(state: State, action: Action): State {
    const { mode, source, current, reset } = state;
    const last = source.rows.length - 1;
    function open(
      next: Source,
      { at = 0, show = false, keepView = false } = {},
    ): State {
      // An independently cited location may have no curated story. Only
      // open the map overview in that case, never a fabricated story.
      const locationOnly = (next.kind === "passage" && next.mentions.length) ||
        (next.kind === "place" && next.record);
      if (!next.rows[at] && (show || !locationOnly)) return state;
      return {
        ...state,
        source: next,
        current: at,
        mode: { kind: show ? "detail" : "overview" },
        hidden: false,
        reset: keepView ? reset : reset + 1,
      };
    }

    switch (action.type) {
      case "topic":
        return open({
          kind: "topic",
          title: action.title,
          summary: action.summary,
          rows: action.rows,
        });
      case "history": {
        if (!action.rows[action.at]) return state;
        const next = open(
          { kind: "history", rows: action.rows },
          { at: action.at, keepView: state.locked },
        );
        return { ...next, mode: { kind: "playing" } };
      }
      case "period": {
        const { id } = action;
        // The two kingdom plates open on territories, not a default route.
        const adjacentPlates =
          kingdom(id) &&
          !("back" in mode) &&
          source.kind === "period" &&
          kingdom(source.rows[current].period);
        const trip =
          id === home.period
            ? home
            : atlas.journeys.find((j) => j.period === id);
        return open(trip && !kingdom(id) ? journey(trip) : events(id), {
          keepView: state.locked || adjacentPlates,
        });
      }
      case "journey":
        return open(journey(action.trip), { at: action.at, show: action.show });
      case "story": {
        const { story, match } = action;
        const trip = match?.stops.some((s) => s.story === story.id)
          ? match
          : atlas.journeysForStory(story.id)[0];
        const next = trip ? journey(trip) : events(story.period);
        return open(next, {
          at: next.rows.findIndex((s) => s.id === story.id),
          show: true,
        });
      }
      case "passage": {
        const { passage, title, rows, story, mentions, background } = action;
        return open(
          { kind: "passage", passage, title, rows, mentions, background },
          {
            at: story ? rows.findIndex((s) => s.id === story.id) : 0,
            show: !!story,
          },
        );
      }
      case "locate": {
        const place = atlas.placeById[action.id];
        if (!place) return state;
        const { record } = action;
        if (record) {
          if (record.place !== place.id || !atlas.periodById[record.period]) return state;
          const story = record.story && atlas.storyById[record.story];
          if (record.story && (!story || story.period !== record.period || !story.places.includes(place.id)))
            return state;
          return open({
            kind: "place",
            place: place.id,
            title: place.name,
            record,
            rows: story ? [story] : [],
          }, { show: action.showStory });
        }
        return open({
          kind: "place",
          place: place.id,
          title: place.name,
          rows: atlas.related(place.id),
        });
      }
      case "begin": {
        const { lesson, step } = action;
        // The position immediately after the final story is the quiz.
        if (!Number.isInteger(step) || step < 0 || step > lesson.steps.length)
          return state;
        return {
          ...state,
          mode: {
            kind: "study",
            reader: { lesson, step },
            back: returnMode(mode),
          },
          hidden: false,
          reset: reset + 1,
        };
      }
      case "leaveStudy":
        if (mode.kind !== "study") return state;
        return {
          ...state,
          mode: { kind: mode.back },
          hidden: false,
          reset: reset + 1,
        };
      case "select":
        if ("back" in mode || !source.rows[action.index]) return state;
        return {
          ...state,
          current: action.index,
          mode: { kind: "detail" },
          hidden: false,
        };
      case "overview":
        if ("back" in mode) return state;
        if (source.kind === "history")
          return reduce(state, {
            type: "period",
            id: source.rows[current].period,
          });
        return {
          ...state,
          mode: { kind: "overview" },
          hidden: false,
          reset: reset + 1,
        };
      case "toggle":
        if ("back" in mode || state.hidden || last < 1) return state;
        if (mode.kind === "playing") return pause(state);
        return {
          ...state,
          current: current === last ? 0 : current,
          mode: { kind: "playing" },
        };
      case "tick":
        if (mode.kind !== "playing") return state;
        return {
          ...state,
          current: current + 1,
          mode: current + 1 === last ? { kind: "detail" } : mode,
        };
      case "pause":
        return pause(state);
      case "hidden":
        return {
          ...(action.value ? pause(state) : state),
          hidden: action.value,
        };
      case "locked":
      case "compare":
        return { ...state, [action.type]: action.value };
    }
  }

  function locations(rows: Story[], mentions: string[] = []) {
    return atlas
      .unique([...rows.flatMap((s) => s.places), ...mentions])
      .map((id) => atlas.placeById[id]);
  }

  function view(state: State) {
    const { source, mode, current, ...settings } = state;
    const reader = mode.kind === "study" ? mode.reader : undefined;
    const history = source.kind === "history" && !reader;
    const trip = source.kind === "journey" ? source.trip : undefined;
    const collection = "title" in source ? source : undefined;
    const index = source.kind === "passage" ? source : undefined;
    const detail = returnMode(mode) === "detail";
    const { rows } = source;
    const story = rows.at(current);
    // A collection can span several periods; there is no separate era cursor.
    const background = source.kind === "place" ? source.record?.period : index?.background;
    const period = reader?.lesson.id ?? story?.period ?? background!;
    const active = atlas.periodById[period];
    const stops = trip?.stops.map((s) => atlas.placeById[s.place]) ?? [];
    const location =
      trip?.stops[current].place ?? collection?.place ?? story?.places[0] ?? (!detail ? index?.mentions[0] : undefined);
    const here = location ? atlas.placeById[location] : undefined;

    let points: Place[];
    let marker: number;
    let people = story?.people ?? [];
    if (history && story) {
      points = locations([story]);
      marker = points.length ? 0 : -1;
    } else if (reader) {
      const steps = reader.lesson.steps.map((s) => atlas.storyById[s.story]);
      const studied = steps[reader.step];
      points = locations(steps);
      marker = points.findIndex((p) => p.id === studied?.places[0]);
      people = studied?.people ?? [];
    } else if (trip) {
      // A return visit has a new stop number, even at the same coordinates.
      points = stops;
      marker = current;
    } else {
      if (collection?.place && here) points = [here];
      else if (detail && story) points = locations([story]);
      else points = collection ? locations(rows, index?.mentions) : [];
      marker = points.findIndex((p) => p.id === here?.id);
    }
    const familyFocus =
      (!reader && trip && kin.has(trip.person) && trip.person) ||
      people.find((id) => kin.has(id)) ||
      "abraham";
    return {
      ...settings,
      reader,
      history,
      trip,
      collection,
      current,
      detail,
      playing: mode.kind === "playing",
      rows,
      story,
      period,
      active,
      heading: collection?.title ?? trip?.title ?? active.name,
      stops,
      here,
      bookId: detail ? story?.id : trip?.id,
      points,
      marker,
      familyFocus,
    };
  }

  return { initial, reduce, view };
}
