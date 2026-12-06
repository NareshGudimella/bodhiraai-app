import { Colors } from '../theme';
import type { IconName } from '../components/common/Icon';

/** "Riya Sharma" → "R". Falls back to a neutral glyph. */
export function initials(name?: string | null): string {
  if (!name) return '?';
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : '?';
}

/** A soft, translucent background derived from a subject's hex color. */
export function subjectTint(color?: string | null): string {
  if (color && /^#([0-9a-fA-F]{6})$/.test(color)) return `${color}1A`; // ~10% alpha
  return Colors.primaryLight;
}

/** Subject accent color with a safe fallback to the brand gold. */
export function subjectColor(color?: string | null): string {
  if (color && /^#([0-9a-fA-F]{3,8})$/.test(color)) return color;
  return Colors.primary;
}

/**
 * Maps a subject (by its backend icon/emoji or name) to one of our flat
 * `Icon` names. Falls back to a book. Used wherever a subject is shown with an
 * accent tile, so the app stays on the bundled flat-icon set instead of emoji.
 */
export function subjectIconName(raw?: string | null): IconName {
  const v = (raw || '').toLowerCase();
  if (/chem|⚗|🧪|🧫/.test(v)) return 'flask';
  if (/phys|⚛|🧲|🔭/.test(v)) return 'microscope';
  if (/🔬/.test(v)) return 'microscope';
  if (/math|algebra|geometr|trig|calc|📐|➗|🔢|📏|🧮/.test(v)) return 'calculator';
  if (/bio|🧬|🌱|🍃/.test(v)) return 'flask';
  if (/comp|coding|code|💻|🖥/.test(v)) return 'desktop';
  if (/social|history|civic|geograph|🌍|🌏|🌎|🗺|🏛/.test(v)) return 'school';
  if (/sci/.test(v)) return 'microscope';
  if (/eng|lang|hindi|literat|grammar|📖|✍|📝|📚/.test(v)) return 'book';
  return 'book';
}

// Dates and times: use the locale-aware helpers in src/screens/student/studentFormat.ts.

/** "9m", "45s" passthrough or derive from seconds. */
export function durationLabel(label?: string | null, seconds?: number | null): string {
  if (label) return label;
  if (seconds == null) return '';
  if (seconds < 60) return `${seconds}s`;
  return `${Math.round(seconds / 60)}m`;
}
