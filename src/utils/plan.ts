/**
 * Bodhira — subscription helpers.
 *
 * Small utilities around a user's billing plan: how many days remain in the
 * current cycle. Drives the "X days left" countdowns on the
 * student Home banner and Profile plan card.
 */
const DAY = 24 * 60 * 60 * 1000;

/** Whole days until `expiresAt` (>= 0), or null when there's no expiry. */
export const planDaysLeft = (expiresAt: string | null | undefined): number | null => {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.ceil(ms / DAY));
};
