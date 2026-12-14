// Iconos Lucide (los mismos que usa KROOPY), por nombre.
import { Calendar, Check, Download, Flame, Moon, Pause, Pin, Play, Plus, RotateCcw, Search, SkipForward, Sun, Timer, Trash2, Upload, type LucideIcon } from 'lucide-react';

const map: Record<string, LucideIcon> = {
  plus: Plus,
  trash: Trash2,
  check: Check,
  play: Play,
  pause: Pause,
  reset: RotateCcw,
  skip: SkipForward,
  pin: Pin,
  search: Search,
  flame: Flame,
  focus: Timer,
  download: Download,
  upload: Upload,
  sun: Sun,
  moon: Moon,
  calendar: Calendar,
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const C = map[name] ?? Check;
  return <C size={size} strokeWidth={name === 'check' ? 3 : 2} aria-hidden />;
}
