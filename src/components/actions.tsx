import {
  AudioLines,
  BarChart3,
  CalendarPlus,
  Clapperboard,
  ClipboardPaste,
  Dumbbell,
  Flag,
  Lightbulb,
  ListPlus,
  Mic,
  Repeat,
  Timer,
  Upload,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import { pasteAsIdea } from '@/features/pasteIdea';
import { openModal } from '@/lib/ui';

/** Client-side navigation from outside React Router (the router listens to popstate). */
const go = (to: string) => {
  window.history.pushState({}, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

import { $t } from '@/lib/i18n';
export interface QuickAction {
  id: string;
  label: string;
  sub: string;
  icon: LucideIcon;
  key?: string;
  run: () => void;
}

export const QUICK_ACTIONS: QuickAction[] = [
  {
    id: 'kroo',
    label: $t('Talk to KROO'),
    sub: $t('Ask, log or plan out loud'),
    icon: AudioLines,
    run: () => {
      void import('@/lib/kroo').then((m) => m.unlockAudio());
      go('/kroo?listen=1');
    },
  },
  { id: 'idea', label: $t("New idea"), sub: $t("Capture it before it’s gone"), icon: Lightbulb, key: 'I', run: () => openModal({ kind: 'idea' }) },
  { id: 'paste', label: $t('Paste as idea'), sub: $t('What you copied, saved as an idea'), icon: ClipboardPaste, run: pasteAsIdea },
  { id: 'voice', label: $t('Voice idea'), sub: $t('Say it, Kroo writes it down'), icon: Mic, run: () => void import('@/features/voice').then((m) => m.openVoiceCapture()) },
  { id: 'plan', label: $t('Plan my week'), sub: $t('Kroo plans this week’s videos'), icon: Wand2, run: () => void import('@/features/planner').then((m) => m.openPlanner('week')) },
  { id: 'video', label: $t("New video"), sub: $t("Start a production"), icon: Clapperboard, key: 'V', run: () => openModal({ kind: 'project' }) },
  { id: 'task', label: $t("New task"), sub: $t("Personal or professional"), icon: ListPlus, key: 'T', run: () => openModal({ kind: 'task' }) },
  { id: 'event', label: $t("New event"), sub: $t("Recording, edit, meeting…"), icon: CalendarPlus, key: 'E', run: () => openModal({ kind: 'event' }) },
  { id: 'workout', label: $t('Start workout'), sub: $t('A target for every set'), icon: Dumbbell, run: () => go('/gym?start=1') },
  { id: 'habit', label: $t("New habit"), sub: $t("Build consistency"), icon: Repeat, run: () => openModal({ kind: 'habit' }) },
  { id: 'goal', label: $t("New goal"), sub: $t("Daily to yearly"), icon: Flag, run: () => openModal({ kind: 'goal' }) },
  { id: 'stats', label: $t("Log statistics"), sub: $t("Record a post’s numbers"), icon: BarChart3, run: () => openModal({ kind: 'stats' }) },
  { id: 'upload', label: $t("Upload asset"), sub: $t("Images, video, audio, docs"), icon: Upload, key: 'U', run: () => openModal({ kind: 'upload' }) },
  { id: 'time', label: $t("Log time"), sub: $t("Track hours creating"), icon: Timer, run: () => openModal({ kind: 'timelog' }) },
];
