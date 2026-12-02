import { MEDICAL_CONDITIONS, type RestrictionFlagId } from './catalog';
import type { Exercise, UserProfile } from './schema';

// «Zonas que cuidas»: lo que la persona ve y marca sobre la figura del cuerpo. Es solo una capa
// encima de las condiciones de siempre: cada zona (o cada caso de hombro y rodilla) corresponde a
// una condición del catálogo, con sus movimientos a evitar y sus ejercicios de cuidado. Lo que se
// guarda en el perfil, lo que filtra los ejercicios y lo que recibe la IA no cambia.
// De cara a la persona se habla de molestias, nunca de lesiones ni de diagnósticos.

export type CareZoneId =
  | 'neck'
  | 'upper_back'
  | 'shoulder'
  | 'elbow'
  | 'wrist'
  | 'low_back'
  | 'hip'
  | 'knee'
  | 'ankle'
  | 'heel'
  | 'sole';

type Conditions = UserProfile['conditions'];

export type CareZone = {
  id: CareZoneId;
  label: string;
  /** Con «tu» delante: «tu rodilla». */
  yours: string;
  /** Hombro y rodilla: lo que separa sus dos casos es cuándo molesta. */
  ask?: string;
  cases: { conditionId: string; label?: string }[];
};

export const CARE_ZONES: CareZone[] = [
  { id: 'neck', label: 'Cuello', yours: 'tu cuello', cases: [{ conditionId: 'neck_pain' }] },
  { id: 'upper_back', label: 'Espalda alta', yours: 'tu espalda alta', cases: [{ conditionId: 'upper_back_pain' }] },
  {
    id: 'shoulder',
    label: 'Hombro',
    yours: 'tu hombro',
    ask: '¿Cuándo te molesta el hombro?',
    cases: [
      { conditionId: 'shoulder_impingement', label: 'Al subir el brazo' },
      { conditionId: 'rotator_cuff', label: 'Al cargar o girar el brazo' },
    ],
  },
  { id: 'elbow', label: 'Codo', yours: 'tu codo', cases: [{ conditionId: 'lateral_epicondylitis' }] },
  { id: 'wrist', label: 'Muñeca', yours: 'tu muñeca', cases: [{ conditionId: 'wrist_pain' }] },
  { id: 'low_back', label: 'Espalda baja', yours: 'tu espalda baja', cases: [{ conditionId: 'low_back_pain' }] },
  { id: 'hip', label: 'Cadera', yours: 'tu cadera', cases: [{ conditionId: 'hip_impingement' }] },
  {
    id: 'knee',
    label: 'Rodilla',
    yours: 'tu rodilla',
    ask: '¿Cuándo te molesta la rodilla?',
    cases: [
      { conditionId: 'patellofemoral_pain', label: 'Al agacharme o subir escaleras' },
      { conditionId: 'patellar_tendinopathy', label: 'Al saltar o correr' },
    ],
  },
  { id: 'ankle', label: 'Tobillo', yours: 'tu tobillo', cases: [{ conditionId: 'ankle_instability' }] },
  { id: 'heel', label: 'Talón', yours: 'tu talón', cases: [{ conditionId: 'achilles_tendinopathy' }] },
  { id: 'sole', label: 'Planta del pie', yours: 'tu planta del pie', cases: [{ conditionId: 'plantar_fasciitis' }] },
];

export const careZone = (id: CareZoneId) => CARE_ZONES.find((z) => z.id === id)!;

const zoneOfCondition = (conditionId: string) =>
  CARE_ZONES.find((z) => z.cases.some((c) => c.conditionId === conditionId));

/** Casos marcados de una zona (ids de condición). Vacío = la zona no está marcada. */
export const casesOf = (conditions: Conditions, zone: CareZoneId): string[] =>
  careZone(zone)
    .cases.map((c) => c.conditionId)
    .filter((id) => conditions.some((c) => c.conditionId === id));

/** Zonas marcadas, en el orden del cuerpo (de la cabeza a los pies). */
export const careZonesOf = (conditions: Conditions): CareZone[] =>
  CARE_ZONES.filter((z) => casesOf(conditions, z.id).length > 0);

/**
 * Deja la zona con exactamente esos casos. Una condición que ya estaba se conserva tal cual (la
 * persona pudo haber ajustado antes sus movimientos a evitar); una nueva entra con los sugeridos.
 */
export function setZoneCases(conditions: Conditions, zone: CareZoneId, conditionIds: string[]): Conditions {
  const own = careZone(zone).cases.map((c) => c.conditionId);
  const others = conditions.filter((c) => !own.includes(c.conditionId));
  const kept = own
    .filter((id) => conditionIds.includes(id))
    .map(
      (id) =>
        conditions.find((c) => c.conditionId === id) ?? {
          conditionId: id,
          activeFlags: MEDICAL_CONDITIONS.find((m) => m.id === id)?.suggestedFlags ?? [],
          notes: null,
        },
    );
  return [...others, ...kept];
}

/** Marca o desmarca una zona de un solo caso. */
export const toggleZone = (conditions: Conditions, zone: CareZoneId): Conditions =>
  setZoneCases(conditions, zone, casesOf(conditions, zone).length ? [] : [careZone(zone).cases[0].conditionId]);

const join = (items: string[], last = 'y') =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;

/** «Rodilla (al agacharme o subir escaleras)»: para el perfil y el resumen. */
export function careZoneLines(conditions: Conditions): string[] {
  return careZonesOf(conditions).map((z) => {
    const marked = casesOf(conditions, z.id);
    const cases = z.cases.filter((c) => c.label && marked.includes(c.conditionId)).map((c) => c.label!.toLowerCase());
    return cases.length ? `${z.label} (${join(cases)})` : z.label;
  });
}

/** «Rodilla · Hombro»: sello corto. */
export const careZonesShort = (conditions: Conditions) =>
  careZonesOf(conditions)
    .map((z) => z.label)
    .join(' · ');

/** «tu rodilla ni tu hombro», para «sin ejercicios que carguen…». */
export const careZonesYours = (conditions: Conditions) =>
  join(
    careZonesOf(conditions).map((z) => z.yours),
    'ni',
  );

/** Condiciones guardadas que no calzan con ninguna zona (no debería haber): se muestran por su id. */
export const unknownConditions = (conditions: Conditions) =>
  conditions.filter((c) => !zoneOfCondition(c.conditionId)).map((c) => c.conditionId);

/** Cuántos ejercicios del catálogo quedan fuera por los movimientos que se evitan. */
export function protectedCount(conditions: Conditions, exercises: Pick<Exercise, 'restrictionFlags'>[]) {
  const avoided = new Set<RestrictionFlagId>(conditions.flatMap((c) => c.activeFlags));
  const out = exercises.filter((e) => e.restrictionFlags.some((f) => avoided.has(f))).length;
  return { out, total: exercises.length, left: exercises.length - out };
}

export const PROTECTION_TITLE = 'Protección activada';
/** Con tres zonas o más, la rutina pierde variedad: se avisa, sin poner tope. */
export const MANY_ZONES = 3;

/** El aviso de cada rutina: qué zonas se están cuidando. Null si no hay ninguna. */
export const protectionNotice = (conditions: Conditions): string | null =>
  conditions.length
    ? `Sin ejercicios que carguen ${careZonesYours(conditions) || 'las zonas que cuidas'}, para evitar futuras molestias.`
    : null;
