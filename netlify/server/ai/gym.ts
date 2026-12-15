/* The person's training and body logs, summarised for KROOPY AI (read-only, their own account only).
   Same rules as the Gym page: a set counts when it is done (done !== false) and has reps or seconds;
   estimated 1RM by Epley. Kept separate from src/lib/gym.ts, which depends on the browser. */
import type { DataState } from "../store";

interface Set {
  reps: number;
  kg: number;
  secs?: number;
  done?: boolean;
}
interface Entry {
  exercise: string;
  exerciseId?: string;
  sets: Set[];
}
interface Workout {
  id: string;
  date: string;
  startedAt?: number;
  endedAt?: number;
  entries: Entry[];
  note?: string;
  demo?: boolean;
}
interface BodyLog {
  date: string;
  metric: "weight" | "water" | "sleep";
  value: number;
  demo?: boolean;
}

function rows<T>(state: DataState | null, collection: string): T[] {
  if (!state) return [];
  const out: T[] = [];
  const prefix = `${collection}/`;
  for (const [k, r] of Object.entries(state.rows))
    if (
      k.startsWith(prefix) &&
      !r.x &&
      r.d &&
      typeof r.d === "object" &&
      !(r.d as { demo?: boolean }).demo
    )
      out.push(r.d as T);
  return out;
}

const done = (sets: Set[] = []) =>
  sets.filter(
    (s) => s && s.done !== false && (Number(s.reps) > 0 || Number(s.secs) > 0),
  );
const e1rm = (s: Set) =>
  s.kg <= 0 || s.reps <= 0 ? 0 : s.reps === 1 ? s.kg : s.kg * (1 + s.reps / 30);
const volume = (sets: Set[]) =>
  done(sets).reduce((a, s) => a + s.reps * Math.max(0, s.kg), 0);
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const keyOf = (e: Entry) =>
  e.exerciseId ? `id:${e.exerciseId}` : `n:${norm(e.exercise)}`;
const setText = (s: Set) =>
  Number(s.secs) > 0 && !s.reps
    ? `${s.secs}s`
    : s.kg > 0
      ? `${s.reps}×${s.kg}kg`
      : `${s.reps} reps`;
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const round1 = (n: number) => Math.round(n * 10) / 10;

const workoutsOf = (state: DataState | null) =>
  rows<Workout>(state, "workouts")
    .filter(
      (w) =>
        typeof w.date === "string" &&
        Array.isArray(w.entries) &&
        w.entries.some((e) => done(e.sets).length),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || (a.startedAt ?? 0) - (b.startedAt ?? 0),
    );

/** One line for the workspace summary: how training is going, no body data (that is only fetched on request). */
export function gymLine(state: DataState | null, today: string): string | null {
  const ws = workoutsOf(state);
  if (!ws.length) return null;
  const last = ws[ws.length - 1]!;
  const week = ws.filter((w) => w.date > addDays(today, -7)).length;
  const month = ws.filter((w) => w.date > addDays(today, -30)).length;
  const names = last.entries
    .filter((e) => done(e.sets).length)
    .map((e) => e.exercise.slice(0, 30));
  return `Training (KROOPY Gym): ${week} sessions in the last 7 days, ${month} in 30 days. Last workout ${last.date}: ${names.slice(0, 6).join(", ")}${names.length > 6 ? "…" : ""}. Use get_gym for details, body weight, water and sleep.`;
}

