import { GitFork, Globe2, Landmark, PanelLeftOpen } from "lucide-react";
import { journeyById } from "./data";
import { AtlasMap } from "./Map";
import { Header, Timeline } from "./Navigation";
import { LessonPanel } from "./StudyPanel";
import { useStudy } from "./study";
import { LibraryDialog } from "./library/LibraryDialog";
import { useLibrary } from "./library/useLibrary";
import { useBookmarks } from "./library/useBookmarks";
import { Itinerary } from "./reader/Itinerary";
import { HistoryPanel } from "./reader/HistoryPanel";
import { useReader, type Reader } from "./reader/useReader";
import { useShortcuts } from "./reader/useShortcuts";

export function Atlas() {
  const study = useStudy();
  const bookmarks = useBookmarks();
  const source = useReader();
  const topic = source.collection?.kind === "topic";
  const library = useLibrary(source.pause, topic ? "专题" : "旅程");
  const view: Reader = {
    ...source,
    begin(lesson, step = 0) {
      study.read(lesson.id, step);
      source.begin(lesson, step);
      library.close();
    },
  };
  useShortcuts(view, library);
  const { reader, history, period, compare, hidden, points } = view;
  const trip = reader ? undefined : view.trip;

  return (
    <main>
      <Header
        open={library.open}
        home={() => view.chooseJourney(journeyById.abraham)}
        active={
          reader
            ? "地图导览"
            : view.collection?.passage
              ? "圣经目录"
              : view.collection?.place
                ? "地点志"
                : trip || topic
                  ? "旅程与专题"
                  : undefined
        }
      />
      <section
        className="stage"
        data-folded={hidden}
        data-mode={
          reader ? "study" : view.detail || history ? "story" : "overview"
        }
        aria-label="历史地图"
      >
        <div className="map-frame">
          <AtlasMap
            period={period}
            compare={compare}
            journey={trip}
            points={points}
            current={view.marker}
            select={(i) =>
              trip ? view.select(i) : library.inspect(points[i].id)
            }
            inspect={library.inspect}
            expanded={hidden}
            reset={view.reset}
            studying={!!reader}
            follow={!reader && !history && view.detail}
            panorama={history}
            locked={view.locked}
            lock={view.setLocked}
          />
          <div
            className="surface compare-tools"
            role="group"
            aria-label="研读工具"
          >
            <button onClick={() => library.family(view.familyFocus)}>
              <GitFork />
              人物家谱
            </button>
            <button
              aria-pressed={compare}
              onClick={() => view.setCompare(!compare)}
            >
              <Globe2 />
              {compare ? "返回古图" : "古今对照"}
            </button>
            <button onClick={() => library.showWorld(period)}>
              <Landmark />
              世界史
            </button>
          </div>
          {hidden && (
            <button
              className="surface unfold"
              aria-label={reader ? "展开导览" : "展开旅程"}
              onClick={() => view.setHidden(false)}
            >
              <PanelLeftOpen />
            </button>
          )}
        </div>
        {history ? (
          <HistoryPanel view={view} library={library} />
        ) : reader ? (
          <LessonPanel
            {...reader}
            study={study}
            begin={view.begin}
            read={(i) => view.begin(reader.lesson, i)}
            inspect={library.inspect}
            person={library.person}
            explain={library.explain}
            reference={library.reference}
            shelf={() => library.open("地图导览")}
            close={view.leaveStudy}
            fold={() => view.setHidden(true)}
          />
        ) : (
          !hidden && (
            <Itinerary
              view={view}
              library={library}
              bookmarks={bookmarks}
            />
          )
        )}
      </section>
      <Timeline
        period={period}
        choosePeriod={view.choosePeriod}
        playing={history && view.playing}
        toggle={history ? view.toggle : view.playHistory}
      />
      <LibraryDialog
        library={library}
        bookmarks={bookmarks}
        view={view}
        study={study}
      />
    </main>
  );
}
