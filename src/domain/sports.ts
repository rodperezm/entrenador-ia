import { clockDate } from './clock';
import { RESTRICTION_FLAGS, type RestrictionFlagId } from './catalog';
import type { DayConfig, DayOfWeek } from './schema';

// Otros deportes que la persona practica (pádel, fútbol…). La semana de Fuerza se arma alrededor
// de ellos. Las reglas no van por deporte sino por lo que cada uno carga: así sumar un deporte es
// solo describirlo.

export type Sport = NonNullable<DayConfig['sport']>;
export type SportLoad = 'legs' | 'impact' | 'shoulder' | 'grip' | 'rotation';
export type SportIntensity = Sport['intensity'];
export type SportTiming = Sport['timing'];

export const SPORT_LOAD_LABELS: Record<SportLoad, string> = {
  legs: 'Piernas',
  impact: 'Impacto o saltos',
  shoulder: 'Hombro',
  grip: 'Agarre',
  rotation: 'Rotación del tronco',
};

// Lista para partir, pensada para Chile y Sudamérica (29-11-2026).
export const SPORTS: { id: string; name: string; loads: SportLoad[] }[] = [
  { id: 'padel', name: 'Pádel', loads: ['legs', 'shoulder', 'grip', 'rotation'] },
  { id: 'football', name: 'Fútbol', loads: ['legs', 'impact'] },
  { id: 'running', name: 'Correr', loads: ['legs', 'impact'] },
  { id: 'hiking', name: 'Caminata o senderismo', loads: ['legs'] },
  { id: 'cycling', name: 'Ciclismo', loads: ['legs'] },
  { id: 'tennis', name: 'Tenis', loads: ['legs', 'shoulder', 'grip', 'rotation'] },
  { id: 'basketball', name: 'Básquetbol', loads: ['legs', 'impact'] },
  { id: 'volleyball', name: 'Vóleibol', loads: ['legs', 'impact', 'shoulder'] },
  { id: 'swimming', name: 'Natación', loads: ['shoulder'] },
  { id: 'martial_arts', name: 'Artes marciales', loads: ['legs', 'grip', 'rotation'] },
  { id: 'group_class', name: 'Clase grupal o baile', loads: ['legs', 'impact'] },
  { id: 'yoga', name: 'Yoga o pilates', loads: [] },
  { id: 'climbing', name: 'Escalada', loads: ['grip', 'shoulder'] },
  { id: 'surf', name: 'Surf', loads: ['shoulder', 'rotation'] },
  { id: 'other', name: 'Otro', loads: [] },
];
const SPORT_BY_ID = new Map(SPORTS.map((s) => [s.id, s]));

export const SPORT_INTENSITY_LABELS: Record<SportIntensity, string> = { easy: 'suave', normal: 'normal', hard: 'intenso' };
export const SPORT_TIMING_LABELS: Record<SportTiming, string> = {
  before: 'antes de la Fuerza',
  after: 'después de la Fuerza',
  apart: 'separado de la Fuerza por varias horas',
};

export const sportName = (s: Sport) => SPORT_BY_ID.get(s.id)?.name ?? 'Otro deporte';
export const sportLoads = (s: Sport): SportLoad[] => (s.id === 'other' ? (s.loads ?? []) : (SPORT_BY_ID.get(s.id)?.loads ?? []));

const DAY_ORDER: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Lunes (AAAA-MM-DD) de la semana de `now`.
export const sportWeekKey = (now = clockDate()) =>
  iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));

// El deporte del día, si va esta semana: los que se repiten van siempre; los puntuales, solo su semana.
export function activeSport(cfg: DayConfig | undefined, now = clockDate()): Sport | null {
  const s = cfg?.sport;
  if (!s) return null;
  return s.repeat || s.week === sportWeekKey(now) ? s : null;
}

// Un deporte nuevo, con sus campos en el orden del esquema (la huella del día depende del orden).
export function newSport(id: string, now = clockDate()): Sport {
  return { id, minutes: 60, intensity: 'normal', timing: 'apart', repeat: false, week: sportWeekKey(now) };
}
export function withSport(s: Sport, patch: Partial<Sport>, now = clockDate()): Sport {
  const next = { ...s, ...patch };
  return {
    id: next.id,
    minutes: next.minutes,
    intensity: next.intensity,
    timing: next.timing,
    repeat: next.repeat,
    ...(next.repeat ? {} : { week: next.week ?? sportWeekKey(now) }),
    ...(next.id === 'other' ? { loads: next.loads ?? [] } : {}),
  };
}

// Días vecinos. Un deporte que se repite cada semana también afecta el domingo anterior al lunes.
function neighbor(days: DayConfig[], day: DayOfWeek, step: 1 | -1, now: Date) {
  const i = DAY_ORDER.indexOf(day) + step;
  const wraps = i < 0 || i > 6;
  const other = days.find((d) => d.day === DAY_ORDER[(i + 7) % 7]);
  const sport = activeSport(other, now);
  return wraps && !sport?.repeat ? null : sport;
}

