import { clockDate, planningAt } from './clock';
import type { MuscleGroupId } from './catalog';
import type { DayConfig, DayOfWeek, LocalProfile, WeekConfig } from './schema';
import { DayConfig as DayConfigSchema } from './schema';
import { MAX_STRENGTH_DAYS, weekFocus } from './strength';

export const DAYS: { id: DayOfWeek; short: string; long: string }[] = [
  { id: 'mon', short: 'Lun', long: 'Lunes' },
  { id: 'tue', short: 'Mar', long: 'Martes' },
  { id: 'wed', short: 'Mié', long: 'Miércoles' },
  { id: 'thu', short: 'Jue', long: 'Jueves' },
  { id: 'fri', short: 'Vie', long: 'Viernes' },
  { id: 'sat', short: 'Sáb', long: 'Sábado' },
  { id: 'sun', short: 'Dom', long: 'Domingo' },
];
export const DAY_LONG = Object.fromEntries(DAYS.map((d) => [d.id, d.long])) as Record<DayOfWeek, string>;

// Fecha de ese día en la semana actual (lunes a domingo).
export function dayDate(day: DayOfWeek, today = clockDate()): Date {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  const i = DAYS.findIndex((d) => d.id === day);
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
}

export const isToday = (day: DayOfWeek, today = clockDate()) =>
  dayDate(day, today).toDateString() === today.toDateString();

// Lunes (AAAA-MM-DD) de la semana de esa fecha.
export const mondayKey = (date = clockDate()) => {
  const m = dayDate('mon', date);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
};

// Lunes 00:00 de la semana que viene.
export function nextMonday(today = clockDate()): Date {
  const monday = dayDate('mon', today);
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
}

// Desde esta hora del domingo (la del teléfono) se puede armar la semana siguiente: la mayoría usa
// el domingo para descansar o hacer otro deporte, así que a esa hora la semana ya terminó.
export const UPCOMING_FROM_HOUR = 21;
export const canArmUpcoming = (now = new Date()) => now.getDay() === 0 && now.getHours() >= UPCOMING_FROM_HOUR;

// Para qué semana es una rutina: la que dice `forWeek` (armada el domingo para la siguiente) o la
// semana en que se armó.
type PlanWhen = { generatedAt: string; forWeek?: string };
export const planWeekKey = (plan: PlanWhen) => plan.forWeek ?? mondayKey(new Date(plan.generatedAt));

// La rutina es de una semana que ya pasó: falta ajustarla con lo que quedó registrado. La armada el
// domingo para la semana que viene no cuenta como pasada (desde la 1.34.0).
export const isFromPastWeek = (plan: PlanWhen | string, today = clockDate()) =>
  planWeekKey(typeof plan === 'string' ? { generatedAt: plan } : plan) < mondayKey(today);

