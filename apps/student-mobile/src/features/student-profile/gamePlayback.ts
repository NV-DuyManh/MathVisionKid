import { createContext } from 'react';

/** One route owns its playback grant; clocks and saved games never cross accounts. */
export class GamePlayback {
  private listeners = new Set<() => void>();
  private suspended = true;
  private playing = true;
  private controls?: { pause: () => void; resume: () => void };
  private exit?: () => void;
  private granted = false;
  private pauseRequested = false;
  private presentationPaused = false;
  private saveError: string | null = null;
  private grants = new Set<{ resolve: () => void; reject: (error: Error) => void }>();
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSuspended = () => this.suspended;
  getPlaying = () => this.playing;
  getPaused = () => this.pauseRequested;
  getSaveError = () => this.saveError;
  setSaveError(value: string | null) { this.saveError = value; this.listeners.forEach(fn => fn()); }
  getPresentationPaused = () => this.presentationPaused;
  setPresentationPaused(value: boolean) { if (value !== this.presentationPaused) { this.presentationPaused = value; if (value) this.pause(); this.listeners.forEach(fn => fn()); } }
  setSuspended(value: boolean) { if (value !== this.suspended) { this.suspended = value; this.listeners.forEach(fn => fn()); } }
  setPlaying(value: boolean) { if (value !== this.playing) { this.playing = value; this.listeners.forEach(fn => fn()); } }
  setGranted(value: boolean) { this.granted = value; if (value) { this.grants.forEach(waiter => waiter.resolve()); this.grants.clear(); } }
  ensureGrant() {
    this.setPlaying(true);
    return this.granted ? Promise.resolve() : new Promise<void>((resolve, reject) => this.grants.add({ resolve, reject }));
  }
  failGrant() { this.grants.forEach(waiter => waiter.reject(new Error('Chưa xác minh được thời gian chơi.'))); this.grants.clear(); }
  registerControls(controls: { pause: () => void; resume: () => void }) {
    this.controls = controls;
    return () => { if (this.controls === controls) this.controls = undefined; };
  }
  registerExit(exit: () => void) { this.exit = exit; return () => { if (this.exit === exit) this.exit = undefined; }; }
  pause(forExit = false) {
    this.pauseRequested = true;
    this.setSuspended(true);
    this.failGrant();
    if (!forExit) this.controls?.pause();
    this.listeners.forEach(fn => fn());
  }
  resume() { this.controls?.resume(); this.pauseRequested = false; this.listeners.forEach(fn => fn()); }
  leave(fallback: () => void) { if (this.exit) this.exit(); else fallback(); }
}

export const GamePlaybackContext = createContext<GamePlayback | null>(null);
