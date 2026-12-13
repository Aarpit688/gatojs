const MILLISECONDS_PER_MINUTE = 60_000;

export const ENDING_SOON_MINUTES = 5;

export function remainingMinutes(expiresAt: Date, now: Date): number {
  const minutes = Math.ceil(
    (expiresAt.getTime() - now.getTime()) / MILLISECONDS_PER_MINUTE,
  );
  return Math.max(0, minutes);
}
