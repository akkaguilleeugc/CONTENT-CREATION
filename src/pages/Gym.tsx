/* Gym: train with the target for today and a rest timer, see your progress, and log weight,
   water and sleep. Shared with KROO on the computer through the account. */
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  MoreHorizontal,
  Plus,
  Scale,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BarChart,
  LineChart,
  ProgressRing,
  Sparkline,
} from "@/components/charts";
import { EmptyState, Menu, Modal } from "@/components/overlay";
import {
  Button,
  Field,
  Input,
  PageHeader,
  Select,
  Tabs,
} from "@/components/ui";
import { startRest } from "@/features/restTimer";
import { celebrate } from "@/lib/celebrate";
import {
  CATALOG,
  MUSCLES,
  averageOf,
  bodySeries,
  bodyValue,
  catalogById,
  doneSets,
  entryName,
  entryText,
  exerciseHistory,
  exerciseSummaries,
  fmtBigKg,
  fmtKg,
  fmtNum,
  fmtSecs,
  fmtSet,
  gymHabit,
  gymSettings,
  keyOf,
  measureOf,
  muscleLabel,
  nameOf,
  nextTarget,
  norm,
  records,
  stalled,
  volumeOf,
  weekStreak,
  fmtL,
  setsLabel,
  weekly,
  weightSummary,
  type Measure,
  type Muscle,
  type Target,
} from "@/lib/gym";
import {
  addExercise,
  addWater,
  finishSession,
  moveEntry,
  openSession,
  removeEntry,
  removeWorkout,
  resolveExercise,
  setBody,
  setEntrySets,
  startSession,
} from "@/lib/gymActions";
import { $t } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { Workout, WorkoutEntry, WorkoutSet } from "@/lib/types";
import { confirmDialog, toast } from "@/lib/ui";
import { cn, fmtDate, relativeDay, todayStr } from "@/lib/utils";
import "@/styles/gym.css";

type Tab = "train" | "progress" | "body";

export default function Gym() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "train";
  const workouts = useStore((s) => s.workouts);
  const open = openSession(workouts);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <div className="page gym">
      <PageHeader
        title={$t("Gym")}
        sub={
          <>
            {$t(
              "Train with a target for every set, watch your strength climb and keep an eye on your body.",
            )}{" "}
            <span className="accent-script">{$t("one more rep")}</span>
          </>
        }
        actions={
          <>
            <Button
              variant="ghost"
              iconOnly
              icon={<Settings2 />}
              onClick={() => setSettingsOpen(true)}
              aria-label={$t("Gym settings")}
            />
            {tab === "train" && !open && (
              <Button
                variant="lime"
                icon={<Dumbbell />}
                onClick={() => startSession()}
              >
                {$t("Start workout")}
              </Button>
            )}
          </>
        }
      />
      <Tabs
        value={tab}
        onChange={(t) => setParams({ tab: t })}
        tabs={[
          {
            value: "train",
            label: $t("Train"),
            icon: <Dumbbell />,
            count: open ? "●" : undefined,
          },
          { value: "progress", label: $t("Progress"), icon: <TrendingUp /> },
          { value: "body", label: $t("Body"), icon: <Scale /> },
        ]}
      />
      <div style={{ marginTop: 18 }} key={tab} className="page-enter">
        {tab === "train" && <Train />}
        {tab === "progress" && <Progress />}
        {tab === "body" && <Body />}
      </div>
      <GymSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