// Si la rutina es de una semana que todavía no empieza (la armada el domingo en la noche), su lunes.
// Esa semana ya es la que se muestra: la anterior terminó (desde la 1.34.0).
export function aheadMonday(plan: PlanWhen | null | undefined, today = clockDate()): Date | null {
  if (!plan) return null;
  const key = planWeekKey(plan);
  if (key <= mondayKey(today)) return null;
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Con qué fecha se muestran los días de la rutina: su lunes si su semana aún no empieza; si no, hoy.
export const planDate = (plan: PlanWhen | null | undefined, today = clockDate()) => aheadMonday(plan, today) ?? today;

// dd-mm-aaaa
export const fmtDayDate = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

// «lunes 2 de noviembre», el lunes de la semana que viene.
export function nextMondayLabel(today = clockDate()) {
  const monday = dayDate('mon', today);
  const next = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
  return `lunes ${next.getDate()} de ${MONTHS[next.getMonth()]}`;
}

// Semana inicial: lunes, miércoles y viernes de cuerpo completo.
const TRAINING_DAYS: DayOfWeek[] = ['mon', 'wed', 'fri'];
// Zonas guardadas en la configuración de Fuerza: solo una leve preferencia al armar con reglas.
// Las zonas que se le muestran a la persona salen de los ejercicios del día (ver strengthGroups).
export const DEFAULT_MAIN_GROUPS: MuscleGroupId[] = ['legs', 'back', 'chest', 'core'];

export function defaultDayConfig(day: DayOfWeek): DayConfig {
  return {
    day,
    active: TRAINING_DAYS.includes(day),
    location: 'home',
    availableMinutes: 45,
    gentleStrength: false,
    blocks: {
      warmup: { enabled: true, minutes: 5, exerciseCount: 4 },
      prehab: { enabled: false, exerciseCount: 2 },
      main: { enabled: true, exerciseCount: 4, muscleGroups: [...DEFAULT_MAIN_GROUPS] },
      cooldown: { enabled: true, exerciseCount: 4 },
    },
  };
}

export const defaultWeekConfig = (): WeekConfig => ({ days: DAYS.map((d) => defaultDayConfig(d.id)) });

// ---------- Qué hace cada día (partes elegidas) ----------

// Cada día se arma marcando sus partes; sin ninguna es día de descanso.
export type DayPart = 'warmup' | 'prehab' | 'main' | 'cooldown';
export const DAY_PARTS: DayPart[] = ['warmup', 'prehab', 'main', 'cooldown'];
// Lo que se elige en un día: las partes y, aparte, Movilidad (que va sola, con un calentamiento corto).
export type DayChoicePart = DayPart | 'mobility';
export type DayChoice = DayChoicePart[]; // [] = descanso
// Lo que se elige por día; el calentamiento acompaña. Sin lesiones, el apoyo es Movilidad.
export const dayTypeParts = (hasConditions: boolean): DayChoicePart[] =>
  hasConditions ? ['main', 'prehab', 'mobility', 'cooldown'] : ['main', 'mobility', 'cooldown'];

const MIN_DAY_MINUTES = 10;
const MIN_STRENGTH_MINUTES = 20;
export const minDayMinutes = (parts: DayChoice) => (parts.includes('main') ? MIN_STRENGTH_MINUTES : MIN_DAY_MINUTES);

// Fuerza siempre lleva calentamiento y elongación; Lesión siempre lleva calentamiento;
// Elongación puede ir sola y el calentamiento nunca va solo. Movilidad va sola con su calentamiento.
export const normalizeDayParts = (parts: DayChoice): DayChoice => {
  if (parts.includes('mobility')) return ['warmup', 'mobility'];
  const main = parts.includes('main');
  const prehab = parts.includes('prehab');
  return DAY_PARTS.filter((p) => {
    if (p === 'warmup') return main || prehab;
    return p === 'cooldown' ? main || parts.includes('cooldown') : parts.includes(p);
  });
};

export const dayIncludedNote = (parts: DayChoice) => {
  if (parts.includes('main')) return 'Calentamiento y Estiramiento siempre van con Fuerza.';
  if (parts.includes('mobility')) return 'Un calentamiento corto y después movilidad, que ya incluye estirar.';
  if (parts.includes('prehab')) return 'Incluye un calentamiento suave. Estiramiento es opcional.';
  return parts.length ? 'Sin calentamiento: estira lento y sin forzar.' : null;
};

export const dayPartLabel = (p: DayChoicePart, hasConditions: boolean) =>
  ({
    warmup: 'Calentamiento',
    prehab: hasConditions ? 'Cuidado' : 'Movilidad',
    mobility: 'Movilidad',
    main: 'Fuerza',
    cooldown: 'Estiramiento',
  })[p];

export const dayChoiceLabel = (parts: DayChoice, hasConditions: boolean) =>
  parts.length ? parts.map((p) => dayPartLabel(p, hasConditions)).join(' + ') : 'Descanso';

// Mismas partes, sin importar el orden.
export const sameChoice = (a: DayChoice, b: DayChoice) => a.length === b.length && a.every((p) => b.includes(p));

// Marca o desmarca una parte; quitar la última deja el día en descanso.
// Movilidad va sola: al marcarla salen las demás, y al marcar otra sale Movilidad.
export const toggleDayPart = (parts: DayChoice, p: DayChoicePart): DayChoice => {
  if (p === 'mobility') return parts.includes('mobility') ? [] : ['warmup', 'mobility'];
  const chosen: DayChoice = parts.filter((x) => x !== 'warmup' && x !== 'mobility');
  return normalizeDayParts(chosen.includes(p) ? chosen.filter((x) => x !== p) : [...chosen, p]);
};

// Los campos del día en el mismo orden en que quedan al leer la semana guardada: la huella del día
// (ver dayConfigHash) depende del orden, y un campo agregado al final la cambiaría al recargar.
const DAY_FIELDS = Object.keys(DayConfigSchema.shape);
const inSavedOrder = (cfg: DayConfig): DayConfig => {
  const fields = cfg as Record<string, unknown>;
  const keys = [...DAY_FIELDS.filter((k) => k in fields), ...Object.keys(fields).filter((k) => !DAY_FIELDS.includes(k))];
  return Object.fromEntries(keys.map((k) => [k, fields[k]])) as DayConfig;
};

// Activa las partes elegidas conservando lo personal del día (lugar, grupos, cantidades).
// Movilidad usa el bloque prehab, con su propia marca y sin elongación aparte.
export function applyDayChoice(cfg: DayConfig, choice: DayChoice): DayConfig {
  return inSavedOrder(withDayChoice(cfg, choice));
}
function withDayChoice(cfg: DayConfig, choice: DayChoice): DayConfig {
  const parts = normalizeDayParts(choice);
  const { mobility: _mobility, ...rest } = cfg;
  if (!parts.length) return { ...rest, active: false, gentleStrength: false };
  const b = cfg.blocks;
  const mobility = parts.includes('mobility');
  const has = (p: DayPart) => parts.includes(p) || (p === 'prehab' && mobility);
  return {
    ...rest,
    ...(mobility ? { mobility: true } : {}),
    active: true,
    availableMinutes: Math.max(cfg.availableMinutes, minDayMinutes(parts)),
    gentleStrength: cfg.gentleStrength && canBeGentle(parts),
    blocks: {
      warmup: { ...b.warmup, enabled: has('warmup') },
      prehab: {
        ...b.prehab,
        enabled: has('prehab'),
        // Día dedicado a la lesión o a la movilidad (sin fuerza): más ejercicios, salvo que fijara la cantidad.
        exerciseCount:
          has('prehab') && !has('main') && !b.prehab.fixedCount
            ? Math.max(b.prehab.exerciseCount, 4)
            : b.prehab.exerciseCount,
      },
      main: { ...b.main, enabled: has('main') },
      cooldown: { ...b.cooldown, enabled: has('cooldown') },
    },
  };
}

// Día de apoyo con prehab y sin Fuerza: es de Movilidad si se marcó así o si la persona no tiene
// lesiones (los días guardados antes de existir Movilidad se leen así). Va sin elongación aparte.
export function effectiveDay(cfg: DayConfig, hasConditions: boolean): DayConfig {
  const support = cfg.active && cfg.blocks.prehab.enabled && !cfg.blocks.main.enabled;
  if (!support || (!cfg.mobility && hasConditions)) return cfg.mobility ? { ...cfg, mobility: undefined } : cfg;
  return { ...cfg, mobility: true, blocks: { ...cfg.blocks, cooldown: { ...cfg.blocks.cooldown, enabled: false } } };
}
export const isMobilityDay = (cfg: DayConfig) =>
  !!cfg.mobility && cfg.active && cfg.blocks.prehab.enabled && !cfg.blocks.main.enabled;

// Vuelve a dejar que la app decida la cantidad de ejercicios según los minutos.
export const withAutoCounts = (cfg: DayConfig): DayConfig => ({
  ...cfg,
  blocks: {
    warmup: { ...cfg.blocks.warmup, fixedCount: undefined },
    prehab: { ...cfg.blocks.prehab, fixedCount: undefined },
    main: { ...cfg.blocks.main, fixedCount: undefined },
    cooldown: { ...cfg.blocks.cooldown, fixedCount: undefined },
  },
});

export const withGentleStrength = (cfg: DayConfig): DayConfig => ({
  ...applyDayChoice(cfg, [...dayChoiceOf(cfg), 'main']),
  gentleStrength: true,
});

export function dayChoiceOf(cfg: DayConfig): DayChoice {
  if (!cfg.active) return [];
  if (isMobilityDay(cfg)) return ['warmup', 'mobility'];
  return DAY_PARTS.filter((p) => cfg.blocks[p].enabled);
}

// Días guardados antes de la regla de partes. El que tenía solo calentamiento pasa a Elongación.
export function normalizeDay(cfg: DayConfig): DayConfig {
  const parts = dayChoiceOf(cfg);
  const fixed = normalizeDayParts(parts);
  const next: DayChoice = fixed.length || !parts.length ? fixed : ['cooldown'];
  const valid = sameChoice(parts, next) && cfg.availableMinutes >= minDayMinutes(next);
  return valid ? cfg : applyDayChoice(cfg, next);
}

// Días de entrenamiento repartidos en la semana según cuántos quiere entrenar.
const SPREAD: Record<number, DayOfWeek[]> = {
  1: ['wed'],
  2: ['mon', 'thu'],
  3: ['mon', 'wed', 'fri'],
  4: ['mon', 'tue', 'thu', 'fri'],
  5: ['mon', 'tue', 'wed', 'fri', 'sat'],
  6: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  7: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
};

// La fuerza es la prioridad: los días de lesión también llevan fuerza, pero suave.
const INJURY_DAY: DayChoice = ['warmup', 'prehab', 'main', 'cooldown'];
export const GENTLE_MAX = 2; // ejercicios de fuerza en un día de fuerza suave

// Siempre queda al menos un día sin Fuerza (ni siquiera suave): es cuando el cuerpo asimila el trabajo.
// Ese día se puede calentar, cuidar una lesión o elongar.
export const REST_FROM_STRENGTH_NOTE =
  'Deja al menos un día sin Fuerza: es cuando el cuerpo asimila el trabajo. Ese día puedes hacer movilidad, cuidar una zona que te molesta o estirar.';
// Cuántos días de Fuerza puede tener la semana: de 2 a 6, y el principiante hasta 3 (su cuerpo
// aún aprende los movimientos y necesita más descanso entre sesiones).
export const MIN_STRENGTH_DAYS = 2;
export const BEGINNER_STRENGTH_DAYS = 3;
export const maxStrengthDays = (level: LocalProfile['level'] | null | undefined) =>
  level === 'beginner' ? BEGINNER_STRENGTH_DAYS : MAX_STRENGTH_DAYS;
export const strengthLimitNote = (level: LocalProfile['level'] | null | undefined) =>
  level === 'beginner'
    ? 'Como principiante, tu máximo son 3 días de Fuerza: el cuerpo aprende los movimientos y necesita descanso entre sesiones. Los otros días puedes hacer movilidad, cuidar una zona que te molesta o estirar.'
    : REST_FROM_STRENGTH_NOTE;
// ¿Los otros días ya ocupan todos los días de Fuerza permitidos? (`day` es el que se está editando.)
export const strengthDaysFull = (
  choices: Partial<Record<DayOfWeek, DayChoice>>,
  day: DayOfWeek,
  level?: LocalProfile['level'] | null,
) =>
  Object.entries(choices).filter(([d, parts]) => d !== day && parts?.includes('main')).length >= maxStrengthDays(level);

// Minutos por tipo de día: Fuerza necesita al menos 30 para calentar, hacer 4 ejercicios y elongar.
export const STRENGTH_MINUTES = { min: 30, max: 90, initial: 45 };
export const EXTRA_MINUTES = { min: 10, max: 40, initial: 20 };
export const minutesRange = (parts: DayChoice) => (parts.includes('main') ? STRENGTH_MINUTES : EXTRA_MINUTES);

// Tipos de día que se eligen: Fuerza, o un día de apoyo. La Lesión (o la Movilidad, sin lesión)
// nunca va el mismo día que la Fuerza: son días distintos.
export const STRENGTH_DAY: DayChoice = ['warmup', 'main', 'cooldown'];
export const CARE_DAY: DayChoice = ['warmup', 'prehab', 'cooldown']; // lesión, con calentamiento y elongación
export const MOBILITY_DAY: DayChoice = ['warmup', 'mobility']; // calentamiento corto y movilidad con elongación
export const STRETCH_DAY: DayChoice = ['cooldown'];
export type DayKind = 'strength' | 'care' | 'mobility' | 'stretch' | 'rest';
// Sin lesiones, un día con prehab guardado antes de existir Movilidad se lee como Movilidad.
export const dayKindOf = (parts: DayChoice, hasConditions = true): DayKind =>
  parts.includes('main')
    ? 'strength'
    : parts.includes('mobility') || (parts.includes('prehab') && !hasConditions)
      ? 'mobility'
      : parts.includes('prehab')
        ? 'care'
        : parts.length
          ? 'stretch'
          : 'rest';
export const DAY_KIND_PARTS: Record<DayKind, DayChoice> = {
  strength: STRENGTH_DAY,
  care: CARE_DAY,
  mobility: MOBILITY_DAY,
  stretch: STRETCH_DAY,
  rest: [],
};

// Marca o desmarca una parte sin juntar Fuerza con Lesión: al agregar una, sale la otra.
export const toggleDayType = (parts: DayChoice, p: DayChoicePart): DayChoice => {
  const adding = !parts.includes(p);
  const base = adding && p === 'main' ? parts.filter((x) => x !== 'prehab') : parts;
  const clean = adding && p === 'prehab' ? base.filter((x) => x !== 'main') : base;
  return toggleDayPart(clean, p);
};

// Días de Fuerza repartidos desde el día en que la persona parte, dejando los descansos entre medio.
const FROM_START: Record<number, number[]> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
};
export function strengthDaysFrom(count: number, start: DayOfWeek): DayOfWeek[] {
  const n = Math.min(MAX_STRENGTH_DAYS, Math.max(MIN_STRENGTH_DAYS, count));
  const first = DAYS.findIndex((d) => d.id === start);
  return FROM_START[n].map((offset) => DAYS[(first + offset) % 7].id);
}
export const weekWithStrength = (days: DayOfWeek[]) =>
  Object.fromEntries(DAYS.map((d) => [d.id, days.includes(d.id) ? STRENGTH_DAY : []])) as Record<DayOfWeek, DayChoice>;
