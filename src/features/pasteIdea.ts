/* «Paste as idea»: what you copied — a text or a link — becomes an idea in the inbox, in one tap.
   The clipboard is read only when you tap the button (the browser asks the first time), never in the background. */
import { $t } from '@/lib/i18n';
import { newIdea } from '@/lib/factories';
import { useStore } from '@/lib/store';
import { openModal, toast } from '@/lib/ui';

const URL_RE = /^https?:\/\/\S+$/i;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function firstLine(text: string) {
  const line = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';
  return clip(line.replace(/\s+/g, ' '), 110);
}

function linkTitle(url: string) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    const path = decodeURIComponent(u.pathname).replace(/[-_/]+/g, ' ').trim();
    return clip(`${host}${path ? `: ${path}` : ''}`, 110);
  } catch {
    return clip(url, 110);
  }
}

/** The idea a copied text or link becomes (exported for tests). */
export function ideaFromText(raw: string) {
  const text = raw.trim().slice(0, 8000);
  if (URL_RE.test(text)) return { title: linkTitle(text), description: '', reference: text };
  const title = firstLine(text);
  return { title, description: text.replace(/\s+/g, ' ') === title ? '' : text, reference: '' };
}

/** Call it straight from a click (no await before it): browsers only let a page read the clipboard during a tap. */
export function pasteAsIdea() {
  if (!navigator.clipboard?.readText) {
    toast($t('This browser can’t read the clipboard'), { tone: 'info', description: $t('Paste it into a new idea instead.') });
    openModal({ kind: 'idea' });
    return;
  }
  navigator.clipboard
    .readText()
    .then((raw) => {
      if (!raw.trim()) {
        toast($t('Nothing copied'), { tone: 'info', description: $t('Copy a text or a link first, then tap «Paste as idea».') });
        return;
      }
      const idea = newIdea(ideaFromText(raw));
      useStore.getState().insert('ideas', idea);
      toast($t('Saved as an idea'), { description: idea.title, action: { label: $t('Open'), run: () => openModal({ kind: 'idea', id: idea.id }) } });
    })
    .catch(() => {
      toast($t('KROOPY can’t read what you copied'), { tone: 'error', description: $t('Allow clipboard access for this site, or paste it into a new idea.') });
    });
}