/* ═══════════════ Train ═══════════════ */
function Train() {
  const workouts = useStore((s) => s.workouts);
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const open = openSession(workouts);
  const today = todayStr();
  const week = useMemo(
    () => weekly(workouts, 1, weekStartsOn)[0]!,
    [workouts, weekStartsOn],
  );
  const streak = useMemo(
    () => weekStreak(workouts, weekStartsOn),
    [workouts, weekStartsOn],
  );
  const stuck = useMemo(() => stalled(workouts, today), [workouts, today]);
  const past = useMemo(
    () =>
      [...workouts]
        .filter(
          (w) =>
            w.id !== open?.id && w.entries.some((e) => doneSets(e.sets).length),
        )
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            (b.startedAt ?? 0) - (a.startedAt ?? 0),
        )
        .slice(0, 12),
    [workouts, open?.id],
  );
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <div className="gym-grid">
      <div className="gym-kpis">
        <Kpi
          icon={<Dumbbell />}
          label={$t("Sessions this week")}
          value={String(week.sessions)}
          sub={week.days === 1 ? $t("1 day") : $t("{n} days", { n: week.days })}
        />
        <Kpi
          icon={<Activity />}
          label={$t("Lifted this week")}
          value={fmtBigKg(week.kg)}
          sub={setsLabel(week.sets)}
        />
        <Kpi
          icon={<Flame />}
          label={$t("Week streak")}
          value={String(streak)}
          sub={
            streak ? $t("Keep it going") : $t("Train this week to start one")
          }
          lime={streak >= 2}
        />
      </div>

      {open ? (
        <SessionCard workout={open} live />
      ) : (
        <section className="panel gym-start">
          <div className="gym-start__text">
            <h3>{$t("Ready when you are")}</h3>
            <p className="subtle">
              {$t(
                "Start a workout and KROOPY suggests the weight and reps for every exercise from your last sessions. Tick a set and the rest timer starts.",
              )}
            </p>
          </div>
          <Button
            variant="lime"
            size="lg"
            icon={<Dumbbell />}
            onClick={() => startSession()}
          >
            {$t("Start workout")}
          </Button>
        </section>
      )}

      {stuck.length > 0 && (
        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title">{$t("Stuck lately")}</h3>
          </div>
          <div className="panel__body col gap-12">
            {stuck.slice(0, 3).map((s) => (
              <div key={s.key} className="gym-stuck">
                <TrendingUp />
                <div className="grow">
                  <b>{s.name}</b>
                  <p className="subtle">
                    {$t(
                      "No new best in {n} weeks (best: {set}). Try a lighter week at 90 % and build back up, or change the rep range.",
                      { n: s.weeks, set: fmtSet(s.best) },
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel__head">
          <h3 className="panel__title">
            {$t("Recent sessions")} <span className="count">{past.length}</span>
          </h3>
        </div>
        <div className="panel__body">
          {past.length === 0 ? (
            <EmptyState
              compact
              icon={<Dumbbell />}
              title={$t("No sessions yet")}
              text={$t(
                "Your workouts appear here, also the ones you tell KROO on your computer.",
              )}
            />
          ) : (
            <ul className="gym-sessions">
              {past.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    className="gym-session"
                    onClick={() => setEditing(w.id)}
                  >
                    <span className="gym-session__day">
                      <b>{relativeDay(w.date)}</b>
                      <span>{fmtDate(w.date, "d MMM")}</span>
                    </span>
                    <span className="gym-session__body">
                      <span className="gym-session__list">
                        {w.entries.map((e) => entryName(e)).join(" · ")}
                      </span>
                      <span className="subtle">
                        {setsLabel(
                          w.entries.reduce(
                            (a, e) => a + doneSets(e.sets).length,
                            0,
                          ),
                        )}
                        {" · "}
                        {fmtBigKg(
                          w.entries.reduce((a, e) => a + volumeOf(e.sets), 0),
                        )}
                        {w.startedAt &&
                        w.endedAt &&
                        w.endedAt - w.startedAt > 60000
                          ? ` · ${Math.round((w.endedAt - w.startedAt) / 60000)} min`
                          : ""}
                      </span>
                    </span>
                    <ChevronRight />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={$t("Session")}
        size="lg"
      >
        {editing && workouts.find((w) => w.id === editing) && (
          <SessionCard
            workout={workouts.find((w) => w.id === editing)!}
            onDeleted={() => setEditing(null)}
          />
        )}
      </Modal>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  sub,
  lime,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  lime?: boolean;
}) {
  return (
    <div className={cn("panel gym-kpi", lime && "gym-kpi--lime")}>
      <span className="gym-kpi__icon">{icon}</span>
      <span className="gym-kpi__value">{value}</span>
      <span className="gym-kpi__label">{label}</span>
      {sub && <span className="gym-kpi__sub">{sub}</span>}
    </div>
  );
}

/* ── a session (live or past) ── */
function SessionCard({
  workout,
  live,
  onDeleted,
}: {
  workout: Workout;
  live?: boolean;
  onDeleted?: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [live]);
  // Keep the screen on during a live session.
  useEffect(() => {
    if (!live) return;
    let lock: WakeLockSentinel | null = null;
    const ask = () =>
      navigator.wakeLock
        ?.request("screen")
        .then((l) => (lock = l))
        .catch(() => undefined);
    void ask();
    const vis = () => document.visibilityState === "visible" && void ask();
    document.addEventListener("visibilitychange", vis);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      void lock?.release().catch(() => undefined);
    };
  }, [live]);
  const workouts = useStore((s) => s.workouts);
  const elapsed =
    live && workout.startedAt ? Math.max(0, now - workout.startedAt) : 0;
  const done = workout.entries.reduce((a, e) => a + doneSets(e.sets).length, 0);

  const finish = async () => {
    const pending = workout.entries.reduce(
      (a, e) => a + e.sets.filter((s) => s.done === false).length,
      0,
    );
    if (
      pending &&
      !(await confirmDialog({
        title: $t("Finish the workout?"),
        description: $t(
          "{n} planned sets were not ticked and won’t be saved.",
          { n: pending },
        ),
        confirmLabel: $t("Finish"),
      }))
    )
      return;
    const r = finishSession(workout.id);
    if (!r) {
      toast($t("Workout discarded"), {
        tone: "info",
        description: $t("No set was ticked."),
      });
      return;
    }
    celebrate("habit");
    const parts = [setsLabel(r.sets), fmtBigKg(r.volume), `${r.minutes} min`];
    toast(
      r.records.length
        ? $t("Workout done · {n} new records", { n: r.records.length })
        : $t("Workout done"),
      {
        tone: "success",
        description: [
          parts.join(" · "),
          r.records.length
            ? r.records.map((x) => `${x.name}: ${fmtSet(x.set)}`).join(", ")
            : "",
          r.habit ? $t("«{h}» ticked for today.", { h: r.habit }) : "",
        ]
          .filter(Boolean)
          .join(" — "),
      },
    );
  };

  return (
    <section className={cn("panel gym-live", live && "gym-live--on")}>
      <div className="panel__head">
        <h3 className="panel__title">
          {live
            ? $t("Workout in progress")
            : `${relativeDay(workout.date)} · ${fmtDate(workout.date, "d MMM")}`}
          {live && (
            <span className="gym-live__clock">{fmtSecs(elapsed / 1000)}</span>
          )}
        </h3>
        <div className="row">
          {live ? (
            <Button
              variant="lime"
              size="sm"
              icon={<Check />}
              onClick={finish}
              disabled={!done && !workout.entries.length}
            >
              {$t("Finish")}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash2 />}
              onClick={async () => {
                if (
                  await confirmDialog({
                    title: $t("Delete this session?"),
                    tone: "danger",
                    confirmLabel: $t("Delete"),
                  })
                ) {
                  removeWorkout(workout.id);
                  onDeleted?.();
                }
              }}
            >
              {$t("Delete")}
            </Button>
          )}
        </div>
      </div>
      <div className="panel__body col gap-12">
        {workout.entries.length === 0 && (
          <p className="subtle">{$t("Add your first exercise.")}</p>
        )}
        {workout.entries.map((e, i) => (
          <EntryEditor
            key={`${i}-${keyOf(e)}`}
            workout={workout}
            index={i}
            entry={e}
            live={!!live}
            all={workouts}
          />
        ))}
        <Button
          variant="default"
          icon={<Plus />}
          onClick={() => setPicking(true)}
          className="gym-add"
        >
          {$t("Add exercise")}
        </Button>
      </div>
      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(ex) => {
          setPicking(false);
          const target = nextTarget(
            workouts.filter((w) => w.id !== workout.id),
            keyOf(ex),
          );
          addExercise(workout.id, ex, plannedFrom(target, measureOfKey(ex)));
        }}
      />
    </section>
  );
}

const measureOfKey = (
  ex: Pick<WorkoutEntry, "exercise" | "exerciseId">,
): Measure => catalogById(ex.exerciseId)?.measure ?? "kg";

function plannedFrom(t: Target, m: Measure): WorkoutSet[] {
  const n = t.sets || 3;
  if (m === "time")
    return Array.from({ length: n }, () => ({
      reps: 0,
      kg: 0,
      secs: t.secs ?? 30,
      done: false,
    }));
  return Array.from({ length: n }, () => ({
    reps: t.reps ?? 8,
    kg: m === "kg" ? (t.kg ?? 0) : 0,
    done: false,
  }));
}

function EntryEditor({
  workout,
  index,
  entry,
  live,
  all,
}: {
  workout: Workout;
  index: number;
  entry: WorkoutEntry;
  live: boolean;
  all: Workout[];
}) {
  const restSec = useStore((s) => gymSettings(s.settings).restSec);
  const key = keyOf(entry);
  const others = useMemo(
    () => all.filter((w) => w.id !== workout.id),
    [all, workout.id],
  );
  const target = useMemo(() => nextTarget(others, key), [others, key]);
  const last = useMemo(() => exerciseHistory(others, key).pop(), [others, key]);
  const m: Measure = entry.sets.some((s) => (s.secs ?? 0) > 0 && !s.reps)
    ? "time"
    : measureOf(entry) === "kg" ||
        catalogById(entry.exerciseId)?.measure === "kg"
      ? "kg"
      : "reps";
  const sets = entry.sets;
  const save = (next: WorkoutSet[]) => setEntrySets(workout.id, index, next);
  const patch = (i: number, p: Partial<WorkoutSet>) =>
    save(sets.map((s, j) => (j === i ? { ...s, ...p } : s)));

  const toggle = (i: number) => {
    const s = sets[i]!;
    const nowDone = s.done === false;
    patch(i, { done: nowDone ? undefined : false });
    if (nowDone && live) {
      startRest(restSec);
      if (i === sets.length - 1) navigator.vibrate?.(10);
    }
  };

  return (
    <div className="gym-entry">
      <div className="gym-entry__head">
        <div className="grow">
          <b className="gym-entry__name">{entryName(entry)}</b>
          {entry.exerciseId && (
            <span className="gym-entry__muscle">
              {muscleLabel(catalogById(entry.exerciseId)!.muscle)}
            </span>
          )}
        </div>
        <Menu
          trigger={(p) => (
            <Button
              {...p}
              variant="ghost"
              size="sm"
              iconOnly
              icon={<MoreHorizontal />}
              aria-label={$t("Exercise options")}
            />
          )}
          items={[
            {
              label: $t("Use last time"),
              icon: <Sparkles />,
              hidden: !last,
              onSelect: () =>
                last &&
                save(
                  last.sets.map((s) => ({
                    ...s,
                    done: live ? false : undefined,
                  })),
                ),
            },
            {
              label: $t("Move up"),
              icon: <ArrowUp />,
              hidden: index === 0,
              onSelect: () => moveEntry(workout.id, index, -1),
            },
            {
              label: $t("Move down"),
              icon: <ArrowDown />,
              hidden: index === workout.entries.length - 1,
              onSelect: () => moveEntry(workout.id, index, 1),
            },
            {
              label: $t("Remove exercise"),
              icon: <Trash2 />,
              danger: true,
              onSelect: () => removeEntry(workout.id, index),
            },
          ]}
        />
      </div>
      {live && (
        <p className={cn("gym-target", `gym-target--${target.kind}`)}>
          <TrendingUp />
          <span>
            <b>{targetLine(target)}</b> {target.reason}
          </span>
        </p>
      )}
      <div
        className={cn(
          "gym-sets",
          m === "kg" ? "gym-sets--two" : "gym-sets--one",
        )}
        role="table"
        aria-label={entryName(entry)}
      >
        <div className="gym-sets__row gym-sets__row--head" role="row">
          <span role="columnheader">#</span>
          {m === "kg" && <span role="columnheader">kg</span>}
          <span role="columnheader">
            {m === "time" ? $t("Seconds") : $t("Reps")}
          </span>
          <span role="columnheader" className="sr-only">
            {$t("Done")}
          </span>
        </div>
        {sets.map((s, i) => (
          <div
            key={i}
            className={cn(
              "gym-sets__row",
              s.done !== false && "gym-sets__row--done",
            )}
            role="row"
          >
            <span className="gym-sets__n" role="cell">
              {i + 1}
            </span>
            {m === "kg" && (
              <NumInput
                value={s.kg}
                step={0.5}
                onChange={(v) => patch(i, { kg: v })}
                label={$t("Weight of set {n}", { n: i + 1 })}
              />
            )}
            {m === "time" ? (
              <NumInput
                value={s.secs ?? 0}
                step={5}
                onChange={(v) => patch(i, { secs: v })}
                label={$t("Seconds of set {n}", { n: i + 1 })}
              />
            ) : (
              <NumInput
                value={s.reps}
                step={1}
                onChange={(v) => patch(i, { reps: Math.round(v) })}
                label={$t("Reps of set {n}", { n: i + 1 })}
              />
            )}
            <span role="cell" className="gym-sets__act">
              <button
                type="button"
                className={cn("gym-check", s.done !== false && "gym-check--on")}
                onClick={() => toggle(i)}
                aria-pressed={s.done !== false}
                aria-label={
                  s.done !== false
                    ? $t("Set {n} done", { n: i + 1 })
                    : $t("Mark set {n} as done", { n: i + 1 })
                }
              >
                <Check />
              </button>
              <button
                type="button"
                className="gym-x"
                onClick={() => save(sets.filter((_, j) => j !== i))}
                aria-label={$t("Remove set {n}", { n: i + 1 })}
              >
                <X />
              </button>
            </span>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="gym-addset"
        onClick={() => {
          const prev = sets[sets.length - 1];
          save([
            ...sets,
            prev
              ? {
                  reps: prev.reps,
                  kg: prev.kg,
                  ...(prev.secs ? { secs: prev.secs } : {}),
                  done: live ? false : undefined,
                }
              : { reps: 8, kg: 0, done: live ? false : undefined },
          ]);
        }}
      >
        <Plus /> {$t("Add set")}
      </button>
    </div>
  );
}

function targetLine(t: Target) {
  if (t.secs) return `${t.sets} × ${fmtSecs(t.secs)}`;
  if (t.kg) return `${t.sets} × ${t.reps} · ${fmtKg(t.kg)}`;
  return `${t.sets} × ${t.reps}`;
}

function NumInput({
  value,
  step,
  onChange,
  label,
}: {
  value: number;
  step: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const [text, setText] = useState(value ? fmtNum(value) : "");
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value ? fmtNum(value) : "");
  }, [value]);
  return (
    <span role="cell" className="gym-num">
      <input
        inputMode="decimal"
        value={text}
        aria-label={label}
        placeholder="0"
        onFocus={(e) => {
          focused.current = true;
          e.target.select();
        }}
        onBlur={() => {
          focused.current = false;
          const v = Number(text.replace(",", "."));
          const clean =
            Number.isFinite(v) && v >= 0
              ? Math.round(v / (step < 1 ? 0.25 : 1)) * (step < 1 ? 0.25 : 1)
              : 0;
          setText(clean ? fmtNum(clean) : "");
          if (clean !== value) onChange(clean);
        }}
        onChange={(e) =>
          setText(e.target.value.replace(/[^\d.,]/g, "").slice(0, 6))
        }
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
    </span>
  );
}

/* ── picking an exercise ── */
function ExercisePicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (ex: Pick<WorkoutEntry, "exercise" | "exerciseId">) => void;
}) {
  const workouts = useStore((s) => s.workouts);
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<Muscle | "all">("all");
  useEffect(() => {
    if (open) {
      setQ("");
      setMuscle("all");
    }
  }, [open]);
  const recent = useMemo(
    () => exerciseSummaries(workouts).slice(0, 8),
    [workouts],
  );
  const n = norm(q);
  const list = CATALOG.filter(
    (c) =>
      (muscle === "all" || c.muscle === muscle) &&
      (!n || [c.es, c.en, c.pt, ...c.aliases].some((x) => norm(x).includes(n))),
  );
  const customs = exerciseSummaries(workouts).filter(
    (s) => !s.exerciseId && (!n || norm(s.name).includes(n)),
  );
  const exact =
    n &&
    (list.some((c) => norm(nameOf(c)) === n) ||
      customs.some((c) => norm(c.name) === n));
  return (
    <Modal open={open} onClose={onClose} title={$t("Add exercise")} size="md">
      <div className="col gap-12">
        <label className="gym-search">
          <Search />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={$t("Search or type a new one…")}
            aria-label={$t("Search exercises")}
            data-autofocus
          />
        </label>
        {!n && recent.length > 0 && (
          <div>
            <p className="eyebrow">{$t("Recent")}</p>
            <div className="gym-chips">
              {recent.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  className="gym-chip"
                  onClick={() =>
                    onPick({ exercise: r.name, exerciseId: r.exerciseId })
                  }
                >
                  {r.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div
          className="gym-chips gym-chips--scroll"
          role="group"
          aria-label={$t("Muscle group")}
        >
          <button
            type="button"
            className={cn("gym-chip", muscle === "all" && "gym-chip--on")}
            onClick={() => setMuscle("all")}
          >
            {$t("All")}
          </button>
          {MUSCLES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={cn("gym-chip", muscle === m.id && "gym-chip--on")}
              onClick={() => setMuscle(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <ul className="gym-picklist">
          {n && !exact && (
            <li>
              <button
                type="button"
                className="gym-pick gym-pick--new"
                onClick={() => onPick(resolveExercise(q))}
              >
                <Plus /> {$t("Add «{name}»", { name: q.trim() })}
              </button>
            </li>
          )}
          {customs.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                className="gym-pick"
                onClick={() => onPick({ exercise: c.name })}
              >
                <span>{c.name}</span>
                <span className="subtle">{$t("Yours")}</span>
              </button>
            </li>
          ))}
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="gym-pick"
                onClick={() =>
                  onPick({ exercise: nameOf(c), exerciseId: c.id })
                }
              >
                <span>{nameOf(c)}</span>
                <span className="subtle">{muscleLabel(c.muscle)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}

/* ═══════════════ Progress ═══════════════ */
function Progress() {
  const workouts = useStore((s) => s.workouts);
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const weeks = useMemo(
    () => weekly(workouts, 12, weekStartsOn),
    [workouts, weekStartsOn],
  );
  const summaries = useMemo(() => exerciseSummaries(workouts), [workouts]);
  const since = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);
  const recs = useMemo(() => records(workouts, since), [workouts, since]);
  const [detail, setDetail] = useState<string | null>(null);
  if (!summaries.length)
    return (
      <div className="panel">
        <EmptyState
          icon={<TrendingUp />}
          title={$t("Nothing to chart yet")}
          text={$t("Log a few sessions and your progress shows up here.")}
        />
      </div>
    );
  return (
    <div className="gym-grid">
      <section className="panel">
        <div className="panel__head">
          <h3 className="panel__title">{$t("Kilos lifted per week")}</h3>
        </div>
        <div className="panel__body">
          <BarChart
            data={weeks.map((w, i) => ({
              label: fmtDate(w.start, "d MMM"),
              value: Math.round(w.kg),
              sub: $t("{n} sessions", { n: w.sessions }),
              color: i === weeks.length - 1 ? "var(--lime)" : undefined,
            }))}
            format={(n) => fmtBigKg(n)}
          />
        </div>
      </section>
      {recs.length > 0 && (
        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title">
              <Trophy /> {$t("Records this month")}{" "}
              <span className="count">{recs.length}</span>
            </h3>
          </div>
          <div className="panel__body">
            <ul className="gym-recs">
              {recs.slice(0, 8).map((r, i) => (
                <li key={i}>
                  <b>{r.name}</b>
                  <span>{fmtSet(r.set)}</span>
                  <span className="subtle">{relativeDay(r.date)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <section className="panel gym-span">
        <div className="panel__head">
          <h3 className="panel__title">
            {$t("Your exercises")}{" "}
            <span className="count">{summaries.length}</span>
          </h3>
        </div>
        <div className="panel__body">
          <ul className="gym-exlist">
            {summaries.map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  className="gym-ex"
                  onClick={() => setDetail(s.key)}
                >
                  <span className="gym-ex__name">
                    <b>{s.name}</b>
                    <span className="subtle">
                      {s.sessions === 1
                        ? $t("1 session")
                        : $t("{n} sessions", { n: s.sessions })}{" "}
                      · {relativeDay(s.last)}
                    </span>
                  </span>
                  {s.points.length > 1 && (
                    <Sparkline
                      values={s.points
                        .slice(-12)
                        .map((p) =>
                          s.measure === "kg" ? p.e1rm : scoreOf(p.best),
                        )}
                    />
                  )}
                  <span className="gym-ex__best">{fmtSet(s.best)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={summaries.find((s) => s.key === detail)?.name ?? ""}
        size="lg"
      >
        {detail && <ExerciseDetail k={detail} />}
      </Modal>
    </div>
  );
}

const scoreOf = (s: WorkoutSet) =>
  (s.secs ?? 0) > 0 && !s.reps ? s.secs! : s.reps;

function ExerciseDetail({ k }: { k: string }) {
  const workouts = useStore((s) => s.workouts);
  const pts = useMemo(() => exerciseHistory(workouts, k), [workouts, k]);
  const target = useMemo(() => nextTarget(workouts, k), [workouts, k]);
  const weighted = pts.some((p) => p.maxKg > 0);
  const recent = pts.slice(-16);
  return (
    <div className="col gap-16">
      <p className={cn("gym-target", `gym-target--${target.kind}`)}>
        <TrendingUp />
        <span>
          <b>
            {$t("Next time")}: {targetLine(target)}.
          </b>{" "}
          {target.reason}
        </span>
      </p>
      {recent.length > 1 && (
        <LineChart
          labels={recent.map((p) => fmtDate(p.date, "d MMM"))}
          series={
            weighted
              ? [
                  {
                    label: $t("Estimated 1RM"),
                    values: recent.map((p) => Math.round(p.e1rm * 10) / 10),
                    color: "var(--lime)",
                  },
                  {
                    label: $t("Heaviest set"),
                    values: recent.map((p) => p.maxKg),
                    color: "var(--royal)",
                  },
                ]
              : [
                  {
                    label: $t("Best set"),
                    values: recent.map((p) => scoreOf(p.best)),
                    color: "var(--lime)",
                  },
                ]
          }
          format={(n) => (weighted ? fmtKg(n) : fmtNum(n))}
          height={200}
        />
      )}
      <ul className="gym-history">
        {[...pts]
          .reverse()
          .slice(0, 20)
          .map((p) => (
            <li key={p.workoutId}>
              <span className="subtle">{fmtDate(p.date, "d MMM yyyy")}</span>
              <span>{entryText({ exercise: "", sets: p.sets })}</span>
              {weighted && (
                <span className="subtle">
                  1RM ≈ {fmtKg(Math.round(p.e1rm * 2) / 2)}
                </span>
              )}
            </li>
          ))}
      </ul>
    </div>
  );
}

/* ═══════════════ Body ═══════════════ */
function Body() {
  const logs = useStore((s) => s.bodyLogs);
  const settings = useStore((s) => s.settings);
  const g = gymSettings(settings);
  const today = todayStr();
  const water = bodyValue(logs, "water", today) ?? 0;
  const sleep = bodyValue(logs, "sleep", today);
  const ws = weightSummary(logs);
  const wSeries = bodySeries(logs, "weight", 90).filter(
    (x) => x.value !== null,
  );
  const waterWeek = bodySeries(logs, "water", 7);
  const sleepSeries = bodySeries(logs, "sleep", 14);
  const sleepAvg = averageOf(sleepSeries.slice(-7));
  const [weight, setWeight] = useState("");
  const sign = (n: number) =>
    `${n > 0 ? "+" : ""}${fmtNum(Math.round(n * 10) / 10)} kg`;

  return (
    <div className="gym-grid">
      <section className="panel gym-span">
        <div className="panel__head">
          <h3 className="panel__title">
            <Scale /> {$t("Weight")}
          </h3>
          {ws && <span className="subtle">{relativeDay(ws.date)}</span>}
        </div>
        <div className="panel__body gym-weight">
          <div className="col gap-12">
            <div className="gym-body__big">
              <b>{ws ? fmtKg(ws.last) : "—"}</b>
              <span className="subtle">
                {ws?.change7 !== undefined &&
                  $t("{d} in 7 days", { d: sign(ws.change7) })}
                {ws?.change30 !== undefined &&
                  ws.change7 !== undefined &&
                  " · "}
                {ws?.change30 !== undefined &&
                  $t("{d} in 30 days", { d: sign(ws.change30) })}
                {g.weightGoal && ws
                  ? ` · ${$t("goal {kg}", { kg: fmtKg(g.weightGoal) })}`
                  : ""}
              </span>
            </div>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const v = Number(weight.replace(",", "."));
                if (!(v >= 25 && v <= 350))
                  return toast($t("That doesn’t look like a weight"), {
                    tone: "error",
                    description: $t("Write it in kilos, for example 72.4."),
                  });
                setBody("weight", v);
                setWeight("");
                toast($t("Weight saved"), { description: fmtKg(v) });
              }}
            >
              <Input
                inputMode="decimal"
                value={weight}
                onChange={(e) =>
                  setWeight(e.target.value.replace(/[^\d.,]/g, "").slice(0, 5))
                }
                placeholder={$t("Today, in kg")}
                aria-label={$t("Today’s weight in kg")}
              />
              <Button type="submit" variant="primary">
                {$t("Save")}
              </Button>
            </form>
          </div>
          {wSeries.length > 1 ? (
            <LineChart
              labels={wSeries.map((p) => fmtDate(p.date, "d MMM"))}
              series={[
                {
                  label: $t("Weight"),
                  values: wSeries.map((p) => p.value!),
                  color: "var(--lime)",
                },
              ]}
              format={(n) => fmtKg(n)}
              height={170}
            />
          ) : (
            <p className="subtle gym-weight__hint">
              {$t(
                "Weigh yourself a few mornings a week, same time and before breakfast: the trend matters more than any single day.",
              )}
            </p>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel__head">
          <h3 className="panel__title">
            <Droplets /> {$t("Water")}
          </h3>
          <span className="subtle">
            {$t("Goal {ml} ml", { ml: g.waterGoal })}
          </span>
        </div>
        <div className="panel__body col gap-12">
          <div className="gym-water">
            <ProgressRing
              value={g.waterGoal ? (water / g.waterGoal) * 100 : 0}
              size={104}
              stroke={9}
              accent={water >= g.waterGoal}
              label={$t("Water today")}
            >
              <b>{fmtL(water)}</b>
            </ProgressRing>
            <div className="gym-water__btns">
              {[250, 500, 750].map((ml) => (
                <Button
                  key={ml}
                  variant="default"
                  size="sm"
                  icon={<Plus />}
                  onClick={() => addWater(ml)}
                >
                  {ml} ml
                </Button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                disabled={!water}
                onClick={() => addWater(-250)}
              >
                −250 ml
              </Button>
            </div>
          </div>
          <BarChart
            height={110}
            data={waterWeek.map((d) => ({
              label: fmtDate(d.date, "EEEEE"),
              value: d.value ?? 0,
              sub: fmtDate(d.date, "d MMM"),
              color: (d.value ?? 0) >= g.waterGoal ? "var(--lime)" : undefined,
            }))}
            format={(n) => fmtL(n)}
          />
        </div>
      </section>

      <section className="panel">
        <div className="panel__head">
          <h3 className="panel__title">
            <Moon /> {$t("Sleep")}
          </h3>
          <span className="subtle">
            {sleepAvg !== undefined
              ? $t("{h} h average this week", {
                  h: fmtNum(Math.round(sleepAvg * 10) / 10),
                })
              : $t("Goal {h} h", { h: g.sleepGoal })}
          </span>
        </div>
        <div className="panel__body col gap-12">
          <div className="gym-sleep">
            <span className="subtle">{$t("Last night")}</span>
            <div className="gym-stepper">
              <button
                type="button"
                onClick={() =>
                  setBody("sleep", Math.max(0, (sleep ?? g.sleepGoal) - 0.5))
                }
                aria-label={$t("Half an hour less")}
              >
                −
              </button>
              <b>{sleep !== undefined ? `${fmtNum(sleep)} h` : "—"}</b>
              <button
                type="button"
                onClick={() =>
                  setBody(
                    "sleep",
                    Math.min(16, (sleep ?? g.sleepGoal - 0.5) + 0.5),
                  )
                }
                aria-label={$t("Half an hour more")}
              >
                +
              </button>
            </div>
          </div>
          <BarChart
            height={110}
            data={sleepSeries.map((d) => ({
              label: fmtDate(d.date, "EEEEE"),
              value: d.value ?? 0,
              sub: fmtDate(d.date, "d MMM"),
              color: (d.value ?? 0) >= g.sleepGoal ? "var(--lime)" : undefined,
            }))}
            format={(n) => `${fmtNum(n)} h`}
          />
        </div>
      </section>
    </div>
  );
}

/* ── settings ── */
function GymSettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const settings = useStore((s) => s.settings);
  const habits = useStore((s) => s.habits);
  const setSettings = useStore((s) => s.setSettings);
  const g = gymSettings(settings);
  const auto = gymHabit(habits, {
    ...settings,
    gym: { ...g, habitId: undefined },
  });
  const set = (p: Partial<typeof g>) => setSettings({ gym: { ...g, ...p } });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={$t("Gym settings")}
      size="sm"
      footer={
        <Button variant="primary" onClick={onClose}>
          {$t("Done")}
        </Button>
      }
    >
      <div className="col gap-16">
        <Field label={$t("Rest between sets")}>
          <Select
            value={String(g.restSec)}
            onChange={(e) => set({ restSec: Number(e.target.value) })}
            options={[45, 60, 90, 120, 150, 180, 240].map((s) => ({
              value: String(s),
              label: fmtSecs(s),
            }))}
          />
        </Field>
        <Field label={$t("Water per day")}>
          <Select
            value={String(g.waterGoal)}
            onChange={(e) => set({ waterGoal: Number(e.target.value) })}
            options={[1500, 2000, 2500, 3000, 3500, 4000].map((ml) => ({
              value: String(ml),
              label: fmtL(ml),
            }))}
          />
        </Field>
        <Field label={$t("Sleep per night")}>
          <Select
            value={String(g.sleepGoal)}
            onChange={(e) => set({ sleepGoal: Number(e.target.value) })}
            options={[6, 6.5, 7, 7.5, 8, 8.5, 9].map((h) => ({
              value: String(h),
              label: `${fmtNum(h)} h`,
            }))}
          />
        </Field>
        <Field label={$t("Goal weight (optional)")}>
          <Input
            inputMode="decimal"
            defaultValue={g.weightGoal ? String(g.weightGoal) : ""}
            placeholder="kg"
            onBlur={(e) => {
              const v = Number(e.target.value.replace(",", "."));
              set({ weightGoal: v >= 25 && v <= 350 ? v : undefined });
            }}
          />
        </Field>
        <Field
          label={$t("Habit ticked when you train")}
          hint={
            auto && !g.habitId
              ? $t("Found automatically: «{h}».", { h: auto.name })
              : undefined
          }
        >
          <Select
            value={g.habitId ?? ""}
            onChange={(e) => set({ habitId: e.target.value || undefined })}
            options={[
              {
                value: "",
                label: $t("Automatic (a habit called gym, training…)"),
              },
              ...habits
                .filter((h) => !h.archived)
                .map((h) => ({ value: h.id, label: h.name })),
            ]}
          />
        </Field>
      </div>
    </Modal>
  );
}