export const weekChoicesOf = (week: WeekConfig) =>
  Object.fromEntries(week.days.map((d) => [d.day, dayChoiceOf(d)])) as Record<DayOfWeek, DayChoice>;

// Propuesta de semana: con una lesión y 4+ días, alterna fuerza con días de
// lesión (que llevan fuerza suave); con pocos días, todas las partes con fuerza completa.
export function proposeWeek(
  daysPerWeek: number,
  hasConditions: boolean,
): { choices: Record<DayOfWeek, DayChoice>; gentle: DayOfWeek[] } {
  const training = SPREAD[Math.min(7, Math.max(1, daysPerWeek))];
  const choices = Object.fromEntries(DAYS.map((d) => [d.id, [] as DayChoice])) as Record<DayOfWeek, DayChoice>;
  const gentle: DayOfWeek[] = [];
  training.forEach((day, i) => {
    // El séptimo día nunca lleva Fuerza: lesión y elongación, o solo elongación.
    if (i >= MAX_STRENGTH_DAYS) choices[day] = hasConditions ? ['prehab', 'cooldown'] : ['cooldown'];
    else if (!hasConditions) choices[day] = STRENGTH_DAY;
    else if (training.length < 4) choices[day] = DAY_PARTS;
    else if (i % 2 === 0) choices[day] = STRENGTH_DAY;
    else {
      choices[day] = INJURY_DAY;
      gentle.push(day);
    }
  });
  return { choices, gentle };
}

