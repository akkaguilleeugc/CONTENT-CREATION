/* ──────────────────────────────────────────────────────────────
   Domain model for Creator OS.
   Mirrors supabase/migrations/0001_init.sql so the local store can be
   swapped for a remote backend without touching the UI.
   ────────────────────────────────────────────────────────────── */

export type ID = string;
/** Local calendar date, `yyyy-MM-dd`. */
export type DateStr = string;
/** Local wall-clock time, `HH:mm`. */
export type TimeStr = string;
/** Full ISO timestamp (UTC), used for audit fields. */
export type Timestamp = string;

export interface Entity {
  id: ID;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  /** Sample records are flagged so they can be removed in one click. */
  demo?: boolean;
}

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export interface PlatformDef {
  id: string;
  name: string;
  short: string;
  color: string;
  builtIn: boolean;
}

export type FormatId = 'vertical' | 'horizontal' | 'carousel' | 'photo' | 'story' | 'live';

/* ── Ideas ─────────────────────────────────────────────────── */
export type IdeaStatus = 'inbox' | 'interesting' | 'developing' | 'ready' | 'converted' | 'archived';

export interface Idea extends Entity {
  title: string;
  description: string;
  category: string;
  platformIds: string[];
  format: FormatId | '';
  reference: string;
  priority: Priority;
  status: IdeaStatus;
  tags: string[];
  favorite: boolean;
  projectId?: ID;
}

/* ── Content projects ──────────────────────────────────────── */
export type Stage =
  | 'idea'
  | 'planning'
  | 'script'
  | 'ready'
  | 'recording'
  | 'editing'
  | 'review'
  | 'scheduled'
  | 'published';

export interface ChecklistItem {
  id: ID;
  label: string;
  done: boolean;
}

export type ShotStatus = 'pending' | 'shot' | 'skipped';
export interface Shot {
  id: ID;
  description: string;
  type: string;
  location: string;
  gear: string;
  status: ShotStatus;
  notes: string;
}

export interface ContentProject extends Entity {
  title: string;
  description: string;
  platformIds: string[];
  format: FormatId | '';
  category: string;
  goal: string;
  stage: Stage;
  priority: Priority;
  publishDate?: DateStr;
  publishTime?: TimeStr;
  recordDate?: DateStr;
  editDate?: DateStr;
  /** Estimated duration in seconds. */
  duration?: number;
  ideaId?: ID;
  tags: string[];
  concept: {
    originalIdea: string;
    objective: string;
    audience: string;
    message: string;
    references: string;
    inspiration: string;
  };
  script: {
    hook: string;
    intro: string;
    body: string;
    keyPoints: string;
    cta: string;
    closing: string;
  };
  shots: Shot[];
  production: ChecklistItem[];
  editing: ChecklistItem[];
  publication: {
    caption: string;
    hashtags: string;
    link: string;
    coverAssetId?: ID;
    thumbnailAssetId?: ID;
  };
  assetIds: ID[];
  /** Set the first time the project reaches the `published` stage. */
  publishedAt?: Timestamp;
  /** First time the project reached each stage — powers weekly/monthly production stats. */
  stageDates: Partial<Record<Stage, Timestamp>>;
}

/* ── Tasks ─────────────────────────────────────────────────── */
export type TaskCategory = 'content' | 'personal' | 'work' | 'learning' | 'business' | 'other';
export type Recurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface Subtask {
  id: ID;
  title: string;
  done: boolean;
}

export interface Task extends Entity {
  title: string;
  description: string;
  category: TaskCategory;
  priority: Priority;
  status: TaskStatus;
  dueDate?: DateStr;
  dueTime?: TimeStr;
  /** Minutes before the due date/time to remind; null = no reminder. */
  reminder: number | null;
  recurrence: Recurrence;
  projectId?: ID;
  subtasks: Subtask[];
  order: number;
  /** Date the task was pinned to "My Day". */
  myDay?: DateStr;
  completedAt?: Timestamp;
}

/* ── Trackers ──────────────────────────────────────────────── */
export type HabitFrequency = 'daily' | 'weekdays' | 'custom' | 'weekly';

