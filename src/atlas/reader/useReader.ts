import { useEffect, useMemo, useReducer } from "react";
import { selectionTitle, storiesFor, type PassageSelection } from "../catalog";
import { kin, mentionedPlaces } from "../compare";
import * as atlas from "../data";
import type { Journey, Story } from "../data";
import type { ObjectRecord } from "../objects";
import { bookGuides, type Lesson } from "../study";
import { historyStories, type Topic } from "./themes";
import { createReaderModel } from "./model";

const model = createReaderModel(atlas, kin);

export function useReader() {
  const [state, dispatch] = useReducer(model.reduce, model.initial);
  const view = useMemo(() => model.view(state), [state]);

  useEffect(() => {
    if (!view.playing) return;
    const timer = setTimeout(() => dispatch({ type: "tick" }), 6500);
    return () => clearTimeout(timer);
  }, [view.playing, view.current, view.rows]);

  return {
    ...view,
    playHistory() {
      const at = historyStories.findIndex((s) => s.period === view.period);
      dispatch({
        type: "history",
        rows: historyStories,
        at: at === historyStories.length - 1 ? 0 : at,
      });
    },
    chooseTopic({ title, summary, stories }: Topic) {
      dispatch({
        type: "topic",
        title,
        summary,
        rows: stories.map((id) => atlas.storyById[id]),
      });
    },
    choosePeriod: (id: string) => dispatch({ type: "period", id }),
    chooseStory: (story: Story, match?: Journey) =>
      dispatch({ type: "story", story, match }),
    chooseJourney: (trip: Journey, at = 0, show = false) =>
      dispatch({ type: "journey", trip, at, show }),
    viewPassage(passage: PassageSelection, story?: Story) {
      const rows = storiesFor(passage);
      const mentions = mentionedPlaces(passage);
      if (!rows.length && !mentions.length) return;
      dispatch({
        type: "passage",
        passage,
        title: selectionTitle(passage),
        mentions,
        background: atlas.storyById[bookGuides[passage.book].story].period,
        rows,
        story,
      });
    },
    locate: (id: string, record?: ObjectRecord, showStory = false) =>
      dispatch({ type: "locate", id, record, showStory }),
    begin: (lesson: Lesson, step = 0) =>
      dispatch({ type: "begin", lesson, step }),
    leaveStudy: () => dispatch({ type: "leaveStudy" }),
    select: (index: number) => dispatch({ type: "select", index }),
    toggle: () => dispatch({ type: "toggle" }),
    pause: () => dispatch({ type: "pause" }),
    overview: () => dispatch({ type: "overview" }),
    setHidden: (value: boolean) => dispatch({ type: "hidden", value }),
    setLocked: (value: boolean) => dispatch({ type: "locked", value }),
    setCompare: (value: boolean) => dispatch({ type: "compare", value }),
  };
}

export type Reader = ReturnType<typeof useReader>;
