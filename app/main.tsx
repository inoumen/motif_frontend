import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { fsrs, createEmptyCard, State, type Card, type Grade } from "ts-fsrs";
import {
  Copy,
  CircleCheck,
  Circle,
  CircleDashed,
  Trash2,
  LoaderCircle,
  BookOpen,
  Layers,
  Star,
  ChartNoAxesColumn,
  Settings,
  Volume2,
  Search,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  ImagePlus,
  Headphones,
  PenLine,
  Languages,
  ListChecks,
  RotateCcw,
  Flame,
  Sun,
  Moon,
  FolderOpen,
  RefreshCw,
  Clock3,
  ArrowLeftRight,
  Shuffle,
} from "lucide-react";
import art from "./art.json";
import symbols from "./symbols.json";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/700.css";
import "@fontsource/lora/600.css";
import "./style.css";

type Word = {
  id: string;
  fr: string;
  ru: string;
  ipa: string;
  example: string;
  usage?: [string, string];
};
type Deck = { code: string; name: string; words: Word[] };
type RecordData = {
  star?: boolean;
  hard?: boolean;
  wrong?: boolean;
  card?: Card;
  good?: number;
  count?: number;
  last?: number;
};
type Edits = Record<string, "deleted" | [string, string]>;
type Library = {
  edits: Edits;
  sets: Deck[];
  progress: Record<string, RecordData>;
  folder: string;
  warning: string;
};
declare global {
  interface Window {
    motif: {
      edit(edits: Edits): Promise<void>;
      load(): Promise<Library>;
      save(id: string, p: RecordData): Promise<boolean>;
      audio(s: string): Promise<Uint8Array | null>;
      picture(id: string, a: string): Promise<string>;
      choose(): Promise<boolean>;
      reset(): Promise<void>;
    };
  }
}
const api = window.motif,
  engine = fsrs(),
  root = createRoot(document.getElementById("root")!);
const modes = ["Карточки", "Тест", "Письмо", "Аудирование", "Артикли"],
  icons = [Layers, ListChecks, PenLine, Headphones, Languages];
const filters = [
  "Все слова",
  "На повторение",
  "Избранное",
  "Сложные",
  "Ошибки",
  "Новые",
];
const labels = ["Снова", "Трудно", "Знаю", "Легко"];
const articles = ["le", "la", "l'", "les"];
const clean = (s: string) => s.replace(/\s*\([^)]*\)/g, "").trim();
const norm = (s: string) =>
  s
    .normalize()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.!?…]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
