/** Tracks only reactions that actually started, for one viewer lifetime. */
export class CrowdCueDelivery {
  private epoch = 0;
  private played = new Set<string>();
  private pending = new Map<string, symbol>();
  private lastAttempt = new Map<string, number>();

  reset(): void {
    this.invalidate();
    this.played.clear();
  }

  /** Hide, pause and release invalidate pending async results, not played cues. */
  invalidate(): void {
    this.epoch++;
    this.pending.clear();
    this.lastAttempt.clear();
  }

  hasPending(): boolean {
    return this.pending.size > 0;
  }

  async deliver(key: string, positionMs: number, start: () => Promise<boolean>): Promise<boolean> {
    if (!Number.isFinite(positionMs) || this.played.has(key) || this.pending.has(key)) return false;
    const previous = this.lastAttempt.get(key);
    if (previous !== undefined && Math.abs(positionMs - previous) < 1000) return false;
    this.lastAttempt.set(key, positionMs);
    const epoch = this.epoch;
    const token = Symbol(key);
    this.pending.set(key, token);
    try {
      const started = await start();
      if (epoch !== this.epoch || this.pending.get(key) !== token || !started) return false;
      this.played.add(key);
      return true;
    } catch {
      return false;
    } finally {
      if (this.pending.get(key) === token) this.pending.delete(key);
    }
  }
}