export interface Habit extends Entity {
  name: string;
  description: string;
  frequency: HabitFrequency;
  /** Days of week (0 = Sunday) for `custom`. */
  days: number[];
  /** Times per week for `weekly`, target per day otherwise (always 1 for daily habits). */
  target: number;
  color: string;
  reminderTime?: TimeStr;
  archived: boolean;
}

export interface HabitLog {
  id: ID;
  habitId: ID;
  date: DateStr;
  createdAt: Timestamp;
}

export type GoalPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type GoalMetric =
  | 'manual'
  | 'videos_published'
  | 'videos_produced'
  | 'tasks_completed'
  | 'ideas_captured'
  | 'habit_checkins'
  | 'hours_created'
  | 'followers_gained';
export type GoalStatus = 'active' | 'achieved' | 'paused' | 'missed';

export interface Goal extends Entity {
  title: string;
  description: string;
  period: GoalPeriod;
  metric: GoalMetric;
  /** Narrow an automatic metric to a platform (videos / followers). */
  platformId?: string;
  target: number;
  unit: string;
  startDate: DateStr;
  dueDate: DateStr;
  status: GoalStatus;
}

export interface GoalProgress {
  id: ID;
  goalId: ID;
  date: DateStr;
  value: number;
  note: string;
  createdAt: Timestamp;
}

export type WorkActivity = 'planning' | 'scripting' | 'recording' | 'editing' | 'publishing' | 'admin' | 'learning';
export interface TimeLog extends Entity {
  date: DateStr;
  minutes: number;
  activity: WorkActivity;
  projectId?: ID;
  note: string;
}

/* ── Calendar ──────────────────────────────────────────────── */
export type EventType = 'recording' | 'editing' | 'meeting' | 'personal' | 'other';
export interface CalendarEvent extends Entity {
  title: string;
  type: EventType;
  date: DateStr;
  startTime?: TimeStr;
  endTime?: TimeStr;
  projectId?: ID;
  notes: string;
  reminder: number | null;
}

/* ── Analytics ─────────────────────────────────────────────── */
export type AnalyticsSource = 'manual' | 'instagram' | 'youtube' | 'tiktok';
export interface AnalyticsRecord extends Entity {
  projectId?: ID;
  /** Free title when the post is not tracked in Content Studio. */
  title: string;
  platformId: string;
  category: string;
  format: FormatId | '';
  publishedDate: DateStr;
  /** HH:MM local time it went live, when a metrics file says so. */
  publishedTime?: string;
  /** Exact moment it went live (ISO, UTC), for posts imported from a connected account. */
  publishedAt?: Timestamp;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  reach: number;
  followersGained: number;
  /** Where the numbers came from: typed by hand, or imported from a connected account (daily). */
  source: AnalyticsSource;
  /** Id of the post on the platform (imported records only). */
  externalId?: string;
  /** Link to the post (imported records only). */
  url?: string;
}

/* ── Gym (shared with KROO on the computer) ───────────────── */
export interface WorkoutSet {
  reps: number;
  /** 0 = body weight. */
  kg: number;
  /** Seconds, for timed sets (plank, hang…). */
  secs?: number;
  /** false = planned in a live session, not done yet. Missing = done. */
  done?: boolean;
}
export interface WorkoutEntry {
  /** Name as shown (catalog name in the language used, or the person's own). */
  exercise: string;
  /** Catalog id (src/lib/gym.ts) when the exercise is a known one. */
  exerciseId?: string;
  sets: WorkoutSet[];
  note?: string;
}
/** One gym session. Several on the same day are fine (morning + evening). */
export interface Workout extends Entity {
  date: DateStr;
  /** Live session: when it started and (once finished) ended, in ms. */
  startedAt?: number;
  endedAt?: number;
  entries: WorkoutEntry[];
  note: string;
}
export type BodyMetric = 'weight' | 'water' | 'sleep';
/** One value per day and metric (id `metric-date`): kg, ml of water or hours of sleep. */
export interface BodyLog extends Entity {
  date: DateStr;
  metric: BodyMetric;
  value: number;
}
export interface GymSettings {
  /** Rest between sets, seconds. */
  restSec: number;
  /** Water per day, ml. */
  waterGoal: number;
  /** Sleep per night, hours. */
  sleepGoal: number;
  weightGoal?: number;
  /** Habit ticked when a workout is logged (found by name when missing). */
  habitId?: string;
}

