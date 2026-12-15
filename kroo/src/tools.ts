// Herramientas que KROO ejecuta sobre tus datos (las pide el cerebro desde el proceso principal).
import { celebrateAt } from './celebrate';
import { focus, fmt, phaseLabel } from './focus';
import { getKroopy, kroopyOn } from './kroopy';
import { actions, dayKey, getData, streak, uid, type Priority, type Task } from './store';
import { metricsForAI } from './metrics';
import { reviewForAI } from './review';
import { rest } from './rest';
import { addWater, bodyToday, entriesFromArgs, fmtL, gymInCloud, gymSettings, logWorkout, setBody, stats as workoutStats } from './workouts';
import { planPublications } from './content';
import { recording } from './recording';
import { nowPlayingForAI } from './music';
import { applyPlan, getDayPlan, makePlan, planForAI } from './dayplan';
import { cleanRoutine, describeStep, findRoutine, getRoutines, matchRoutine, runRoutine, saveRoutine, type Step } from './routines';
import { findExport, makeCaption, makeSubtitles, matchProject } from './studio';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

function findTask(q: string): Task | undefined {
  const tasks = getData().tasks;
  const n = norm(q);
  return (
    tasks.find((t) => t.id === q) ??
    tasks.find((t) => !t.done && norm(t.title) === n) ??
    tasks.find((t) => !t.done && norm(t.title).includes(n)) ??
    tasks.find((t) => norm(t.title).includes(n))
  );
}

const taskView = (t: Task) => ({ id: t.id, title: t.title, done: t.done, priority: t.priority, due: t.due ?? null });

type Args = Record<string, any>;