// La fuerza suave solo tiene sentido en un día con Lesión y Fuerza.
export const canBeGentle = (parts: DayChoice) => parts.includes('prehab') && parts.includes('main');

// Huella de lo que influye en la rutina; si cambia, el plan quedó desactualizado.
const hashOf = (value: unknown) => {
  const s = JSON.stringify(value);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

export const configHash = (week: WeekConfig, profileUpdatedAt: string) => hashOf({ week, profileUpdatedAt });
// La zona del día (tren inferior, superior...) depende de cuántos días de Fuerza tiene la semana:
// si eso cambia, la rutina del día ya no corresponde. En cuerpo completo la huella es la de siempre.
// Los campos van en el orden en que quedan al leer la semana guardada: así la huella no cambia al recargar.
export const dayConfigHash = (raw: DayConfig, profileUpdatedAt: string, week?: WeekConfig) => {
  const cfg = inSavedOrder(raw);
  const zone = week ? weekFocus(week.days)[cfg.day] : undefined;
  return zone && zone.focus !== 'full' ? hashOf({ cfg, profileUpdatedAt, zone }) : hashOf({ cfg, profileUpdatedAt });
};

export const dayHashes = (week: WeekConfig, profileUpdatedAt: string) =>
  Object.fromEntries(week.days.map((d) => [d.day, dayConfigHash(d, profileUpdatedAt, week)])) as Record<
    DayOfWeek,
    string
  >;

// Días cuya rutina ya no corresponde a su configuración (o que aún no tienen rutina).
// Los planes antiguos sin huella por día se comparan con la huella de toda la semana.
// La semana armada el domingo para la que viene se compara como si ya fuera su lunes, igual que se
// armó: con la fecha del domingo, sus huellas no coinciden (los deportes y las zonas son de otra semana).
export function staleDays(
  plan: {
    configHash: string;
    dayHashes?: Partial<Record<DayOfWeek, string>>;
    days: { day: DayOfWeek }[];
    generatedAt?: string;
    forWeek?: string;
  },
  week: WeekConfig,
  profileUpdatedAt: string,
): Set<DayOfWeek> {
  const ahead = plan.generatedAt ? aheadMonday({ generatedAt: plan.generatedAt, forWeek: plan.forWeek }) : null;
  if (ahead) return planningAt(ahead, () => staleDays(plan, week, profileUpdatedAt));
  const active = week.days.filter((d) => d.active);
  if (!plan.dayHashes) {
    return new Set(plan.configHash === configHash(week, profileUpdatedAt) ? [] : active.map((d) => d.day));
  }
  return new Set(
    active
      .filter(
        (d) =>
          !plan.days.some((p) => p.day === d.day) ||
          plan.dayHashes![d.day] !== dayConfigHash(d, profileUpdatedAt, week),
      )
      .map((d) => d.day),
  );
}
