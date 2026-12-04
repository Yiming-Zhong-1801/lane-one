const VIBRATION_PATTERN = [200, 100, 200];

/** Call from a tap handler: phones only allow sound that a tap started. Null where audio isn't available. */
export function createAudioContext(): AudioContext | null {
  try {
    return new AudioContext();
  } catch {
    return null;
  }
}

/**
 * Vibrates (where the phone supports it) and, unless muted, beeps twice. Browsers refuse to vibrate
 * until the user has tapped the page since it loaded, such as right after reopening the app mid-swim,
 * so it only asks when vibrating is allowed.
 */
export function signalTimeUp(audio: AudioContext | null, muted: boolean): void {
  const mayVibrate = navigator.userActivation?.hasBeenActive ?? true;
  if ("vibrate" in navigator && mayVibrate) navigator.vibrate(VIBRATION_PATTERN);
  if (muted || !audio) return;
  void audio.resume();
  const start = audio.currentTime;
  playTone(audio, start);
  playTone(audio, start + 0.3);
}

function playTone(audio: AudioContext, startTime: number): void {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.3, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.2);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.2);
}