export async function runTool(name: string, a: Args): Promise<unknown> {
  const today = dayKey();
  switch (name) {
    case 'list_tasks': {
      const f = a.filter ?? 'pendientes';
      const list = getData().tasks.filter((t) =>
        f === 'pendientes' ? !t.done : f === 'hechas' ? t.done : f === 'hoy' ? !t.done && !!t.due && t.due <= today : true,
      );
      return { count: list.length, tasks: list.slice(0, 40).map(taskView) };
    }
    case 'add_tasks': {
      const added: string[] = [];
      for (const t of (a.tasks ?? []) as { title: string; priority?: Priority; due?: string }[]) {
        actions.addTask(t.title, t.priority ?? 'media', t.due);
        added.push(t.title);
      }
      return { ok: true, added };
    }
    case 'complete_task': {
      const t = findTask(String(a.task ?? ''));
      if (!t) return { ok: false, error: 'No encuentro esa tarea.' };
      if (!t.done) actions.toggleTask(t.id);
      celebrateAt();
      return { ok: true, completed: t.title };
    }
    case 'delete_task': {
      const t = findTask(String(a.task ?? ''));
      if (!t) return { ok: false, error: 'No encuentro esa tarea.' };
      actions.removeTask(t.id);
      return { ok: true, deleted: t.title };
    }
    case 'list_habits': {
      return {
        habits: getData().habits.map((h) => ({ name: h.name, emoji: h.emoji, doneToday: h.days.includes(today), streak: streak(h.days) })),
      };
    }
    case 'check_habit': {
      const q = norm(String(a.habit ?? ''));
      let h = getData().habits.find((x) => norm(x.name) === q) ?? getData().habits.find((x) => norm(x.name).includes(q) || q.includes(norm(x.name)));
      if (!h && a.create) {
        actions.addHabit(String(a.habit), a.emoji || '✨');
        h = getData().habits[getData().habits.length - 1];
      }
      if (!h) return { ok: false, error: 'No existe ese hábito.', habits: getData().habits.map((x) => x.name) };
      const done = h.days.includes(today);
      const want = a.done !== false;
      if (done !== want) actions.toggleHabitDay(h.id, today);
      if (want) celebrateAt();
      const fresh = getData().habits.find((x) => x.id === h!.id)!;
      return { ok: true, habit: fresh.name, doneToday: want, streak: streak(fresh.days) };
    }
    case 'log_workout': {
      const r = await logWorkout(entriesFromArgs(a), { day: a.day, markGym: a.markGym !== false });
      if (!r.ok) return r;
      const s = workoutStats();
      return { ...r, thisWeek: 'thisWeek' in s ? s.thisWeek : undefined };
    }
    case 'rest_timer': {
      const act = a.action ?? 'start';
      if (act === 'stop') rest.stop();
      else if (act === 'add') rest.add(Number(a.seconds) || 30);
      else rest.start(Number(a.seconds) > 0 ? Number(a.seconds) : gymSettings().restSec, String(a.exercise ?? ''));
      const r = rest.get();
      return { ok: true, running: !!r.endAt, seconds: r.endAt ? Math.round(rest.remaining() / 1000) : 0 };
    }
    case 'log_body': {
      const saved: string[] = [];
      for (const e of (a.entries ?? []) as { metric: 'weight' | 'water' | 'sleep'; value: number; mode?: 'set' | 'add'; date?: string }[]) {
        const date = e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date <= today ? e.date : today;
        const ok = e.metric === 'water' && e.mode !== 'set' ? await addWater(e.value, date) : await setBody(e.metric, e.value, date);
        if (!ok) return { ok: false, error: 'No se pudo guardar en KROOPY.', saved };
        const v = bodyToday(e.metric, date);
        saved.push(e.metric === 'weight' ? `peso ${v} kg` : e.metric === 'water' ? `agua ${fmtL(v)} (meta ${fmtL(gymSettings().waterGoal)})` : `sueño ${v} h`);
      }
      return { ok: true, saved, where: gymInCloud() ? 'KROOPY (también en el móvil)' : 'este PC' };
    }
    case 'weekly_review':
      return reviewForAI(a.week === 'last' ? 'last' : 'this');
    case 'workout_stats':
      return workoutStats(a.exercise ? String(a.exercise) : undefined);
    case 'recording_mode': {
      if (a.action === 'stop') {
        const e = await recording.stop();
        return e ? { ok: true, stopped: true, minutes: e.minutes, project: e.title || null, loggedInKroopy: kroopyOn() && e.minutes >= 1 } : { ok: true, note: 'No estaba en modo grabación.' };
      }
      const q = a.project ? norm(String(a.project)) : '';
      const p = q ? getKroopy().snap?.projects.find((x) => x.stage !== 'published' && (x.id === a.project || norm(x.title).includes(q))) : undefined;
      if (q && !p) return { ok: false, error: `No encuentro el proyecto «${a.project}».` };
      await recording.start(p ? { projectId: p.id, title: p.title, stage: p.stage } : {});
      return { ok: true, recording: true, project: p?.title ?? null, note: 'KROO no habla ni escucha hasta que termine (botón ■ en la isla o «Terminar» en Contenido).' };
    }
    case 'video_subtitles': {
      const f = await findExport(a.file ? String(a.file) : undefined);
      if (!f) return { ok: false, error: a.file ? `No encuentro ningún vídeo que se llame «${a.file}» en los exportados.` : 'No hay vídeos exportados. Elige la carpeta (o un vídeo) en Contenido → Vídeos exportados.' };
      try {
        const r = await makeSubtitles(f, { style: a.style === 'corto' ? 'corto' : 'normal', projectTitle: matchProject(f.name)?.title });
        return { ok: true, video: f.name, subtitles: r.cues, savedAs: r.path, seconds: r.seconds };
      } catch (e) {
        return { ok: false, video: f.name, error: (e as Error).message };
      }
    }
    case 'plan_day': {
      if (a.apply) {
        if (!getDayPlan().plan || getDayPlan().plan?.date !== today) makePlan();
        const r = await applyPlan({ reminders: true, kroopy: !!a.kroopy });
        return { ok: r.errors.length === 0 || r.reminders + r.events > 0, reminders: r.reminders, kroopyEvents: r.events, errors: r.errors.slice(0, 3) };
      }
      const cur = getDayPlan().plan;
      // Un plan de hace menos de 20 minutos sirve; si no, se rehace con la hora de ahora.
      const plan = !a.redo && cur && cur.date === today && Date.now() - cur.at < 20 * 60_000 ? cur : makePlan();
      return planForAI(plan);
    }
    case 'now_playing':
      return nowPlayingForAI();
    case 'run_routine': {
      const r = findRoutine(String(a.name ?? ''));
      const list = getRoutines().map((x) => x.name);
      if (!r) return { ok: false, error: `No tengo ninguna rutina «${a.name}».`, routines: list };
      if (!r.on) return { ok: false, error: `La rutina «${r.name}» está desactivada (se activa en Rutinas).` };
      const res = await runRoutine(r);
      return { ok: res.ok, routine: r.name, steps: res.results.map((x) => ({ ok: x.ok, done: x.text })), note: 'Ya está hecha: cuéntalo en una frase (y di lo que no salió).' };
    }
    case 'save_routine': {
      const c = cleanRoutine({ name: a.name, phrases: Array.isArray(a.phrases) ? a.phrases : [], steps: Array.isArray(a.steps) ? (a.steps as Step[]) : [] });
      if (!c.name) return { ok: false, error: 'Falta el nombre de la rutina.' };
      if (!c.steps.length) return { ok: false, error: 'La rutina necesita al menos un paso válido.' };
      const prev = getRoutines().find((x) => norm(x.name) === norm(c.name));
      // Que una frase nueva no choque con otra rutina.
      const clash = c.phrases.concat(c.name).map((p) => matchRoutine(p, getRoutines().filter((x) => x.id !== prev?.id))).find(Boolean);
      if (clash) return { ok: false, error: `«${clash.name}» ya usa una de esas frases. Elige otra.` };
      saveRoutine({ id: prev?.id ?? uid(), name: c.name, phrases: c.phrases, steps: c.steps, on: true, createdAt: prev?.createdAt ?? Date.now(), lastRun: prev?.lastRun });
      return { ok: true, saved: c.name, updated: !!prev, phrases: [c.name, ...c.phrases], steps: c.steps.map(describeStep), note: 'Se edita en la página Rutinas.' };
    }
    case 'video_caption': {
      const f = await findExport(a.file ? String(a.file) : undefined);
      const q = a.project ? norm(String(a.project)) : '';
      const p = (q ? getKroopy().snap?.projects.find((x) => norm(x.title).includes(q)) : null) ?? (f ? matchProject(f.name) : null);
      if (!f && !p) return { ok: false, error: 'Dime de qué vídeo o proyecto es el copy.' };
      try {
        const c = await makeCaption(f, p ?? null);
        let saved = false;
        if (a.save && p && kroopyOn()) saved = !!(await window.kroo?.kroopy.op('project.update', { id: p.id, patch: { caption: c.caption, hashtags: c.hashtags } }))?.ok;
        return { ok: true, video: f?.name ?? null, project: p?.title ?? null, ...c, savedInProject: saved };
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    }
    case 'plan_publications': {
      const { full: _full, ...r } = await planPublications({ count: typeof a.count === 'number' ? a.count : undefined, assign: !!a.assign });
      return r;
    }
    case 'social_metrics':
      return metricsForAI({ days: typeof a.days === 'number' ? a.days : undefined, platform: a.platform ? String(a.platform) : undefined });
    case 'add_note': {
      const id = actions.addNote();
      actions.editNote(id, { title: String(a.title ?? '').slice(0, 120), body: String(a.body ?? '') });
      return { ok: true, id };
    }
    case 'search_notes': {
      const q = norm(String(a.query ?? ''));
      const notes = getData()
        .notes.filter((n) => !q || norm(n.title + ' ' + n.body).includes(q))
        .sort((x, y) => y.updatedAt - x.updatedAt)
        .slice(0, 8)
        .map((n) => ({ id: n.id, title: n.title || 'Sin título', body: n.body.slice(0, 1500), updated: new Date(n.updatedAt).toLocaleString('es') }));
      return { count: notes.length, notes };
    }
    case 'focus': {
      if (a.activity) actions.setSettings({ focusActivity: a.activity });
      if (a.project !== undefined) {
        const q = norm(String(a.project));
        const p = q ? getKroopy().snap?.projects.find((x) => x.stage !== 'published' && norm(x.title).includes(q)) : undefined;
        actions.setSettings({ focusProject: p?.id ?? '' });
      }
      if (a.minutes && (a.action === 'start' || a.action === 'reset')) {
        actions.setSettings({ focusMin: a.minutes });
        focus.setPhase('focus');
      }
      if (a.action === 'start') focus.start();
      if (a.action === 'pause') focus.pause();
      if (a.action === 'reset') focus.reset();
      const s = focus.get();
      const st = getData().settings;
      const proj = st.focusProject ? getKroopy().snap?.projects.find((p) => p.id === st.focusProject)?.title : undefined;
      return { ok: true, phase: phaseLabel[s.phase], running: s.running, remaining: fmt(s.remaining), countsInKroopy: kroopyOn() && st.focusActivity !== 'off' ? { activity: st.focusActivity, project: proj ?? null } : false };
    }
    case 'remember': {
      actions.remember(String(a.fact ?? ''));
      return { ok: true };
    }
    case 'forget': {
      return { ok: actions.forget(String(a.fact ?? '')) };
    }
    case 'battery': {
      const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
      if (!nav.getBattery) return null;
      const b = await nav.getBattery();
      return { percent: Math.round(b.level * 100), charging: b.charging };
    }
    default:
      return { ok: false, error: `Herramienta desconocida: ${name}` };
  }
}