const article = (w: Word) => w.fr.match(/^(le |la |les |l')/)?.[0].trim();
function matches(w: Word, value: string, rev: boolean) {
  const text = rev ? w.ru : w.fr;
  const variants = [
    text,
    clean(text),
    ...clean(text).split(rev ? /, | \/ / : / \/ /),
  ];
  if (rev && /^\d/.test(w.ru)) variants.push(...w.ru.split(" — "));
  return !!norm(value) && variants.some((x) => norm(x) === norm(value));
}
function mix<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
let seq = 0,
  source: AudioBufferSourceNode | undefined,
  ctx: AudioContext;
const cache = new Map<string, Uint8Array>();
function stop() {
  seq++;
  source?.stop();
  source = undefined;
}
async function say(w: Word) {
  stop();
  const n = seq;
  const text =
    clean(w.fr).replaceAll(" / ", ". ") + (w.example ? ". " + w.example : "");
  ctx ??= new AudioContext();
  await ctx.resume();
  const bytes = cache.get(text) ?? (await api.audio(text));
  if (!bytes || seq !== n) return;
  if (cache.size > 35) cache.clear();
  cache.set(text, bytes);
  const samples = new Int16Array(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength / 2,
  );
  const buf = ctx.createBuffer(1, samples.length, 22050);
  buf.getChannelData(0).set(Float32Array.from(samples, (x) => x / 32768));
  source = ctx.createBufferSource();
  source.buffer = buf;
  source.connect(ctx.destination);
  source.start();
}
function App({ lib }: { lib: Library }) {
  const [edits, setEdits] = useState(lib.edits);
  const sets = React.useMemo(
    () =>
      lib.sets
        .filter((d) => edits[d.code] !== "deleted")
        .map((d) => ({
          ...d,
          words: d.words
            .filter((x) => edits["removed:" + x.id] !== "deleted")
            .map((x) => {
              const usage = edits[x.id];
              return Array.isArray(usage)
                ? { ...x, usage, example: x.example ? usage[0] : "" }
                : x;
            }),
        }))
        .filter((d) => d.words.length),
    [lib, edits],
  );
  const [target, setTarget] = useState<Word | Deck | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState(false);
  function manage(item: Word | Deck, remove = false) {
    setTarget(item);
    setDeleting(remove);
    modal.current?.showModal();
  }
  async function commit(changes: Edits) {
    try {
      await api.edit(changes);
      setEdits(changes);
      modal.current?.close();
      if (deleting && target) {
        if ("code" in target || words.length === 1) navigate("library");
        else M(0);
      }
    } catch {
      E("Не удалось сохранить изменения.");
      modal.current?.close();
    }
  }
  const [progress, setProgress] = useState(lib.progress);
  const [page, go] = useState("library"),
    [query, search] = useState(""),
    [mode, M] = useState(0),
    [filter, F] = useState(5);
  const [prefs, P] = useState(() => ({
    theme: false,
    ipa: true,
    rev: false,
    pics: true,
    shuffle: true,
    code: "01",
    size: 15,
    ...JSON.parse(localStorage.settings || "{}"),
  }));
  const pref = (a: object) => {
    const b = { ...prefs, ...a };
    P(b);
    localStorage.settings = JSON.stringify(b);
  };
  const deck = sets.find((x) => x.code === prefs.code) ||
      sets[0] || { ...lib.sets[0], words: [] as Word[] },
    words = deck.words;
  const [queue, Q] = useState<Word[]>([]),
    [index, I] = useState(0),
    [score, S] = useState(0),
    [show, R] = useState(false),
    [value, V] = useState(""),
    [result, B] = useState<boolean | null>(null);
  const [custom, C] = useState<{ id: string; u: string } | null>(null),
    [error, E] = useState(lib.warning),
    [busy, L] = useState("");
  const history = useRef<{ before: RecordData; ok: boolean }[]>([]);
  function previous() {
    if (!index) return;
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    stop();
    L("");
    for (let i = history.current.length - 1; i >= index - 1; i--) {
      const { before, ok } = history.current.pop()!;
      const item = queue[i];
      update(item, {
        card: before.card,
        wrong: before.wrong,
        count: before.count,
        good: before.good,
        last: before.last,
      });
      if (ok) S((n) => n - 1);
    }
    reset();
    I(index - 1);
  }
  const input = useRef<HTMLInputElement>(null);
  const state = (w: Word) => progress[w.id] || {};
  const due = (w: Word) => {
    const c = state(w).card;
    return !!c && +new Date(c.due) <= Date.now();
  };
  const test = (w: Word, i: number) =>
    [
      true,
      due(w),
      state(w).star,
      state(w).hard,
      state(w).wrong,
      !state(w).count,
    ][i];
  const noun = (w: Word) =>
    !!article(w) && !w.fr.includes(" / ") && !w.example && !/[,?!]/.test(w.fr);
  const hasArticles =
    !/выражение собственного мнения|повседневный французский/i.test(
      deck.name,
    ) && words.some(noun);
  const eligible = (w: Word) => mode !== 4 || noun(w);
  const pool = words.filter(eligible),
    chosen = pool.filter((w) => test(w, filter));
  const current = words.find((x) => x.id === queue[index]?.id) || queue[index],
    rev = mode === 3 || (mode !== 4 && prefs.rev);
  const update = (w: Word, delta: RecordData) => {
    const p = { ...state(w), ...delta };
    setProgress((old) => ({ ...old, [w.id]: p }));
    api
      .save(w.id, p)
      .catch(() =>
        E("Не удалось сохранить прогресс. Проверьте свободное место."),
      );
  };
  function navigate(p: string) {
    stop();
    L("");
    go(p);
    search("");
    window.scrollTo(0, 0);
  }
  function open(d: Deck, f = 5) {
    pref({ code: d.code });
    F(f);
    M(0);
    navigate("deck");
  }
  function reset() {
    R(false);
    B(null);
    V("");
    C(null);
  }
  function start(list = chosen) {
    if (!list.length) return;
    const batch =
      filter === 1
        ? [...list].sort(
            (a, b) =>
              +new Date(state(a).card!.due) - +new Date(state(b).card!.due),
          )
        : prefs.shuffle
          ? mix(list)
          : list;
    Q(batch.slice(0, prefs.size));
    I(0);
    history.current = [];
    S(0);
    reset();
    navigate("play");
  }
  function rate(grade: Grade) {
    const prev = state(current),
      ok = grade > 1,
      now = new Date();
    const card = engine.next(prev.card || createEmptyCard(), now, grade).card;
    update(current, {
      card,
      wrong: !ok,
      good: (prev.good || 0) + Number(ok),
      count: (prev.count || 0) + 1,
      last: +now,
    });
    history.current.push({ before: prev, ok });
    if (ok) S((x) => x + 1);
  }
  function next() {
    L("");
    stop();
    reset();
    if (index + 1 >= queue.length) navigate("done");
    else I(index + 1);
  }
  const answer = (w: Word) => (mode === 4 ? article(w)! : rev ? w.ru : w.fr);
  const options = React.useMemo(
    () =>
      !current
        ? []
        : mode === 4
          ? articles
          : mix([
              answer(current),
              ...mix(
                [...new Set(words.map(answer))].filter(
                  (x) => x !== answer(current),
                ),
              ).slice(0, 3),
            ]),
    [current, mode, rev, deck],
  );
  function submit(x: string) {
    if (result !== null) return;
    V(x);
    const ok = mode === 2 ? matches(current, x, rev) : x === answer(current);
    B(ok);
    rate(ok ? 3 : 1);
  }
  const canPlayExample =
    current?.usage && (mode === 0 ? show : result !== null);
  function speakExample(word: Word) {
    if (word.usage)
      speak({
        ...word,
        id: "example:" + word.id,
        fr: word.usage[0],
        example: "",
      });
  }
  function speak(w: Word) {
    const immediate = page === "play" && mode === 3 && w.id === current.id;
    L(immediate ? w.id : "");
    const request = say(w),
      token = seq;
    const timer = immediate
      ? undefined
      : window.setTimeout(() => {
          if (token === seq) L(w.id);
        }, 500);
    request
      .catch(() => {
        if (token === seq) E("Голос недоступен. Проверьте папку voice.");
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (token === seq) L("");
      });
  }
  async function picture(action: string) {
    try {
      const id = current.id;
      const u = await api.picture(id, action);
      C(u ? { id, u } : null);
    } catch (e) {
      E(String(e));
    }
  }
  React.useLayoutEffect(() => {
    if (page === "play" && current && mode === 3) speak(current);
  }, [current, page, mode]);
  useEffect(() => {
    if (page === "play" && current) {
      picture("get");
      if (mode === 2) input.current?.focus();
    }
  }, [current, page]);
  useEffect(() => {
    const t = setInterval(() => setProgress((p) => ({ ...p })), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        modal.current?.open ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        page !== "play"
      )
        return;
      if (e.key === "Escape") {
        navigate("deck");
        return;
      }
      if (e.target instanceof HTMLInputElement && result === null) return;
      if (!mode && (e.key === "ArrowLeft" || e.key === "Backspace")) {
        e.preventDefault();
        previous();
        return;
      }
      const i = Number(e.key) - 1;
      if (e.key === "Enter" || e.code === "Space") {
        if (
          e.target instanceof Element &&
          e.target.closest(".usage button, .copy, .previous")
        )
          return;
        e.preventDefault();
        if (!mode) R(!show);
        else if (result !== null) next();
        return;
      }
      if (e.code === "KeyS") {
        if (e.shiftKey && canPlayExample) speakExample(current);
        else if (!e.shiftKey && (rev || show || result !== null))
          speak(current);
      }
      if (i >= 0 && i < 4) {
        if (!mode && show) {
          rate((i + 1) as Grade);
          next();
        } else if (mode && mode !== 2 && options[i]) submit(options[i]);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const flag = (w: Word, k: "star" | "hard") => {
    let Icon = k === "star" ? Star : Flame;
    return (
      <button
        title={k === "star" ? "Избранное" : "Сложное"}
        className={"icon " + (state(w)[k] ? "gold" : "")}
        onClick={() => update(w, { [k]: !state(w)[k] })}
      >
        <Icon fill={state(w)[k] ? "currentColor" : "none"} />
      </button>
    );
  };
  const sound = (id: string) =>
    busy === id ? (
      <LoaderCircle className="speaker spinner" aria-label="Загрузка" />
    ) : (
      <Volume2 className="speaker" />
    );
  const [copied, setCopied] = useState("");
  const copy = (text: string, title: string) => (
    <button
      className="icon copy"
      title={title}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(text);
          setCopied(text);
          setTimeout(() => setCopied((old) => (old === text ? "" : old)), 1400);
        } catch {
          E("Не удалось скопировать текст.");
        }
      }}
    >
      {copied === text ? <Check /> : <Copy />}
    </button>
  );
  const vol = (w: Word) => (
    <button title="Озвучить" className="icon" onClick={() => speak(w)}>
      {sound(w.id)}
    </button>
  );
  const all = sets.flatMap((d) => d.words);
  const summary = (ws: Word[]) => {
    const counts = ws.map(state),
      n = counts.reduce((s, p) => s + (p.count || 0), 0),
      g = counts.reduce((s, p) => s + (p.good || 0), 0);
    return {
      n,
      g,
      seen: counts.filter((p) => p.count).length,
      acc: n ? Math.round((g / n) * 100) + "%" : "—",
      due: ws.filter(due).length,
    };
  };
  const total = summary(all),
    ds = summary(words);
  const find = (w: Word) =>
    norm([w.ru, w.fr, ...(w.usage || [])].join(" ")).includes(norm(query));
  const logo = (
    <div className="brand">
      <b>
        <Layers size={24} />
      </b>
      Motif
    </div>
  );
  const bar = (
    <label className="search">
      <Search />
      <input
        placeholder="Найти тему или слово"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
  const onPlay = page === "play",
    w = current;
  const img = w && (art as Record<string, string>)[w.id];
  const url =
    custom?.id === w?.id
      ? custom?.u
      : img === "bike"
        ? "./bike.png"
        : img
          ? "./art/" + img + ".svg"
          : "";
  const french = (x: Word) => (
    <>
      {x.fr}
      {prefs.ipa && x.ipa && <em>[{x.ipa}]</em>}
    </>
  );
  const usage = (x: Word) =>
    !x.usage ? (
      <button
        className="soft copy"
        onClick={(e) => {
          e.stopPropagation();
          manage(x);
        }}
      >
        Добавить пример
      </button>
    ) : (
      <div className="usage" onClick={(e) => e.stopPropagation()}>
        <div className="usage-text">
          <div lang="fr">{x.usage[0]}</div>
          <div lang="ru">{x.usage[1]}</div>
        </div>
        <div className="usage-actions">
          <button
            type="button"
            className="icon"
            title="Озвучить пример"
            onClick={() => speakExample(x)}
          >
            {sound("example:" + x.id)}
          </button>
          <button
            className="icon"
            title="Изменить пример"
            onClick={() => manage(x)}
          >
            <PenLine />
          </button>
          {copy(x.usage[0], "Копировать пример")}
        </div>
      </div>
    );
  const stat = (n: string | number, t: string) => (
    <div className="stat">
      <strong>{n}</strong>
      {t}
    </div>
  );
  const nav = [
    ["library", "Мои темы", BookOpen],
    ["review", "Повторение", Clock3],
    ["star", "Избранное", Star],
    ["hard", "Сложные", Flame],
    ["wrong", "Ошибки", RotateCcw],
    ["stats", "Статистика", ChartNoAxesColumn],
    ["settings", "Настройки", Settings],
  ] as const;
  const scope = ["", "review", "star", "hard", "wrong"].indexOf(page);
  const check = (key: string, label: string) => (
    <label className="check">
      <input
        type="checkbox"
        checked={prefs[key]}
        onChange={() => pref({ [key]: !prefs[key] })}
      />
      {label}
    </label>
  );
  const group = sets.filter(
    (d) =>
      (scope < 1 || d.words.some((x) => test(x, scope))) &&
      (norm(d.name).includes(norm(query)) ||
        d.words.some((x) => find(x) && (scope < 1 || test(x, scope)))),
  );
  return (
    <div className={prefs.theme ? "dark shell" : "shell"}>
      <dialog ref={modal} onClose={() => setTarget(null)}>
        {target && (
          <form
            key={"code" in target ? target.code : target.id}
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              const id = "code" in target ? target.code : target.id;
              const fr = String(fields.get("fr")).trim();
              if (!deleting && !fr) return;
              commit({
                ...edits,
                [deleting && "id" in target ? "removed:" + id : id]: deleting
                  ? "deleted"
                  : [fr, String(fields.get("ru")).trim()],
              });
            }}
          >
            {deleting ? (
              <>
                <h3>
                  Удалить {"code" in target ? "тему" : "слово"} «
                  {"code" in target ? target.name : target.fr}»?
                </h3>
                <p>
                  Изменения затронут только эту библиотеку. Восстановить
                  удалённые карточки можно в настройках.
                </p>
              </>
            ) : (
              "id" in target && (
                <>
                  <h3>Пример · {target.fr}</h3>
                  <label>
                    На французском
                    <input
                      name="fr"
                      required
                      pattern=".*\S.*"
                      maxLength={600}
                      defaultValue={target.usage?.[0]}
                    />
                  </label>
                  <label>
                    Перевод
                    <input
                      name="ru"
                      maxLength={600}
                      defaultValue={target.usage?.[1]}
                    />
                  </label>
                  {edits[target.id] && (
                    <button
                      type="button"
                      className="soft"
                      onClick={() => {
                        const next = { ...edits };
                        delete next[target.id];
                        commit(next);
                      }}
                    >
                      Вернуть исходный пример
                    </button>
                  )}
                </>
              )
            )}
            <div className="row">
              <button type="button" onClick={() => modal.current?.close()}>
                Отмена
              </button>
              <button className="primary">
                {deleting ? "Удалить" : "Сохранить"}
              </button>
            </div>
          </form>
        )}
      </dialog>
      <aside>
        {logo}
        <p>ФРАНЦУЗСКИЙ</p>
        {nav.map(([p, n, Icon]) => (
          <button
            key={p}
            className={
              page === p ||
              (p === "library" && ["deck", "play", "done"].includes(page))
                ? "active"
                : ""
            }
            onClick={() => navigate(p)}
          >
            <Icon />
            {n}
            {p === "review" && !!total.due && <b>{total.due}</b>}
          </button>
        ))}
        <div className="spacer" />
        <button onClick={() => pref({ theme: !prefs.theme })}>
          {prefs.theme ? <Sun /> : <Moon />}
          {prefs.theme ? "Светлая" : "Тёмная"} тема
        </button>
        <div className="foot">
          <i />
          Локальный словарь
          <br />
          {sets.length} тем · {all.length} карточек
        </div>
      </aside>
      <main>
        <div className="wrap">
          {error && (
            <button className="alert" onClick={() => E("")}>
              {error}
              <X />
            </button>
          )}
          {(page === "library" || scope > 0) && (
            <>
              <header>
                <h1>{nav.find((n) => n[0] === page)?.[1]}</h1>
                {bar}
              </header>
              {page === "library" && sets.length > 0 && !query && (
                <section className="hero">
                  <div>
                    <p>
                      {ds.seen ? "ПРОДОЛЖИТЬ ОБУЧЕНИЕ" : "ПЕРВАЯ ТРЕНИРОВКА"}
                    </p>
                    <h2>{deck.name}</h2>
                    <span>
                      {words.length} карточек · {ds.seen} пройдено
                    </span>
                    <button className="primary" onClick={() => open(deck)}>
                      {ds.seen ? "Продолжить" : "Начать учить"}
                      <ArrowRight />
                    </button>
                  </div>
                  <img src="./bike.png" />
                </section>
              )}
              <header>
                <h3>
                  {query
                    ? "Результаты поиска"
                    : scope > 0
                      ? "Выберите тему"
                      : "Все темы"}{" "}
                  <small>{group.length}</small>
                </h3>
                <span>{scope === 1 ? "Интервалы FSRS" : "RU  ⇄  FR"}</span>
              </header>
              {!group.length && (
                <section>
                  {query
                    ? "Попробуйте другой запрос."
                    : scope === 1
                      ? "Пока нет слов к повторению. После тренировки здесь появятся карточки, когда подойдёт их срок."
                      : "Здесь пока нет карточек."}
                </section>
              )}
              <div className="gridlist">
                {group.map((d) => {
                  const s = summary(d.words);
                  return (
                    <button
                      className="tile"
                      key={d.code}
                      onClick={() => {
                        open(d, scope > 0 ? scope : query ? 0 : 5);
                        if (query && !norm(d.name).includes(norm(query)))
                          search(query);
                      }}
                    >
                      <div className="row">
                        <i>
                          <img
                            width={28}
                            src={
                              "./art/" +
                              (symbols[+d.code - 1] || "📚")
                                .codePointAt(0)!
                                .toString(16) +
                              ".svg"
                            }
                          />
                        </i>
                        <small>{d.code}</small>
                      </div>
                      <b>{d.name}</b>
                      <span>
                        {scope > 0
                          ? d.words.filter((x) => test(x, scope)).length +
                            " в подборке"
                          : s.seen + " из " + d.words.length + " пройдено"}
                      </span>
                      <progress value={s.seen} max={d.words.length} />
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {page === "stats" && (
            <>
              <h1>Статистика</h1>
              <div className="stats">
                {stat(total.seen, "Пройдено")}
                {stat(total.n, "Ответов")}
                {stat(total.acc, "Точность")}
                {stat(total.due, "К повторению")}
              </div>
              <section>
                <div className="line">
                  <b>Тема</b>
                  <span>Пройдено</span>
                  <span>Верно</span>
                  <span>Точность</span>
                </div>
                {sets.map((d) => {
                  const s = summary(d.words);
                  return (
                    <button
                      key={d.code}
                      className="line"
                      onClick={() => open(d)}
                    >
                      <b>{d.name}</b>
                      <span>
                        {s.seen} / {d.words.length}
                      </span>
                      <span>
                        {s.g} / {s.n}
                      </span>
                      <span>{s.acc}</span>
                    </button>
                  );
                })}
              </section>
            </>
          )}
          {page === "settings" && (
            <>
              <h1>Настройки</h1>
              {Object.values(edits).includes("deleted") && (
                <button
                  className="soft"
                  onClick={() => {
                    setDeleting(false);
                    commit(
                      Object.fromEntries(
                        Object.entries(edits).filter(
                          ([, v]) => v !== "deleted",
                        ),
                      ),
                    );
                  }}
                >
                  Восстановить все удалённые темы и слова
                </button>
              )}
              <section>
                <h3>Тренировка</h3>
                {check("theme", "Тёмная тема")}
                {check("pics", "Показывать картинки")}
                {check("ipa", "Показывать транскрипцию")}
                {check("shuffle", "Перемешивать слова")}
                <button
                  className="soft"
                  onClick={() =>
                    speak({
                      ...lib.sets[0].words[0],
                      id: "preview",
                      fr: "Bonjour ! Comment ça va ?",
                      example: "",
                    })
                  }
                >
                  {sound("preview")}
                  {busy ? "Подготовка…" : "Проверить французский голос"}
                </button>
              </section>
              <section>
                <h3>Словари</h3>
                <span>{lib.folder}</span>
                <p>
                  Файлы 01_название.txt в UTF-8. После правок перечитайте папку.
                  Номер темы и французская часть связывают карточку с
                  прогрессом.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        if (await api.choose()) location.reload();
                      } catch (e) {
                        E(String(e));
                      }
                    }}
                  >
                    <FolderOpen />
                    Выбрать папку
                  </button>
                  <button className="soft" onClick={() => location.reload()}>
                    <RefreshCw />
                    Перечитать
                  </button>
                  <button
                    className="soft"
                    onClick={async () => {
                      await api.reset();
                      location.reload();
                    }}
                  >
                    Встроенные наборы
                  </button>
                </div>
              </section>
              <small>
                Motif · FSRS · Piper / SIWIS French Speech Synthesis Database,
                CC BY 4.0 · Twemoji © Twitter и соавторы, CC BY 4.0 ·
                creativecommons.org/licenses/by/4.0/
              </small>
            </>
          )}
          {["deck", "play", "done"].includes(page) && (
            <button
              className="back"
              onClick={() => navigate(page === "deck" ? "library" : "deck")}
            >
              <ArrowLeft />
              {page === "deck" ? "Все темы" : deck.name}
            </button>
          )}
          {page === "deck" && (
            <>
              <header>
                <h1>{deck.name}</h1>
                <button
                  className="icon remove"
                  title="Удалить тему"
                  onClick={() => manage(deck, true)}
                >
                  <Trash2 />
                </button>
              </header>
              <div className="deck-meter">
                <progress
                  className="deck-progress"
                  aria-label="Прогресс темы"
                  value={ds.seen}
                  max={words.length}
                />
                <small>
                  Пройдено {ds.seen} из {words.length}
                </small>
              </div>
              <section>
                <div className="modes">
                  {modes.map((n, i) => {
                    const Icon = icons[i];
                    return (
                      <button
                        key={n}
                        disabled={i === 4 && !hasArticles}
                        className={mode === i ? "active" : ""}
                        onClick={() => M(i)}
                      >
                        <Icon />
                        {n}
                      </button>
                    );
                  })}
                </div>
                <div className="config">
                  <select value={filter} onChange={(e) => F(+e.target.value)}>
                    {filters.map((n, i) => (
                      <option value={i} key={n}>
                        {n} · {pool.filter((x) => test(x, i)).length}
                      </option>
                    ))}
                  </select>
                  {mode < 3 ? (
                    <button
                      className="soft"
                      onClick={() => pref({ rev: !prefs.rev })}
                    >
                      <ArrowLeftRight />
                      {rev ? "FR → RU" : "RU → FR"}
                    </button>
                  ) : (
                    <span>
                      {mode === 3 ? "На слух → перевод" : "le · la · l’ · les"}
                    </span>
                  )}
                  <select
                    value={prefs.size}
                    onChange={(e) => pref({ size: +e.target.value })}
                  >
                    {[5, 10, 15, 30, 99999].map((x) => (
                      <option key={x} value={x}>
                        {x === 99999 ? "Весь набор" : x + " слов"}
                      </option>
                    ))}
                  </select>
                  <button
                    title="Перемешивать"
                    className={"icon " + (prefs.shuffle ? "active" : "")}
                    onClick={() => pref({ shuffle: !prefs.shuffle })}
                  >
                    <Shuffle />
                  </button>
                  <button
                    className="primary"
                    disabled={
                      !chosen.length ||
                      ((mode === 1 || mode === 3) && words.length < 4)
                    }
                    onClick={() => start()}
                  >
                    Начать · {Math.min(chosen.length, prefs.size)}
                    <ArrowRight />
                  </button>
                </div>
                {!chosen.length && (
                  <p>
                    Для этого режима и фильтра нет карточек. Смените режим или
                    подборку.
                  </p>
                )}
                {mode === 2 && (
                  <small>
                    Сохраняйте артикли и акценты. Для пар через / достаточно
                    одной формы.
                  </small>
                )}
              </section>
              <header>
                <h3>
                  {filters[filter]} · {chosen.filter(find).length}
                </h3>
                {bar}
              </header>
              <section className="list">
                {chosen.filter(find).map((x) => (
                  <div
                    key={x.id}
                    className="word"
                    onClick={(event) => {
                      if (
                        event.target instanceof Element &&
                        !event.target.closest("button, details")
                      )
                        start([x]);
                    }}
                  >
                    <span className="word-status">
                      {state(x).card?.state === State.Review ? (
                        <CircleCheck aria-label="Изучено" className="learned" />
                      ) : state(x).count ? (
                        <CircleDashed aria-label="В процессе" />
                      ) : (
                        <Circle aria-label="Новое" className="new-word" />
                      )}
                    </span>
                    <div>
                      <button className="open-word" onClick={() => start([x])}>
                        {x.ru}
                      </button>
                    </div>
                    <div className="word-fr">{french(x)}</div>
                    <button
                      className="icon remove"
                      title="Удалить слово"
                      onClick={() => manage(x, true)}
                    >
                      <Trash2 />
                    </button>
                    {vol(x)}
                    {flag(x, "star")}
                    {flag(x, "hard")}
                    {x.usage ? (
                      <details>
                        <summary>Пример</summary>
                        {usage(x)}
                      </details>
                    ) : (
                      usage(x)
                    )}
                  </div>
                ))}
              </section>
            </>
          )}
          {onPlay && w && (
            <div className="study">
              <header>
                <h3>{modes[mode]}</h3>
                <b>
                  {index + 1} / {queue.length}
                </b>
                <span>Верно · {score}</span>
              </header>
              <progress value={index + 1} max={queue.length} />
              <section className="stage" key={w.id}>
                <div className="row">
                  <div className="flex">
                    {flag(w, "star")}
                    {flag(w, "hard")}
                  </div>
                  <div className="flex">
                    {custom && (
                      <button
                        className="icon"
                        title="Вернуть исходную картинку"
                        onClick={() => picture("clear")}
                      >
                        <X />
                      </button>
                    )}
                    <button
                      title="Добавить свою картинку"
                      className="icon"
                      onClick={() => picture("set")}
                    >
                      <ImagePlus />
                    </button>
                    {(rev || show || result !== null) && vol(w)}
                    {(result !== null ||
                      (mode === 0
                        ? show !== rev
                        : mode !== 3 && mode !== 4 && rev)) &&
                      copy(w.fr, "Копировать слово")}
                  </div>
                </div>
                <div
                  className={mode === 0 ? "face flip" : "face"}
                  key={String(show)}
                  onClick={() => {
                    if (!mode) R(!show);
                  }}
                >
                  {prefs.pics && url && (mode === 0 || result !== null) && (
                    <img src={url} />
                  )}
                  {mode === 3 && result === null ? (
                    <button className="listen" onClick={() => speak(w)}>
                      {busy === w.id ? sound(w.id) : <Headphones />}
                      {busy === w.id ? "Подготовка…" : "Прослушать ещё раз"}
                    </button>
                  ) : (
                    <h2>
                      {mode === 4
                        ? "… " + clean(w.fr).replace(/^(le |la |les |l')/, "")
                        : show !== rev
                          ? french(w)
                          : w.ru}
                    </h2>
                  )}
                  {rev &&
                    !show &&
                    result === null &&
                    mode !== 3 &&
                    w.example && <small>{w.example}</small>}
                  {mode === 0 && show && usage(w)}
                  {mode === 0 && (
                    <small>
                      Нажмите на карточку или пробел, чтобы перевернуть
                    </small>
                  )}
                </div>
              </section>
              {mode === 0 ? (
                show ? (
                  <div className="grades">
                    {labels.map((s, i) => (
                      <button
                        key={s}
                        onClick={() => {
                          rate((i + 1) as Grade);
                          next();
                        }}
                      >
                        {i + 1} · {s}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="reveal">
                    {index > 0 && (
                      <button
                        className="previous"
                        title="Отменить последнюю оценку (Backspace или ←)"
                        aria-keyshortcuts="Backspace ArrowLeft"
                        onClick={previous}
                      >
                        <ArrowLeft />
                        Вернуться назад
                      </button>
                    )}
                    <button className="primary" onClick={() => R(true)}>
                      Показать ответ
                      <ArrowRight />
                    </button>
                  </div>
                )
              ) : mode === 2 ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (result === null) submit(value);
                    else next();
                  }}
                >
                  <div className="flex gap-2">
                    <input
                      ref={input}
                      autoFocus
                      spellCheck={false}
                      readOnly={result !== null}
                      placeholder={rev ? "Ответ по-русски" : "Votre réponse…"}
                      value={value}
                      onChange={(e) => V(e.target.value)}
                    />
                    {result === null && (
                      <button className="primary">Проверить</button>
                    )}
                  </div>
                  {!rev && result === null && (
                    <div className="letters">
                      {[..."àâæçéèêëîïôœùûüÿ'"].map((c) => (
                        <button
                          type="button"
                          key={c}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            const el = input.current!;
                            el.setRangeText(
                              c,
                              el.selectionStart!,
                              el.selectionEnd!,
                              "end",
                            );
                            V(el.value);
                            el.focus();
                          }}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                </form>
              ) : (
                <div className="choices">
                  {options.map((o, i) => (
                    <button
                      key={o}
                      disabled={result !== null}
                      className={
                        result === null
                          ? ""
                          : o === answer(w)
                            ? "yes"
                            : o === value
                              ? "no"
                              : ""
                      }
                      onClick={() => submit(o)}
                    >
                      <small>{i + 1}</small>
                      {o}
                    </button>
                  ))}
                </div>
              )}
              {result !== null && (
                <section className={"feedback " + (result ? "yes" : "no")}>
                  <div>
                    <b>{result ? "Верно!" : "Правильный ответ"}</b>
                    <div>
                      {french(w)} — {w.ru}
                    </div>
                    {usage(w)}
                  </div>
                  <button className="primary" onClick={next}>
                    Дальше
                    <ArrowRight />
                  </button>
                </section>
              )}
              <footer className="study-footer">
                <small className="shortcuts">
                  <span>
                    <kbd>Esc</kbd>выйти
                  </span>
                  {mode === 0 && index > 0 && (
                    <span>
                      <kbd>Backspace</kbd>назад
                    </span>
                  )}
                  {mode === 2 ? (
                    <span>
                      <kbd>Enter</kbd>проверить или продолжить
                    </span>
                  ) : (
                    <span>
                      <kbd>1–4</kbd>выбрать ответ
                    </span>
                  )}
                  {mode !== 2 && (rev || show || result !== null) && (
                    <span>
                      <kbd>S</kbd>звук
                    </span>
                  )}
                  {canPlayExample && (
                    <span>
                      <kbd>Shift + S</kbd>пример
                    </span>
                  )}
                </small>
              </footer>
            </div>
          )}
          {page === "done" && (
            <section className="done">
              <Check size={52} />
              <h1>Тренировка завершена</h1>
              <h2>
                {score} из {queue.length} верно
              </h2>
              <p>Следующее повторение рассчитано по FSRS.</p>
              <div className="flex justify-center gap-3">
                <button className="soft" onClick={() => navigate("deck")}>
                  К теме
                </button>
                <button
                  className="primary"
                  onClick={() =>
                    start(
                      queue.filter((x) => state(x).wrong).length
                        ? queue.filter((x) => state(x).wrong)
                        : queue,
                    )
                  }
                >
                  {score < queue.length ? "Разобрать ошибки" : "Ещё раз"}
                </button>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
api
  .load()
  .then((lib) => root.render(<App lib={lib} />))
  .catch((e) =>
    root.render(<div>Не удалось открыть словари. {String(e)}</div>),
  );
