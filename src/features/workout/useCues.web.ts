import { Asset } from 'expo-asset';
import { useCallback, useEffect } from 'react';
import { audioContext, wakeAudio } from './webAudio';

export type Cue = 'work' | 'rest' | 'count' | 'tick' | 'tock' | 'done';
type Sound = Cue | 'vamos' | 'lograste';

const SOUNDS: Record<Sound, number> = {
  work: require('../../../assets/sounds/work.wav'),
  rest: require('../../../assets/sounds/rest.wav'),
  count: require('../../../assets/sounds/count.wav'),
  tick: require('../../../assets/sounds/tick.wav'),
  tock: require('../../../assets/sounds/tock.wav'),
  done: require('../../../assets/sounds/done.wav'),
  vamos: require('../../../assets/sounds/vamos.wav'),
  lograste: require('../../../assets/sounds/lograste.wav'),
};

// En Safari la voz del navegador falla y corta el audio: se usan frases grabadas.
const VOICE: Record<string, Sound> = { '¡Vamos!': 'vamos', '¡Lo lograste!': 'lograste' };

const buffers: Partial<Record<Sound, AudioBuffer>> = {};
let loading = false;

async function loadSounds() {
  const ctx = audioContext();
  if (loading || !ctx) return;
  loading = true;
  await Promise.all(
    (Object.keys(SOUNDS) as Sound[]).map(async (sound) => {
      const asset = await Asset.fromModule(SOUNDS[sound]).downloadAsync();
      const data = await fetch(asset.localUri ?? asset.uri).then((r) => r.arrayBuffer());
      buffers[sound] = await ctx.decodeAudioData(data);
    }),
  );
}

function unlock() {
  wakeAudio();
  loadSounds().catch(() => {
    loading = false;
  });
}

function playSound(sound: Sound) {
  const buffer = buffers[sound];
  const ctx = audioContext();
  if (!buffer || !ctx) return;
  wakeAudio();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
}

// Vibración (solo Android: iPhone no deja vibrar desde el navegador). Con el teléfono en el suelo un
// pulso corto no se siente: los cambios de fase vibran largo y cada número del 3-2-1, corto.
const BUZZ: Partial<Record<Cue, number | number[]>> = {
  work: 500,
  rest: [220, 120, 220],
  count: 90,
  done: [300, 150, 300, 150, 600],
};

function vibrate(cue: Cue) {
  const pattern = BUZZ[cue];
  if (pattern == null || typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // El navegador no lo permite: se sigue solo con el sonido.
  }
}

const TOUCH_EVENTS = ['touchend', 'click'] as const;

// Avisos del entrenamiento en el navegador: mismos sonidos que en el teléfono.
export function useCues(enabled: boolean) {
  useEffect(() => {
    // En captura: los botones detienen el evento antes de que llegue al documento.
    TOUCH_EVENTS.forEach((name) => document.addEventListener(name, unlock, true));
    return () => TOUCH_EVENTS.forEach((name) => document.removeEventListener(name, unlock, true));
  }, []);

  const play = useCallback(
    (cue: Cue) => {
      if (!enabled) return;
      playSound(cue);
      vibrate(cue);
    },
    [enabled],
  );

  // Solo la vibración, para cuando el sonido ya viene por otro lado (la pista del temporizador).
  const buzz = useCallback(
    (cue: Cue) => {
      if (enabled) vibrate(cue);
    },
    [enabled],
  );

  const say = useCallback(
    (text: string) => {
      if (enabled && VOICE[text]) playSound(VOICE[text]);
    },
    [enabled],
  );

  return { play, say, buzz };
}