/* ── Brand & assets ────────────────────────────────────────── */
export interface Palette {
  id: ID;
  name: string;
  description: string;
  order: number;
}

export interface BrandColor extends Entity {
  paletteId: ID;
  name: string;
  hex: string;
  role: string;
  order: number;
}

export interface ColorCombo extends Entity {
  name: string;
  background: string;
  foreground: string;
  accent?: string;
  note: string;
}

export type AssetType =
  | 'image'
  | 'video'
  | 'audio'
  | 'logo'
  | 'thumbnail'
  | 'cover'
  | 'template'
  | 'graphic'
  | 'document'
  | 'reference'
  | 'font';

export interface AssetFolder {
  id: ID;
  name: string;
  color: string;
  createdAt: Timestamp;
}

export interface Asset extends Entity {
  name: string;
  type: AssetType;
  mime: string;
  size: number;
  /** Key in the binary file store (IndexedDB). */
  blobKey?: string;
  /** Static URL for files that ship with the app (brand originals). */
  src?: string;
  width?: number;
  height?: number;
  folderId?: ID;
  tags: string[];
  projectIds: ID[];
  /** Part of the brand kit. */
  brand: boolean;
  /** Shipped with the app; cannot be deleted. */
  system?: boolean;
  note: string;
}

export type ReferenceKind = 'design' | 'moodboard' | 'photo' | 'inspiration' | 'screenshot' | 'campaign';
export interface VisualReference extends Entity {
  title: string;
  kind: ReferenceKind;
  assetId?: ID;
  url: string;
  notes: string;
  tags: string[];
}

/** Your own brand (not the app's): filled in entirely by you in the Brand Kit. */
export interface BrandProfile {
  name: string;
  tagline: string;
  description: string;
  /** Tone-of-voice keywords. */
  voice: string[];
  logoAssetId?: ID;
  symbolAssetId?: ID;
  /** Colour behind the logo in previews. */
  logoBackground: string;
  doList: string[];
  dontList: string[];
  updatedAt?: Timestamp;
}

export type FontRole = 'display' | 'text' | 'accent' | 'other';
export interface BrandFont extends Entity {
  name: string;
  /** CSS family used to render it: the uploaded file is registered under this name. */
  family: string;
  role: FontRole;
  usage: string;
  /** Uploaded font file in the Asset Library (otf / ttf / woff / woff2). */
  assetId?: ID;
  sample: string;
  order: number;
}

/* ── Settings ──────────────────────────────────────────────── */
export type ThemePref = 'dark' | 'light' | 'system';

export interface Settings {
  theme: ThemePref;
  profile: {
    name: string;
    handle: string;
    role: string;
    avatarAssetId?: ID;
  };
  platforms: PlatformDef[];
  ideaCategories: string[];
  productionTemplate: string[];
  editingTemplate: string[];
  weekStartsOn: 0 | 1;
  sidebarCollapsed: boolean;
  notifications: boolean;
  onboarded: boolean;
  /** Apple-style liquid glass (liquid-glass-react) on floating surfaces. */
  liquidGlass: boolean;
  /** What the creator makes, for whom and how often — set in the first minute, used by Kroo to plan. */
  creator?: CreatorProfile;
  /** Monday-morning notification: «plan your week with Kroo». On unless turned off. */
  weeklyPlanPush?: boolean;
  /** Anonymous, aggregated usage statistics. undefined = not asked yet. */
  usageStats?: boolean;
  /** When KROOPY last asked «are you enjoying it?» (after a video goes live). */
  reviewAskedAt?: Timestamp;
  /** Gym: rest timer, water and sleep goals. */
  gym?: GymSettings;
  /** KROO everywhere in KROOPY: the island, the morning summary, the Sunday review, routines, weather. */
  kroo?: KrooSettings;
  /** Music: a Spotify playlist for each moment (study, workout, recording…). */
  music?: MusicSettings;
}

