import type { BlockType, KettlebellGuide } from './schema';

export const ROLE_LABELS = { A: 'A · Potencia', B: 'B · Fuerza', C: 'C · Remate' } as const;

export const BLOCK_LABELS: Record<BlockType, string> = {
  warmup: 'Calentamiento',
  prehab: 'Cuidado y movilidad',
  main_strength: 'Fuerza',
  cooldown: 'Estiramiento',
};

export const GRIP_LABELS: Record<KettlebellGuide['grip'], string> = {
  two_hand_horns: 'Dos manos por los cuernos',
  two_hand_handle: 'Dos manos en el asa',
  one_hand_handle: 'Una mano en el asa',
  rack: 'Posición de rack',
  bottoms_up: 'Invertida (base arriba)',
};
