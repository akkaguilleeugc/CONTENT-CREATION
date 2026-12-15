/* El gym de KROO: el mismo modelo, catálogo y reglas de progreso que la página Gym de KROOPY
   (que a su vez vienen de RUMBO), así un entreno apuntado aquí o en el móvil es el mismo dato.
   Doble progresión dentro de un rango de repeticiones: el peso solo sube cuando todas las series
   de trabajo llegan arriba del rango, las repeticiones fallidas nunca suben peso y tres sesiones
   atascadas sugieren bajar un 10 %. */

export type DateStr = string;
export interface WorkoutSet {
  reps: number;
  /** 0 = con tu peso. */
  kg: number;
  /** Segundos, para series por tiempo (plancha, colgarse…). */
  secs?: number;
  /** false = planificada en una sesión en curso, aún sin hacer. Sin valor = hecha. */
  done?: boolean;
}
export interface WorkoutEntry {
  exercise: string;
  /** Id del catálogo cuando es un ejercicio conocido. */
  exerciseId?: string;
  sets: WorkoutSet[];
  note?: string;
}
/** Una sesión de gym. Puede haber varias el mismo día. */
export interface Workout {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  date: DateStr;
  startedAt?: number;
  endedAt?: number;
  entries: WorkoutEntry[];
  note: string;
  demo?: boolean;
}
export type BodyMetric = 'weight' | 'water' | 'sleep';
/** Un valor por día y medida (id `medida-fecha`): kg, ml de agua u horas de sueño. */
export interface BodyLog {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  date: DateStr;
  metric: BodyMetric;
  value: number;
  demo?: boolean;
}
export interface GymSettings {
  restSec: number;
  waterGoal: number;
  sleepGoal: number;
  weightGoal?: number;
}

