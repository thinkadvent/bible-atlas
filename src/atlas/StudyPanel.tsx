import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  LibraryBig,
  Lightbulb,
  List,
  MapPin,
  PanelLeftClose,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  periodById,
  placeById,
  storyById,
  personById,
  type Story,
} from "./data";
import {
  lessons,
  lessonById,
  glossary,
  suggestedTerms,
  type Study,
  type Term,
  type Lesson,
} from "./study";
import "./study.css";

type Begin = (lesson: Lesson, step?: number) => void;
type ViewStory = (story: Story) => void;
export function StudyShelf({
  study,
  period,
  begin,
  view,
  initialTerm,
}: {
  study: Study;
  period: string;
  begin: Begin;
  view: ViewStory;
  initialTerm: string;
}) {
  const [dictionary, setDictionary] = useState(!!initialTerm);
  const [query, setQuery] = useState(initialTerm);
  const [group, setGroup] = useState("全部");
  const { done, last } = study.progress;
  const lesson = last
    ? lessonById[last.id]
    : !done.includes(period)
      ? lessonById[period]
      : (lessons.find((l) => !done.includes(l.id)) ?? lessonById[period]);
  const entries = glossary
    .filter(
      (t) =>
        (group === "全部" || t.group === group) &&
        (t.term + t.definition + t.ref).includes(query.trim()),
    )
    .sort(
      (a, b) =>
        Number(b.term === query.trim()) - Number(a.term === query.trim()),
    );
  return (
    <>
      <div className="segments study-tabs">
        <button aria-pressed={!dictionary} onClick={() => setDictionary(false)}>
          <Compass />
          主题导览
        </button>
        <button aria-pressed={dictionary} onClick={() => setDictionary(true)}>
          <LibraryBig />
          图集小辞典
        </button>
      </div>
      {dictionary ? (
        <div className="lexicon">
          <div className="book-query">
            <Search size={17} />
            <Input
              placeholder="试试「支派」「会堂」「旷野」"
              aria-label="查找词条"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button aria-label="清空词条" onClick={() => setQuery("")}>
                <X />
              </button>
            )}
          </div>
          <div className="catalog-tags era-tags">
            {["全部", "地理", "历史", "信仰与生活"].map((name) => (
              <button
                key={name}
                aria-pressed={name === group}
                onClick={() => setGroup(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="lesson-scroll" key={group + query}>
            {entries.length === 0 && (
              <p className="empty">
                没有匹配的词条，试试其他词语或切换到「全部」。
              </p>
            )}
            {entries.map((term) => (
              <details
                key={term.id}
                className="definition"
                open={term.term === query.trim() || entries.length === 1}
              >
                <summary>
                  {term.term}
                  <small>{term.group}</small>
                  <ChevronDown />
                </summary>
                <p>{term.definition}</p>
                <small>对读 · {term.ref}</small>
                <button onClick={() => view(storyById[term.story])}>
                  <MapPin />
                  延伸阅读：{storyById[term.story].title}
                  <ChevronRight />
                </button>
              </details>
            ))}
          </div>
        </div>
      ) : (
        <div className="lesson-scroll">
          <div className="feature-lesson">
            <div>
              <span>
                {last ? "上次读到" : "推荐主题"} · {periodById[lesson.id].name}
              </span>
              <h3>{lesson.title}</h3>
              <p>{lesson.intro}</p>
              <Button
                className="catalog-map"
                onClick={() => begin(lesson, last?.step)}
              >
                {last ? "继续导览" : "开始导览"}
                <ArrowRight />
              </Button>
            </div>
          </div>
          <div className="lessons-title">
            <h3>按时期探索地图</h3>
            <span>
              {study.temporary ? "本次阅读 · " : ""}已完成 {done.length} /{" "}
              {lessons.length}
            </span>
          </div>
          <div className="lesson-list">
            {lessons.map((l, i) => (
              <button key={l.id} onClick={() => begin(l)}>
                <span className="lesson-index">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>
                  <small>
                    {periodById[l.id].name} · {l.steps.length} 则故事
                  </small>
                  {l.title}
                </span>
                {done.includes(l.id) ? (
                  <CheckCircle2 aria-label="已完成" className="complete" />
                ) : (
                  <ChevronRight />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export function StudyPrompt({
  period,
  begin,
}: {
  period: string;
  begin: Begin;
}) {
  const lesson = lessonById[period];
  return (
    <button className="study-prompt" onClick={() => begin(lesson)}>
      <Lightbulb />
      <span>{lesson.title}</span>
      <ChevronRight />
    </button>
  );
}

export function ContextTerms({
  story,
  focus,
  explain,
}: {
  story: Story;
  focus?: string;
  explain: (term: Term) => void;
}) {
  const terms = suggestedTerms(story, focus);
  if (!terms.length) return null;
  return (
    <section className="context-terms">
      <LibraryBig />
      背景词条
      {terms.map((term) => (
        <button key={term.id} onClick={() => explain(term)}>
          {term.term}
        </button>
      ))}
    </section>
  );
}

function Quiz({
  lesson,
  study,
  back,
  begin,
  shelf,
}: {
  lesson: Lesson;
  study: Study;
  back: () => void;
  begin: Begin;
  shelf: () => void;
}) {
  const [answer, setAnswer] = useState<number>();
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (answer !== undefined)
      feedback.current?.scrollIntoView({ block: "nearest" });
  }, [answer]);
  const quiz = lesson.quiz;
  const solved = answer === quiz.correct;
  const next = lessons[lessons.indexOf(lesson) + 1];
  return (
    <>
      <div className="lesson-main quiz">
        <h1>{lesson.title}</h1>
        <h2>{quiz.question}</h2>
        {quiz.choices.map((label, i) => (
          <button
            key={label}
            disabled={solved}
            aria-pressed={answer === i}
            className={answer === i ? (solved ? "right" : "wrong") : ""}
            onClick={() => {
              setAnswer(i);
              if (i === quiz.correct) study.finish(lesson.id);
            }}
          >
            <b>{"ABC"[i]}</b>
            {label}
            {answer === i && (solved ? <Check /> : <X />)}
          </button>
        ))}
        <div ref={feedback} role="status" className="quiz-result">
          {answer !== undefined &&
            (solved ? (
              <>
                <b>答对了！</b>
                {quiz.explanation}
                {study.temporary && <p>浏览器未开放存储，进度仅本次有效。</p>}
              </>
            ) : (
              <>再想一想。可以回看地图和故事，再选一次。</>
            ))}
          <small>对读 · {quiz.ref}</small>
        </div>
      </div>
      <div className="lesson-controls">
        <button onClick={back}>
          <ChevronLeft />
          回看
        </button>
        {solved && next ? (
          <Button className="catalog-map" onClick={() => begin(next)}>
            下一课
            <ArrowRight />
          </Button>
        ) : (
          <Button className="catalog-map" onClick={shelf}>
            <List />
            全部主题
          </Button>
        )}
      </div>
    </>
  );
}

export function LessonPanel({
  lesson,
  step,
  study,
  begin,
  read,
  inspect,
  person,
  explain,
  reference,
  shelf,
  close,
  fold,
}: {
  lesson: Lesson;
  step: number;
  study: Study;
  begin: Begin;
  read: (step: number) => void;
  inspect: (id: string) => void;
  person: (id: string) => void;
  explain: (term: Term) => void;
  reference: ViewStory;
  shelf: () => void;
  close: () => void;
  fold: () => void;
}) {
  const item = lesson.steps[step];
  const story = item && storyById[item.story];
  const size = lesson.steps.length;
  return (
    <aside className="surface itinerary lesson-panel">
      <div className="lesson-head">
        <button onClick={shelf}>
          <List />
          全部主题
        </button>
        <span>{story ? `导览 ${step + 1} / ${size}` : "随堂小测"}</span>
        <button onClick={fold} aria-label="收起导览" title="收起导览">
          <PanelLeftClose />
        </button>
        <button onClick={close} aria-label="退出导览" title="退出导览">
          <X />
        </button>
      </div>
      <div className="lesson-track" aria-hidden>
        {lesson.steps.map((s, i) => (
          <span key={s.story} className={step >= i ? "read" : ""} />
        ))}
        <span className={!story ? "read" : ""} />
      </div>
      {story ? (
        <>
          <div className="lesson-main" key={story.id}>
            <h1>{lesson.title}</h1>
            <h2>{story.title}</h2>
            <button className="lesson-ref" onClick={() => reference(story)}>
              <BookOpen />
              {story.ref}
              <ChevronRight />
            </button>
            <p>{story.summary}</p>
            <section className="focus">
              <h3>
                <Compass />
                观察地图
              </h3>
              {item.focus}
            </section>
            <div className="catalog-tags">
              {story.places.map((id) => (
                <button key={id} onClick={() => inspect(id)}>
                  <MapPin />
                  {placeById[id].name}
                </button>
              ))}
              {story.people.map((id) => (
                <button
                  key={id}
                  className="person-chip"
                  title={personById[id].identity}
                  onClick={() => person(id)}
                >
                  {personById[id].name}
                </button>
              ))}
            </div>
            <ContextTerms story={story} focus={item.focus} explain={explain} />
          </div>
          <div className="lesson-controls">
            {step === 0 ? (
              <button onClick={close}>
                <RotateCcw />
                返回地图
              </button>
            ) : (
              <button onClick={() => read(step - 1)}>
                <ChevronLeft />
                上一则
              </button>
            )}
            <Button className="catalog-map" onClick={() => read(step + 1)}>
              {step + 1 < size ? (
                <>
                  下一则
                  <ArrowRight />
                </>
              ) : (
                <>
                  <BookOpenCheck />
                  随堂小测
                </>
              )}
            </Button>
          </div>
        </>
      ) : (
        <Quiz
          key={lesson.id}
          lesson={lesson}
          study={study}
          back={() => read(size - 1)}
          begin={begin}
          shelf={shelf}
        />
      )}
    </aside>
  );
}
