import topics from "../../../data/topics.json";
import { periods, storyById } from "../data";

export { topics };
export type Topic = (typeof topics)[number];

// Each plate has one illustrative passage, not a dated political boundary.
const anchors: Record<string, string> = {
  origins: "ark-rests",
  patriarchs: "call-at-haran",
  exodus: "sinai-covenant",
  judges: "ruth-gleans",
  united: "david-city",
  divided: "kingdom-splits",
  exile: "jeremiah-letter",
  return: "second-temple",
  intertestament: "temple-rededicated",
  jesus: "entry-jerusalem",
  church: "called-christians",
  paul: "lydia-riverside",
};
export const historyStories = periods.map(
  (period) => storyById[anchors[period.id]],
);