/** Textos con huecos: t('{n} series', { n: 3 }). */
const t = (s: string, v: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

export type Measure = 'kg' | 'reps' | 'time';
export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'core' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'adductors' | 'full_body' | 'cardio';

export interface CatalogExercise {
  id: string;
  muscle: Muscle;
  measure: Measure;
  es: string;
  en: string;
  pt: string;
  aliases: string[];
  /** Big lower-body lifts climb in 5 kg steps. */
  lower?: boolean;
}

const C = (id: string, muscle: Muscle, measure: Measure, es: string, en: string, pt: string, aliases = '', lower = false): CatalogExercise => ({
  id,
  muscle,
  measure,
  es,
  en,
  pt,
  aliases: aliases ? aliases.split('|') : [],
  ...(lower ? { lower } : {}),
});

/** From RUMBO's catalog (strength, core and the usual cardio machines). */
export const CATALOG: CatalogExercise[] = [
  C('bench-press', 'chest', 'kg', 'Press banca', 'Bench press', 'Supino reto', 'press de banca|banca|press plano con barra|barbell bench press|supino'),
  C('incline-db-press', 'chest', 'kg', 'Press inclinado con mancuernas', 'Incline dumbbell press', 'Supino inclinado com halteres', 'press inclinado|incline press|supino inclinado'),
  C('db-bench-press', 'chest', 'kg', 'Press plano con mancuernas', 'Dumbbell bench press', 'Supino com halteres', 'press mancuernas|press plano mancuernas'),
  C('incline-bench-press', 'chest', 'kg', 'Press inclinado con barra', 'Incline bench press', 'Supino inclinado com barra', 'press inclinado barra'),
  C('cable-fly', 'chest', 'kg', 'Aperturas en polea', 'Cable fly', 'Crucifixo na polia', 'cruces en polea|cable crossover|cruce de poleas|crossover'),
  C('pec-deck', 'chest', 'kg', 'Contractor de pecho', 'Pec deck', 'Voador', 'peck deck|contractora|mariposa|butterfly|aperturas maquina|peck deck'),
  C('machine-chest-press', 'chest', 'kg', 'Press de pecho en máquina', 'Machine chest press', 'Supino na máquina', 'press pecho maquina|chest press'),
  C('push-up', 'chest', 'reps', 'Flexiones', 'Push-ups', 'Flexões', 'flexiones de brazos|push ups|pushups|lagartijas|flexao'),
  C('dips-chest', 'chest', 'reps', 'Fondos en paralelas', 'Dips', 'Paralelas', 'fondos|dips|fondos paralelas|mergulho'),
  C('lat-pulldown', 'back', 'kg', 'Jalón al pecho', 'Lat pulldown', 'Puxada frontal', 'jalon|jalon polea|pulldown|polea al pecho|puxada'),
  C('seated-cable-row', 'back', 'kg', 'Remo con cable', 'Seated cable row', 'Remada baixa', 'remo en polea|remo sentado|remo polea baja|seated row|cable row'),
  C('db-row', 'back', 'kg', 'Remo con mancuerna', 'Dumbbell row', 'Remada com halter', 'remo mancuerna|one arm row|serrote'),
  C('barbell-row', 'back', 'kg', 'Remo con barra', 'Barbell row', 'Remada curvada', 'remo barra|bent over row|remo inclinado'),
  C('t-bar-row', 'back', 'kg', 'Remo en T', 'T-bar row', 'Remada cavalinho', 'remo t|t bar row|remo landmine'),
  C('pull-up', 'back', 'reps', 'Dominadas', 'Pull-ups', 'Barra fixa', 'dominada|pull ups|pullups|dominadas pronas'),
  C('chin-up', 'back', 'reps', 'Dominadas supinas', 'Chin-ups', 'Barra fixa supinada', 'chin ups|dominada supina'),
  C('deadlift', 'back', 'kg', 'Peso muerto', 'Deadlift', 'Levantamento terra', 'peso muerto convencional|peso muerto con barra|terra', true),
  C('straight-arm-pulldown', 'back', 'kg', 'Pullover en polea', 'Straight-arm pulldown', 'Pullover na polia', 'pullover polea|jalon brazos rectos'),
  C('back-extension', 'back', 'reps', 'Hiperextensiones', 'Back extension', 'Hiperextensão lombar', 'extensiones lumbares|hyperextension|lumbares'),
  C('inverted-row', 'back', 'reps', 'Remo invertido', 'Inverted row', 'Remada invertida', 'australian pull up|remo australiano'),
  C('overhead-press', 'shoulders', 'kg', 'Press militar', 'Overhead press', 'Desenvolvimento militar', 'press militar con barra|ohp|military press|press de hombros con barra'),
  C('db-shoulder-press', 'shoulders', 'kg', 'Press de hombro con mancuernas', 'Dumbbell shoulder press', 'Desenvolvimento com halteres', 'press hombro mancuernas|press arnold|press de hombros'),
  C('lateral-raise', 'shoulders', 'kg', 'Elevaciones laterales', 'Lateral raise', 'Elevação lateral', 'laterales|lateral raises|vuelos laterales|laterales con mancuernas'),
  C('cable-lateral-raise', 'shoulders', 'kg', 'Elevación lateral en polea', 'Cable lateral raise', 'Elevação lateral na polia', 'laterales en polea'),
  C('rear-delt-fly', 'shoulders', 'kg', 'Pájaros', 'Rear delt fly', 'Crucifixo inverso', 'pajaros|pajaro|reverse fly|aperturas posteriores'),
  C('face-pull', 'shoulders', 'kg', 'Face pull', 'Face pull', 'Face pull', 'face pulls|tiron a la cara|jalon a la cara'),
  C('biceps-curl', 'biceps', 'kg', 'Curl de bíceps', 'Biceps curl', 'Rosca direta com halteres', 'curl biceps|curl con mancuernas|dumbbell curl|curl alterno|bicep curl|rosca'),
  C('hammer-curl', 'biceps', 'kg', 'Curl martillo', 'Hammer curl', 'Rosca martelo', 'martillo|hammer curls'),
  C('barbell-curl', 'biceps', 'kg', 'Curl con barra', 'Barbell curl', 'Rosca direta com barra', 'curl barra|curl con barra z'),
  C('preacher-curl', 'biceps', 'kg', 'Curl predicador', 'Preacher curl', 'Rosca Scott', 'curl scott|curl en banco scott'),
  C('cable-curl', 'biceps', 'kg', 'Curl en polea', 'Cable curl', 'Rosca na polia', 'curl polea'),
  C(
    'triceps-pushdown',
    'triceps',
    'kg',
    'Extensión de tríceps en polea',
    'Triceps pushdown',
    'Tríceps na polia',
    'extension triceps polea|pushdown|jalon de triceps|triceps en polea|triceps polea|triceps corda',
  ),
  C('overhead-triceps', 'triceps', 'kg', 'Extensión de tríceps por encima de la cabeza', 'Overhead triceps extension', 'Tríceps francês', 'triceps tras nuca|copa|extension triceps sobre la cabeza'),
  C('skull-crusher', 'triceps', 'kg', 'Press francés', 'Skull crusher', 'Tríceps testa', 'press frances|rompecraneos|skull crushers|french press'),
  C('close-grip-bench', 'triceps', 'kg', 'Press banca agarre cerrado', 'Close-grip bench press', 'Supino fechado', 'press cerrado|press banca cerrado'),
  C('bench-dips', 'triceps', 'reps', 'Fondos en banco', 'Bench dips', 'Tríceps banco', 'fondos de triceps'),
  C('wrist-curl', 'forearms', 'kg', 'Curl de muñeca', 'Wrist curl', 'Rosca de punho', 'curl muneca'),
  C('farmer-walk', 'forearms', 'time', 'Paseo del granjero', 'Farmer walk', 'Caminhada do fazendeiro', 'paseo granjero|farmers carry|farmer carry'),
  C('dead-hang', 'forearms', 'time', 'Colgarse de la barra', 'Dead hang', 'Suspensão na barra', 'colgarse|colgado en barra'),
  C('plank', 'core', 'time', 'Plancha', 'Plank', 'Prancha', 'plancha abdominal|plancha frontal|prancha'),
  C('side-plank', 'core', 'time', 'Plancha lateral', 'Side plank', 'Prancha lateral'),
  C('crunch', 'core', 'reps', 'Crunch', 'Crunch', 'Abdominal', 'abdominales|encogimientos|sit up|crunches|abdominal'),
  C('leg-raise', 'core', 'reps', 'Elevaciones de piernas', 'Leg raise', 'Elevação de pernas', 'elevacion de piernas|leg raises|hanging leg raise'),
  C('cable-crunch', 'core', 'kg', 'Crunch en polea', 'Cable crunch', 'Abdominal na polia', 'crunch polea|encogimiento en polea'),
  C('ab-wheel', 'core', 'reps', 'Rueda abdominal', 'Ab wheel', 'Roda abdominal', 'rueda'),
  C('squat', 'quads', 'kg', 'Sentadilla', 'Squat', 'Agachamento livre', 'sentadillas|sentadilla con barra|back squat|barbell squat|agachamento', true),
  C('front-squat', 'quads', 'kg', 'Sentadilla frontal', 'Front squat', 'Agachamento frontal', 'front squat', true),
  C('leg-press', 'quads', 'kg', 'Prensa', 'Leg press', 'Leg press', 'prensa de piernas|prensa inclinada', true),
  C('hack-squat', 'quads', 'kg', 'Sentadilla hack', 'Hack squat', 'Agachamento hack', 'hack|sentadilla jaca', true),
  C(
    'leg-extension',
    'quads',
    'kg',
    'Extensión de cuádriceps',
    'Leg extension',
    'Cadeira extensora',
    'extension de cuadriceps|extensiones de cuadriceps|extension de piernas|sillon de cuadriceps|extensora',
  ),
  C('lunge', 'quads', 'kg', 'Zancadas', 'Lunges', 'Avanço', 'zancada|estocadas|zancadas con mancuernas|walking lunges|afundo'),
  C('bulgarian-split-squat', 'quads', 'kg', 'Sentadilla búlgara', 'Bulgarian split squat', 'Agachamento búlgaro', 'bulgara|split squat'),
  C('goblet-squat', 'quads', 'kg', 'Sentadilla goblet', 'Goblet squat', 'Agachamento goblet', 'sentadilla copa'),
  C('leg-curl', 'hamstrings', 'kg', 'Curl femoral', 'Leg curl', 'Mesa flexora', 'curl femoral tumbado|curl femoral sentado|curl de isquios|femoral|flexora'),
  C('romanian-deadlift', 'hamstrings', 'kg', 'Peso muerto rumano', 'Romanian deadlift', 'Stiff', 'rdl|peso muerto piernas rigidas|stiff leg deadlift|levantamento terra romeno', true),
  C('good-morning', 'hamstrings', 'kg', 'Buenos días', 'Good morning', 'Bom dia', 'good mornings'),
  C('nordic-curl', 'hamstrings', 'reps', 'Curl nórdico', 'Nordic curl', 'Flexão nórdica', 'nordico|nordic hamstring curl'),
  C('hip-thrust', 'glutes', 'kg', 'Hip thrust', 'Hip thrust', 'Elevação pélvica', 'empuje de cadera|hip thrusts|elevacion de cadera con barra', true),
  C('glute-bridge', 'glutes', 'reps', 'Puente de glúteo', 'Glute bridge', 'Ponte de glúteo', 'puente de gluteos|puente'),
  C('cable-kickback', 'glutes', 'kg', 'Patada de glúteo en polea', 'Cable kickback', 'Coice na polia', 'patada de gluteo|kickback|patada trasera polea'),
  C('step-up', 'glutes', 'reps', 'Subidas al cajón', 'Step-ups', 'Subida no banco', 'step up|subida al cajon|subidas al banco'),
  C('standing-calf-raise', 'calves', 'kg', 'Elevaciones de gemelos', 'Calf raise', 'Panturrilha em pé', 'gemelos de pie|elevacion de talones|gemelos|pantorrillas|panturrilha'),
  C('seated-calf-raise', 'calves', 'kg', 'Gemelo sentado', 'Seated calf raise', 'Panturrilha sentado', 'soleo'),
  C('hip-adduction', 'adductors', 'kg', 'Aducción de cadera', 'Hip adduction', 'Cadeira adutora', 'aductores|adductor|maquina de aductores|aduccion|adutora'),
  C('hip-abduction', 'adductors', 'kg', 'Abducción de cadera', 'Hip abduction', 'Cadeira abdutora', 'abductores|abductor|maquina de abductores|abduccion|abdutora'),
  C('kettlebell-swing', 'full_body', 'kg', 'Swing con kettlebell', 'Kettlebell swing', 'Swing com kettlebell', 'swing|swings con pesa rusa'),
  C('burpee', 'full_body', 'reps', 'Burpees', 'Burpees', 'Burpees', 'burpee'),
  C('thruster', 'full_body', 'kg', 'Thruster', 'Thruster', 'Thruster', 'thrusters'),
  C('treadmill', 'cardio', 'time', 'Cinta', 'Treadmill', 'Esteira', 'cinta de correr|cinta caminar|correr en cinta'),
  C('bike', 'cardio', 'time', 'Bicicleta', 'Bike', 'Bicicleta', 'bici estatica|bicicleta estatica|spinning|cycling'),
  C('elliptical', 'cardio', 'time', 'Elíptica', 'Elliptical', 'Elíptico', 'eliptica'),
  C('rowing', 'cardio', 'time', 'Remo (ergómetro)', 'Rowing machine', 'Remo ergômetro', 'remo ergometro|remoergometro'),
  C('stair-climber', 'cardio', 'time', 'Escaladora', 'Stair climber', 'Escada', 'escaleras'),
  C('jump-rope', 'cardio', 'time', 'Comba', 'Jump rope', 'Pular corda', 'saltar a la comba|cuerda'),
  C('run', 'cardio', 'time', 'Carrera', 'Run', 'Corrida', 'correr|running'),
];

const BY_ID = new Map(CATALOG.map((c) => [c.id, c]));
export const catalogById = (id?: string) => (id ? BY_ID.get(id) : undefined);
export const nameOf = (c: CatalogExercise) => c.es;

export const MUSCLES: { id: Muscle; label: string }[] = [
  { id: 'chest', label: t('Pecho') },
  { id: 'back', label: t('Espalda') },
  { id: 'shoulders', label: t('Hombros') },
  { id: 'biceps', label: t('Bíceps') },
  { id: 'triceps', label: t('Tríceps') },
  { id: 'forearms', label: t('Antebrazos') },
  { id: 'core', label: t('Core') },
  { id: 'quads', label: t('Cuádriceps') },
  { id: 'hamstrings', label: t('Isquiotibiales') },
  { id: 'glutes', label: t('Glúteos') },
  { id: 'calves', label: t('Gemelos') },
  { id: 'adductors', label: t('Aductores') },
  { id: 'full_body', label: t('Cuerpo completo') },
  { id: 'cardio', label: t('Cardio') },
];
export const muscleLabel = (m: Muscle) => MUSCLES.find((x) => x.id === m)?.label ?? m;

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The catalog exercise a name refers to, in any of the three languages or a common alias. */
export function findCatalog(name: string): CatalogExercise | undefined {
  const n = norm(name);
  if (!n) return undefined;
  for (const c of CATALOG) if ([c.es, c.en, c.pt, ...c.aliases].some((x) => norm(x) === n)) return c;
  // «press banca inclinado» → the longest catalog name contained in what was said.
  let best: CatalogExercise | undefined;
  let len = 0;
  for (const c of CATALOG)
    for (const x of [c.es, c.en, c.pt, ...c.aliases]) {
      const k = norm(x);
      if (k.length >= 4 && k.length > len && (` ${n} `.includes(` ${k} `) || (n.length >= 5 && k.startsWith(n)))) {
        best = c;
        len = k.length;
      }
    }
  return best;
}

/* ── entries, sets and numbers ── */
export const keyOf = (e: Pick<WorkoutEntry, 'exercise' | 'exerciseId'>) => (e.exerciseId && BY_ID.has(e.exerciseId) ? `id:${e.exerciseId}` : `n:${norm(e.exercise)}`);
export const entryName = (e: Pick<WorkoutEntry, 'exercise' | 'exerciseId'>) => {
  const c = catalogById(e.exerciseId);
  return c ? nameOf(c) : e.exercise;
};
export const measureOf = (e: Pick<WorkoutEntry, 'exercise' | 'exerciseId' | 'sets'>): Measure => {
  const c = catalogById(e.exerciseId);
  if (c) return c.measure === 'reps' && e.sets.some((s) => s.kg > 0) ? 'kg' : c.measure;
  if (e.sets.some((s) => (s.secs ?? 0) > 0 && !s.reps)) return 'time';
  return e.sets.some((s) => s.kg > 0) ? 'kg' : 'reps';
};

export const doneSets = (sets: WorkoutSet[]) => sets.filter((s) => s.done !== false && (s.reps > 0 || (s.secs ?? 0) > 0));
/** Estimated 1RM (Epley). One rep is the weight itself. */
export const e1rm = (s: WorkoutSet) => (s.kg <= 0 || s.reps <= 0 ? 0 : s.reps === 1 ? s.kg : s.kg * (1 + s.reps / 30));
export const volumeOf = (sets: WorkoutSet[]) => doneSets(sets).reduce((a, s) => a + s.reps * Math.max(0, s.kg), 0);

/** Best set: most estimated 1RM; with body weight, most reps; timed, longest. */
export function bestSet(sets: WorkoutSet[]): WorkoutSet | null {
  let best: WorkoutSet | null = null;
  for (const s of doneSets(sets)) {
    if (!best) best = s;
    else if (s.kg > 0 || best.kg > 0) {
      if (e1rm(s) > e1rm(best)) best = s;
    } else if ((s.secs ?? 0) > 0 || (best.secs ?? 0) > 0) {
      if ((s.secs ?? 0) > (best.secs ?? 0)) best = s;
    } else if (s.reps > best.reps) best = s;
  }
  return best;
}
const scoreOf = (s: WorkoutSet) => (s.kg > 0 ? e1rm(s) : (s.secs ?? 0) > 0 ? s.secs! : s.reps);

const nf1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
export const fmtKg = (n: number) => `${nf1.format(n)} kg`;
export const fmtNum = (n: number) => nf1.format(n);
const nf2 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
/** Water: millilitres shown as litres, «0,75 L». */
export const fmtL = (ml: number) => `${nf2.format(ml / 1000)} L`;
/** «1 set» / «3 sets». */
export const setsLabel = (n: number) => (n === 1 ? t('1 serie') : t('{n} series', { n }));
/** Total kilos: «12,400 kg», from 100,000 in tonnes. */
export const fmtBigKg = (n: number) => (n >= 100000 ? `${nf0.format(n / 1000)} t` : `${nf0.format(n)} kg`);
export const fmtSecs = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)} s`);
export const fmtSet = (s: WorkoutSet) => ((s.secs ?? 0) > 0 && !s.reps ? fmtSecs(s.secs!) : s.kg > 0 ? `${s.reps} × ${fmtKg(s.kg)}` : t('{n} reps', { n: s.reps }));

/** «3 × 8 · 80 kg» when every set is the same; otherwise «8 × 80, 6 × 85 kg». */
export function entryText(e: WorkoutEntry): string {
  const s = doneSets(e.sets);
  if (!s.length) return '';
  if (s.length === 1) return fmtSet(s[0]!);
  const first = s[0]!;
  const same = s.every((x) => x.reps === first.reps && x.kg === first.kg && (x.secs ?? 0) === (first.secs ?? 0));
  if (same) {
    if ((first.secs ?? 0) > 0 && !first.reps) return `${s.length} × ${fmtSecs(first.secs!)}`;
    return first.kg > 0 ? `${s.length} × ${first.reps} · ${fmtKg(first.kg)}` : `${s.length} × ${t('{n} reps', { n: first.reps })}`;
  }
  if (s.every((x) => x.kg <= 0)) return s.map((x) => ((x.secs ?? 0) > 0 && !x.reps ? fmtSecs(x.secs!) : String(x.reps))).join(', ');
  return `${s.map((x) => (x.kg > 0 ? `${x.reps} × ${nf1.format(x.kg)}` : `${x.reps} × ${t('PC')}`)).join(', ')} kg`;
}

/* ── history ── */
const sorted = (ws: Workout[]) => [...ws].sort((a, b) => a.date.localeCompare(b.date) || (a.startedAt ?? 0) - (b.startedAt ?? 0) || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));

export interface ExercisePoint {
  date: DateStr;
  workoutId: string;
  best: WorkoutSet;
  e1rm: number;
  maxKg: number;
  volume: number;
  sets: WorkoutSet[];
}

/** One point per session that trained the exercise, oldest first. */
export function exerciseHistory(workouts: Workout[], key: string): ExercisePoint[] {
  const out: ExercisePoint[] = [];
  for (const w of sorted(workouts)) {
    const sets = w.entries.filter((e) => keyOf(e) === key).flatMap((e) => doneSets(e.sets));
    const best = bestSet(sets);
    if (!best) continue;
    out.push({ date: w.date, workoutId: w.id, best, e1rm: Math.max(0, ...sets.map(e1rm)), maxKg: Math.max(0, ...sets.map((s) => s.kg)), volume: volumeOf(sets), sets });
  }
  return out;
}

export interface ExerciseSummary {
  key: string;
  name: string;
  exerciseId?: string;
  measure: Measure;
  muscle?: Muscle;
  sessions: number;
  last: DateStr;
  best: WorkoutSet;
  points: ExercisePoint[];
}

export function exerciseSummaries(workouts: Workout[]): ExerciseSummary[] {
  const seen = new Map<string, WorkoutEntry>();
  for (const w of sorted(workouts)) for (const e of w.entries) if (doneSets(e.sets).length) seen.set(keyOf(e), e);
  const out: ExerciseSummary[] = [];
  for (const [key, e] of seen) {
    const points = exerciseHistory(workouts, key);
    if (!points.length) continue;
    const best = bestSet(points.map((p) => p.best))!;
    out.push({
      key,
      name: entryName(e),
      exerciseId: e.exerciseId,
      measure: measureOf({ ...e, sets: points.flatMap((p) => p.sets) }),
      muscle: catalogById(e.exerciseId)?.muscle,
      sessions: points.length,
      last: points[points.length - 1]!.date,
      best,
      points,
    });
  }
  return out.sort((a, b) => b.last.localeCompare(a.last) || b.sessions - a.sessions);
}

/** Sets that beat everything before them for that exercise (on or after `since`). */
export function records(workouts: Workout[], since?: DateStr): { date: DateStr; key: string; name: string; set: WorkoutSet }[] {
  const best = new Map<string, number>();
  const out: { date: DateStr; key: string; name: string; set: WorkoutSet }[] = [];
  for (const w of sorted(workouts))
    for (const e of w.entries) {
      const k = keyOf(e);
      const b = bestSet(e.sets);
      if (!b) continue;
      const prev = best.get(k);
      const sc = scoreOf(b);
      if (prev === undefined || sc > prev + 1e-9) {
        if (prev !== undefined && (!since || w.date >= since)) out.push({ date: w.date, key: k, name: entryName(e), set: b });
        best.set(k, sc);
      }
    }
  return out.reverse();
}

/* ── progression ── */
export interface Target {
  kg?: number;
  reps?: number;
  secs?: number;
  sets: number;
  reason: string;
  kind: 'start' | 'up' | 'reps' | 'hold' | 'deload';
}

const roundTo = (kg: number, step: number) => Math.max(0, Math.round(kg / step) * step);

/** What to aim for today, worked out from the last sessions of that exercise. */
export function nextTarget(workouts: Workout[], key: string): Target {
  const pts = exerciseHistory(workouts, key).reverse().slice(0, 4);
  const id = key.startsWith('id:') ? key.slice(3) : undefined;
  const cat = catalogById(id);
  if (!pts.length) {
    if (cat?.measure === 'time')
      return { secs: cat.muscle === 'cardio' ? 1200 : 30, sets: cat.muscle === 'cardio' ? 1 : 3, kind: 'start', reason: t('Primera vez: busca un ritmo que puedas mantener.') };
    if (cat?.measure === 'reps') return { reps: 8, sets: 3, kind: 'start', reason: t('Primera vez: todas las repeticiones limpias que puedas, dejando una o dos en reserva.') };
    return { reps: 8, sets: 3, kind: 'start', reason: t('Primera vez: elige un peso que puedas levantar 8 veces dejando 2 o 3 en reserva.') };
  }
  const last = pts[0]!;
  const sets = Math.max(1, Math.min(6, last.sets.length));
  const timed = last.sets.every((s) => (s.secs ?? 0) > 0 && !s.reps);
  if (timed) {
    const bestSec = Math.max(...last.sets.map((s) => s.secs ?? 0));
    const base = Math.min(...last.sets.map((s) => s.secs ?? 0));
    if (cat?.muscle === 'cardio') return { secs: bestSec, sets: 1, kind: 'hold', reason: t('La última vez: {t}. El mismo tiempo, un poco más rápido.', { t: fmtSecs(bestSec) }) };
    return base >= bestSec - 1
      ? { secs: bestSec + 5, sets, kind: 'up', reason: t('Aguantaste {t} en todas las series: prueba 5 s más.', { t: fmtSecs(bestSec) }) }
      : { secs: bestSec, sets, kind: 'hold', reason: t('Aguanta {t} en todas las series antes de alargar.', { t: fmtSecs(bestSec) }) };
  }
  const kg = last.maxKg;
  if (kg <= 0) {
    const reps = last.sets.map((s) => s.reps);
    const min = Math.min(...reps);
    if (min >= 15) return { reps: min, sets, kind: 'up', reason: t('{n} repeticiones en todas las series: añade peso o una variante más difícil.', { n: min }) };
    return { reps: min + 1, sets, kind: 'reps', reason: t('La última vez {reps}: busca {n} en cada serie.', { reps: reps.join(', '), n: min + 1 }) };
  }
  // Work sets: the ones at the top weight of the session.
  const work = last.sets.filter((s) => s.kg >= kg - 1e-9);
  const reps = work.map((s) => s.reps);
  const minReps = Math.min(...reps);
  // Rep range from the person's own habit: the reps of the first work set in recent sessions.
  const firsts = pts.map((p) => p.sets.filter((s) => s.kg >= p.maxKg - 1e-9)[0]?.reps ?? 8).sort((a, b) => a - b);
  const floor = Math.max(1, Math.min(15, firsts[Math.floor(firsts.length / 2)]!));
  const top = floor <= 5 ? floor : floor + 2;
  const inc = cat?.lower ? 5 : kg < 15 ? 1 : 2.5;
  const workN = work.length;

  // Three sessions at the same weight without more reps → deload.
  const same = pts.slice(0, 3);
  if (same.length === 3 && same.every((p) => Math.abs(p.maxKg - kg) < 1e-9)) {
    const tot = same.map((p) => p.sets.filter((s) => s.kg >= kg - 1e-9).reduce((a, s) => a + s.reps, 0));
    if (tot[0]! <= tot[1]! && tot[1]! <= tot[2]! && minReps < top) {
      const down = roundTo(kg * 0.9, kg < 15 ? 1 : 2.5);
      return { kg: down, reps: top, sets, kind: 'deload', reason: t('Tres sesiones atascado en {kg}: baja a {down} y vuelve a subir desde ahí.', { kg: fmtKg(kg), down: fmtKg(down) }) };
    }
  }
  if (workN >= Math.min(2, sets) && minReps >= top) {
    const up = roundTo(kg + inc, 0.5);
    return { kg: up, reps: floor, sets, kind: 'up', reason: t('{n} repeticiones en todas las series con {kg}: sube a {up}.', { n: minReps, kg: fmtKg(kg), up: fmtKg(up) }) };
  }
  const target = Math.min(top, Math.max(floor, minReps + 1));
  return {
    kg,
    reps: target,
    sets,
    kind: target > minReps ? 'reps' : 'hold',
    reason: t('Con {kg} hiciste {reps}: busca {n} en cada serie antes de subir peso (hasta {top}).', { kg: fmtKg(kg), reps: reps.join(', '), n: target, top }),
  };
}

/** Exercises trained lately with no new best in 3 weeks or more. */
export function stalled(workouts: Workout[], today: DateStr): { key: string; name: string; weeks: number; best: WorkoutSet }[] {
  const t = new Date(`${today}T12:00:00`).getTime();
  const days = (d: DateStr) => Math.round((t - new Date(`${d}T12:00:00`).getTime()) / 86400000);
  const out: { key: string; name: string; weeks: number; best: WorkoutSet }[] = [];
  for (const s of exerciseSummaries(workouts)) {
    if (s.measure !== 'kg' || days(s.last) > 14) continue;
    const recent = s.points.filter((p) => days(p.date) <= 35);
    if (recent.length < 3) continue;
    let bestAt = s.points[0]!;
    for (const p of s.points) if (p.e1rm > bestAt.e1rm + 1e-9) bestAt = p;
    const weeks = Math.floor(days(bestAt.date) / 7);
    if (weeks >= 3) out.push({ key: s.key, name: s.name, weeks, best: bestAt.best });
  }
  return out.sort((a, b) => b.weeks - a.weeks);
}

/* ── weeks ── */
export const dayStr = (d: Date): DateStr => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function weekStartOf(d: Date, weekStartsOn: 0 | 1) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const back = (x.getDay() - weekStartsOn + 7) % 7;
  x.setDate(x.getDate() - back);
  return x;
}

export function weekly(workouts: Workout[], weeks: number, weekStartsOn: 0 | 1, now = new Date()) {
  const first = weekStartOf(now, weekStartsOn);
  first.setDate(first.getDate() - 7 * (weeks - 1));
  const out: { start: DateStr; kg: number; sessions: number; sets: number; days: number }[] = [];
  for (let i = 0; i < weeks; i++) {
    const a = new Date(first);
    a.setDate(a.getDate() + 7 * i);
    const b = new Date(a);
    b.setDate(b.getDate() + 7);
    const as = dayStr(a);
    const bs = dayStr(b);
    const ws = workouts.filter((w) => w.date >= as && w.date < bs && w.entries.some((e) => doneSets(e.sets).length));
    out.push({
      start: as,
      kg: ws.reduce((t, w) => t + w.entries.reduce((u, e) => u + volumeOf(e.sets), 0), 0),
      sessions: ws.length,
      sets: ws.reduce((t, w) => t + w.entries.reduce((u, e) => u + doneSets(e.sets).length, 0), 0),
      days: new Set(ws.map((w) => w.date)).size,
    });
  }
  return out;
}

/** Weeks in a row (counting this one if it already has a session) with at least one session. */
export function weekStreak(workouts: Workout[], weekStartsOn: 0 | 1, now = new Date()) {
  const w = weekly(workouts, 52, weekStartsOn, now);
  let n = 0;
  for (let i = w.length - 1; i >= 0; i--) {
    if (w[i]!.sessions > 0) n++;
    else if (i !== w.length - 1) break;
  }
  return n;
}

/* ── body ── */
export const GYM_DEFAULTS: GymSettings = { restSec: 120, waterGoal: 2500, sleepGoal: 8 };
export const bodyId = (metric: BodyMetric, date: DateStr) => `${metric}-${date}`;
export const bodyValue = (logs: BodyLog[], metric: BodyMetric, date: DateStr) => logs.find((l) => l.metric === metric && l.date === date)?.value;

/** Values of the last `days` days ending today (null where nothing was logged). */
export function bodySeries(logs: BodyLog[], metric: BodyMetric, days: number, now = new Date()) {
  const map = new Map(logs.filter((l) => l.metric === metric).map((l) => [l.date, l.value]));
  const out: { date: DateStr; value: number | null }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = dayStr(d);
    out.push({ date: k, value: map.get(k) ?? null });
  }
  return out;
}

export function weightSummary(logs: BodyLog[], now = new Date()) {
  const ws = logs.filter((l) => l.metric === 'weight' && l.value > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!ws.length) return null;
  const last = ws[ws.length - 1]!;
  const before = (days: number) => {
    const d = dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
    const prev = ws.filter((l) => l.date <= d);
    return prev.length ? prev[prev.length - 1]!.value : undefined;
  };
  const avg = (days: number) => {
    const d = dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1));
    const v = ws.filter((l) => l.date >= d).map((l) => l.value);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
  };
  const w7 = before(7);
  const w30 = before(30);
  return {
    last: last.value,
    date: last.date,
    change7: w7 !== undefined && w7 !== last.value ? last.value - w7 : undefined,
    change30: w30 !== undefined ? last.value - w30 : undefined,
    avg7: avg(7),
    first: ws[0]!.value,
  };
}

export function averageOf(series: { value: number | null }[]) {
  const v = series.map((x) => x.value).filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
}
