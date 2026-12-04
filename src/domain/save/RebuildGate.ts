/**
 * One queued rebuild at a time. The scene asks before it restarts; while one is waiting, input and
 * frames leave the old village alone, and the rebuild itself `take`s the flag when it starts.
 */
export class RebuildGate {
  private queued = false

  /** True when this call queued the rebuild, false when one is already waiting. */
  request(): boolean {
    if (this.queued) return false
    this.queued = true
    return true
  }

  get pending(): boolean {
    return this.queued
  }

  /** True once per queued rebuild; clears it. */
  take(): boolean {
    const was = this.queued
    this.queued = false
    return was
  }
}