/** Everything get_gym returns. */
export function gymReport(
  state: DataState | null,
  today: string,
  opts: { weeks?: number; exercise?: string } = {},
) {
  const weeks = Math.min(26, Math.max(1, opts.weeks ?? 4));
  const since = addDays(today, -7 * weeks);
  const all = workoutsOf(state);
  const inRange = all.filter((w) => w.date > since && w.date <= today);
  const settings = (state?.rows["_single/settings"]?.d ?? {}) as {
    gym?: { waterGoal?: number; sleepGoal?: number; weightGoal?: number };
  };
  const goals = {
    waterMl: settings.gym?.waterGoal ?? 2500,
    sleepHours: settings.gym?.sleepGoal ?? 8,
    weightKg: settings.gym?.weightGoal ?? null,
  };

  // per exercise, over all history (records need it)
  type Ex = {
    name: string;
    sessions: {
      date: string;
      sets: string;
      bestE1rm: number;
      volume: number;
    }[];
    best: { date: string; set: string; e1rm: number } | null;
  };
  const byEx = new Map<string, Ex>();
  for (const w of all)
    for (const e of w.entries) {
      const sets = done(e.sets);
      if (!sets.length) continue;
      const k = keyOf(e);
      const ex = byEx.get(k) ?? { name: e.exercise, sessions: [], best: null };
      ex.name = e.exercise;
      const top = Math.max(...sets.map(e1rm));
      ex.sessions.push({
        date: w.date,
        sets: sets.map(setText).join(", "),
        bestE1rm: round1(top),
        volume: Math.round(volume(sets)),
      });
      if (top > 0 && (!ex.best || top > ex.best.e1rm)) {
        const s = sets.find((x) => e1rm(x) === top)!;
        ex.best = { date: w.date, set: setText(s), e1rm: round1(top) };
      }
      byEx.set(k, ex);
    }

  const wanted = opts.exercise ? norm(opts.exercise) : "";
  const exercises = [...byEx.values()]
    .filter(
      (x) =>
        !wanted ||
        norm(x.name).includes(wanted) ||
        wanted.includes(norm(x.name)),
    )
    .map((x) => {
      const recent = x.sessions.slice(-6);
      const lastPr = x.best?.date ?? null;
      const trained = x.sessions.filter(
        (s) => s.date > addDays(today, -35),
      ).length;
      const stalled =
        !!lastPr &&
        trained >= 3 &&
        lastPr <= addDays(today, -21) &&
        x.sessions[x.sessions.length - 1]!.date > addDays(today, -14);
      return {
        name: x.name,
        sessionsTotal: x.sessions.length,
        lastSessions: recent,
        bestEver: x.best,
        stalledSinceLastRecord: stalled || undefined,
      };
    })
    .sort((a, b) =>
      (b.lastSessions[b.lastSessions.length - 1]?.date ?? "").localeCompare(
        a.lastSessions[a.lastSessions.length - 1]?.date ?? "",
      ),
    )
    .slice(0, wanted ? 5 : 20);

  const perWeek: {
    weekEnding: string;
    sessions: number;
    sets: number;
    volumeKg: number;
  }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const end = addDays(today, -7 * i);
    const start = addDays(end, -7);
    const list = all.filter((w) => w.date > start && w.date <= end);
    perWeek.push({
      weekEnding: end,
      sessions: list.length,
      sets: list.reduce(
        (a, w) => a + w.entries.reduce((b, e) => b + done(e.sets).length, 0),
        0,
      ),
      volumeKg: Math.round(
        list.reduce(
          (a, w) => a + w.entries.reduce((b, e) => b + volume(e.sets), 0),
          0,
        ),
      ),
    });
  }

  const body = rows<BodyLog>(state, "bodyLogs").filter(
    (l) => typeof l.date === "string" && l.value > 0,
  );
  const series = (m: BodyLog["metric"], days: number) =>
    body
      .filter(
        (l) =>
          l.metric === m && l.date > addDays(today, -days) && l.date <= today,
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((l) => ({ date: l.date, value: l.value }));
  const weight = series("weight", 120);
  const lastW = weight[weight.length - 1];
  const weightAt = (days: number) =>
    [...weight].reverse().find((x) => x.date <= addDays(today, -days));
  const avg = (xs: { value: number }[]) =>
    xs.length ? round1(xs.reduce((a, x) => a + x.value, 0) / xs.length) : null;
  const water = series("water", 7);
  const sleep = series("sleep", 14);

  return {
    today,
    period: { from: addDays(since, 1), to: today, weeks },
    sessionsInPeriod: inRange.length,
    perWeek,
    recentSessions: inRange
      .slice(-8)
      .reverse()
      .map((w) => ({
        date: w.date,
        minutes:
          w.startedAt && w.endedAt
            ? Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000))
            : undefined,
        exercises: w.entries
          .filter((e) => done(e.sets).length)
          .map((e) => `${e.exercise}: ${done(e.sets).map(setText).join(", ")}`),
      })),
    exercises,
    body: {
      weightKg: lastW
        ? {
            last: lastW.value,
            date: lastW.date,
            change7d: weightAt(7)
              ? round1(lastW.value - weightAt(7)!.value)
              : null,
            change30d: weightAt(30)
              ? round1(lastW.value - weightAt(30)!.value)
              : null,
            last30: weight.filter((x) => x.date > addDays(today, -30)),
          }
        : null,
      waterMl: {
        today: water.find((x) => x.date === today)?.value ?? 0,
        last7: water,
        avg7: avg(water),
      },
      sleepHours: {
        lastNight: sleep.find((x) => x.date === today)?.value ?? null,
        last14: sleep,
        avg7: avg(sleep.filter((x) => x.date > addDays(today, -7))),
      },
      goals,
    },
    progressionRule:
      "Double progression: keep the weight until every work set reaches the top of the rep range (base reps + 2; heavy sets of 5 or fewer stay at 5), then add 2.5 kg (5 kg on squat, deadlift, leg press, hip thrust; 1 kg under 15 kg). Three sessions at the same weight without more total reps → drop 10% and build back. Bodyweight: +1 rep per session, add weight at 15. Holds: +5 s.",
  };
}
