"use client";

// Per-device choices for on-screen alerts: the sound, and (through the browser) desktop pop-ups.

const SOUND_KEY = "alert-sound";

export const soundOn = () => {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
};

export function setSound(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // Without storage the choice just lasts until the page is reloaded.
  }
}

let context: AudioContext | null = null;

// Browsers only allow sound after the person has used the page, so the audio context is
// created on their first click or key press.
if (typeof window !== "undefined") {
  const unlock = () => {
    try {
      context ??= new AudioContext();
      void context.resume();
    } catch {
      // No audio on this device.
    }
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

/** A short two-note chime. Silent if sound is off or the browser hasn't allowed audio yet. */
export function playChime(force = false) {
  if (!context || context.state !== "running" || (!force && !soundOn())) return;
  const start = context.currentTime;
  [[880, 0], [1318, 0.16]].forEach(([freq, offset]) => {
    const osc = context!.createOscillator();
    const gain = context!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.45);
    osc.connect(gain).connect(context!.destination);
    osc.start(start + offset);
    osc.stop(start + offset + 0.5);
  });
}
