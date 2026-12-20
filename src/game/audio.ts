export type AudioBus = {
  unlock: () => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  release: () => void;
  bounce: () => void;
  bat: (perfect: boolean) => void;
  stumps: () => void;
  howzat: () => void;
  four: () => void;
  six: () => void;
  ui: () => void;
  crowdBed: (on: boolean) => void;
};

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createAudio(): AudioBus {
  let ctx: AudioContext | null = null;
  let muted = false;
  let crowd: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  function ac(): AudioContext | null {
    if (muted) return null;
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  function envGain(context: AudioContext, peak: number, attack: number, decay: number): GainNode {
    const g = context.createGain();
    const t = context.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(context.destination);
    return g;
  }

  function burst(peak: number, dur: number, freq: number, type: BiquadFilterType, q = 1): void {
    const context = ac();
    if (!context) return;
    const src = context.createBufferSource();
    src.buffer = noiseBuffer(context, dur);
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = envGain(context, peak, 0.004, dur);
    src.connect(filter);
    filter.connect(g);
    src.start();
    src.stop(context.currentTime + dur + 0.02);
  }

  function tone(freq: number, dur: number, peak: number, type: OscillatorType, slide = 0): void {
    const context = ac();
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    const t = context.currentTime;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    const g = envGain(context, peak, 0.008, dur);
    osc.connect(g);
    osc.start();
    osc.stop(t + dur + 0.02);
  }

  function shout(text: string): void {
    if (muted || typeof speechSynthesis === "undefined") return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05;
      u.pitch = 0.7;
      u.volume = 0.85;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      /* optional */
    }
  }

  return {
    unlock() {
      ac();
    },
    setMuted(next: boolean) {
      muted = next;
      if (muted && crowd) crowd.gain.gain.value = 0;
      if (muted && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    },
    isMuted() {
      return muted;
    },
    release() {
      burst(0.08, 0.08, 900, "bandpass", 0.8);
    },
    bounce() {
      burst(0.22, 0.09, 180, "lowpass", 0.7);
      tone(90, 0.08, 0.08, "sine", -30);
    },
    bat(perfect: boolean) {
      burst(perfect ? 0.55 : 0.32, perfect ? 0.12 : 0.08, perfect ? 2100 : 1400, "bandpass", 1.4);
      tone(perfect ? 190 : 140, 0.09, perfect ? 0.16 : 0.09, "triangle", -40);
      if (perfect) tone(420, 0.07, 0.06, "sine", 80);
    },
    stumps() {
      burst(0.4, 0.28, 700, "bandpass", 0.6);
      tone(240, 0.16, 0.08, "square", -120);
      tone(160, 0.2, 0.06, "sawtooth", -40);
    },
    howzat() {
      burst(0.28, 0.45, 600, "bandpass", 0.5);
      tone(180, 0.22, 0.1, "sawtooth", 90);
      shout("Howzat!");
    },
    four() {
      burst(0.32, 0.7, 800, "bandpass", 0.4);
      tone(392, 0.16, 0.08, "triangle");
      tone(523, 0.18, 0.07, "triangle");
      tone(659, 0.28, 0.08, "triangle");
    },
    six() {
      burst(0.42, 1.1, 700, "bandpass", 0.35);
      tone(330, 0.18, 0.08, "square");
      tone(494, 0.2, 0.08, "triangle");
      tone(659, 0.22, 0.08, "triangle");
      tone(784, 0.4, 0.1, "triangle");
      shout("Six!");
    },
    ui() {
      tone(520, 0.06, 0.05, "sine", 40);
    },
    crowdBed(on: boolean) {
      const context = ac();
      if (!context) return;
      if (!crowd) {
        const src = context.createBufferSource();
        src.buffer = noiseBuffer(context, 2);
        src.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 500;
        filter.Q.value = 0.4;
        const gain = context.createGain();
        gain.gain.value = 0;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(context.destination);
        src.start();
        crowd = { src, gain };
      }
      crowd.gain.gain.setTargetAtTime(on && !muted ? 0.025 : 0, context.currentTime, 0.2);
    },
  };
}