/** What a mode is for: KROOPY starts it by itself at the right moment (a workout, the focus timer). */
export type MusicModeKey = 'focus' | 'workout' | 'create' | 'chill';
/** A moment with its own music: «Study» → a Spotify playlist. */
export interface MusicMode {
  id: ID;
  name: string;
  emoji: string;
  key?: MusicModeKey;
  /** The Spotify link as pasted, tidied (open.spotify.com/<kind>/<id>). */
  url?: string;
  kind?: 'playlist' | 'album' | 'track' | 'artist' | 'show' | 'episode';
  /** Spotify id (22 characters). */
  sid?: string;
  /** Name and cover from Spotify, saved when the link was added. */
  title?: string;
  cover?: string;
  /** What else starts with the mode («KROO, study mode» or Start): the focus timer, a gym workout, or
      nothing. undefined = the starting mode's default (by `key`), else nothing. */
  timer?: MusicModeTimer;
  /** Focus timer length (minutes) and what the minutes count as. */
  minutes?: number;
  activity?: WorkActivity;
  /** More phrases for KROO («time to study»). «<name> mode» always works. */
  phrases?: string[];
}
export type MusicModeTimer = 'none' | 'focus' | 'workout';
export interface MusicSettings {
  /** undefined = the starting modes (Study, Workout, Create, Chill), until you change something. */
  modes?: MusicMode[];
  /** Start this mode when a workout starts ('' = never). Default: the workout mode. */
  onWorkout?: string;
  /** Start this mode with the focus timer ('' = never). Default: the study mode. */
  onFocus?: string;
}

export type RoutineStepType = 'open_page' | 'open_web' | 'focus' | 'workout' | 'task' | 'habit' | 'reminder' | 'plan_day' | 'summary' | 'say' | 'music';
/** One step of a routine. `text`: page, address, task, habit or phrase; `n`: minutes; `action`: start/stop. */
export interface RoutineStep {
  type: RoutineStepType;
  text?: string;
  n?: number;
  action?: 'start' | 'stop';
}
/** Say a phrase («modo grabar») and KROO does several things in a row — recognised on the device, no AI. */
export interface Routine {
  id: ID;
  name: string;
  /** Other phrases that start it (besides its name). */
  phrases: string[];
  steps: RoutineStep[];
  on: boolean;
  lastRun?: Timestamp;
  template?: string;
}
export interface KrooSettings {
  /** The floating KROO island on every page (on unless turned off). */
  island?: boolean;
  /** Morning summary: push notification + KROO on the island when you open the app. */
  briefing?: boolean;
  /** «HH:mm», default 08:30. */
  briefingTime?: string;
  /** KROO reads the summary out loud when you open KROOPY after that time. */
  briefingVoice?: boolean;
  /** Sunday evening «Your week» review (on unless turned off). */
  weekReview?: boolean;
  /** Last day the morning summary was shown on screen (yyyy-MM-dd), so it shows once. */
  briefingShown?: string;
  /** Last week reviewed on screen (Monday yyyy-MM-dd). */
  reviewShown?: string;
  /** City for the weather («Madrid»). */
  city?: string;
  /** Phrase routines. undefined = the templates. */
  routines?: Routine[];
}

export type CreatorGoal = 'grow' | 'monetize' | 'consistency' | 'brand';
export interface CreatorProfile {
  niche: string;
  audience: string;
  goal: CreatorGoal;
  /** Main platforms (ids from Settings.platforms). */
  platformIds: string[];
  /** Videos to publish per week (1–14). */
  weeklyTarget: number;
  updatedAt: Timestamp;
}

export interface DB {
  version: number;
  ideas: Idea[];
  projects: ContentProject[];
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  goals: Goal[];
  goalProgress: GoalProgress[];
  timeLogs: TimeLog[];
  events: CalendarEvent[];
  analytics: AnalyticsRecord[];
  workouts: Workout[];
  bodyLogs: BodyLog[];
  assets: Asset[];
  folders: AssetFolder[];
  palettes: Palette[];
  colors: BrandColor[];
  combos: ColorCombo[];
  references: VisualReference[];
  brandFonts: BrandFont[];
  brand: BrandProfile;
  settings: Settings;
  /** Reminder keys already delivered, so each fires once. */
  firedReminders: Record<string, number>;
}

export type Collection = Exclude<keyof DB, 'version' | 'settings' | 'firedReminders' | 'brand'>;
export type RecordOf<C extends Collection> = DB[C][number];