const loadsLegs = (s: Sport | null) =>
  !!s && s.intensity !== 'easy' && sportLoads(s).some((l) => l === 'legs' || l === 'impact');

// ¿Este día de Fuerza debe ir sin piernas? El mismo día de un deporte de piernas, el día antes (para
// llegar entero) y el día después de uno intenso.
export function avoidsLegs(days: DayConfig[], day: DayOfWeek, now = clockDate()): boolean {
  const cfg = days.find((d) => d.day === day);
  const next = neighbor(days, day, 1, now);
  const prev = neighbor(days, day, -1, now);
  return loadsLegs(activeSport(cfg, now)) || loadsLegs(next) || (loadsLegs(prev) && prev!.intensity === 'hard');
}

// Movimientos que se evitan en la Fuerza del mismo día (salvo que estén separados por varias horas):
// no cansar lo que el deporte necesita, o lo que ya cansó. Con el deporte antes, tampoco balísticos.
// El agarre no se prohíbe: casi todo con kettlebell lo usa (dejaría el día sin Fuerza). Va como
// indicación en palabras: sin agotarlo.
const LOAD_FLAGS: Record<SportLoad, RestrictionFlagId[]> = {
  legs: [],
  impact: ['jumping', 'high_impact'],
  shoulder: ['overhead'],
  grip: [],
  rotation: ['spinal_rotation_loaded'],
};
export function sportFlags(cfg: DayConfig | undefined, now = clockDate()): RestrictionFlagId[] {
  const s = activeSport(cfg, now);
  if (!s || s.intensity === 'easy' || s.timing === 'apart' || !cfg?.blocks.main.enabled) return [];
  const flags = sportLoads(s).flatMap((l) => LOAD_FLAGS[l]);
  return [...new Set(s.timing === 'before' ? [...flags, 'ballistic' as const] : flags)];
}

// Deporte de agarre el mismo día, no separado por horas: sin remate de brazos (antebrazo descansado).
export function sportGripDay(cfg: DayConfig | undefined, now = clockDate()): boolean {
  const s = activeSport(cfg, now);
  return !!s && s.intensity !== 'easy' && s.timing !== 'apart' && !!cfg?.blocks.main.enabled && sportLoads(s).includes('grip');
}

// Tope de exigencia de la Fuerza del mismo día.
export function sportIntensityCap(cfg: DayConfig | undefined, now = clockDate()): 'moderate' | 'light' | null {
  const s = activeSport(cfg, now);
  if (!s || s.intensity === 'easy' || !cfg?.blocks.main.enabled) return null;
  if (s.timing === 'apart') return s.intensity === 'hard' ? 'moderate' : null;
  return s.intensity === 'hard' ? 'light' : 'moderate';
}

export const sportLabel = (s: Sport) =>
  `${sportName(s)} · ${s.minutes} min · ${SPORT_INTENSITY_LABELS[s.intensity]}`;

// En palabras, para la persona y para la IA: qué deporte hay y cómo cambia la Fuerza de este día.
export function sportGuide(days: DayConfig[], day: DayOfWeek, now = clockDate()): string | null {
  const cfg = days.find((d) => d.day === day);
  const s = activeSport(cfg, now);
  const next = neighbor(days, day, 1, now);
  const prev = neighbor(days, day, -1, now);
  const strength = !!cfg?.active && cfg.blocks.main.enabled;
  const parts: string[] = [];
  if (s) {
    const when = strength ? `, ${SPORT_TIMING_LABELS[s.timing]}` : '';
    parts.push(`Hoy: ${sportName(s).toLowerCase()} ${s.minutes} min (${SPORT_INTENSITY_LABELS[s.intensity]})${when}.`);
    if (strength && s.intensity !== 'easy') {
      const flags = sportFlags(cfg, now);
      const grip = sportLoads(s).includes('grip') ? ' Sin agotar el agarre ni el antebrazo: sin remate de brazos.' : '';
      const avoid = `${flags.length ? ` Se evita: ${flags.map((f) => RESTRICTION_FLAGS[f].toLowerCase()).join(', ')}.` : ''}${grip}`;
      parts.push(
        s.timing === 'before'
          ? `Llegas con cansancio: Fuerza más liviana, nada técnico ni balístico.${avoid}`
          : s.timing === 'after'
            ? `Después juegas: Fuerza más corta, sin cansar lo que vas a necesitar.${avoid}`
            : 'Van separados por varias horas: basta con no cargar fuerte la misma zona.',
      );
    }
  }
  if (strength && loadsLegs(next)) parts.push(`Mañana: ${sportName(next!).toLowerCase()}. Hoy sin piernas pesadas, para llegar entero.`);
  if (strength && loadsLegs(prev) && prev!.intensity === 'hard')
    parts.push(`Ayer: ${sportName(prev!).toLowerCase()} intenso. Hoy sin piernas pesadas.`);
  return parts.length ? parts.join(' ') : null;
}
