export function mfaChallengeRequired(levels: {
  currentLevel?: string | null;
  nextLevel?: string | null;
} | null): boolean {
  if (!levels) return false;
  return levels.nextLevel === 'aal2' && levels.currentLevel !== 'aal2';
}
