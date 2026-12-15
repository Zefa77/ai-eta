export function playChime(
  kind: 'completed' | 'waiting',
  muted: boolean
): void {
  if (muted) return;
  if (!process.stdout.isTTY) return;
  // Subtle terminal bell (single gentle chime on completion or waiting_for_user)
  if (kind === 'completed' || kind === 'waiting') {
    process.stdout.write('\x07');
  }
}
