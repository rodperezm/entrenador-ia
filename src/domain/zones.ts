import type { MuscleId, RestrictionFlagId } from './catalog';
import { clockNow } from './clock';
import type { BodyZone, Exercise, WorkoutSession } from './schema';
import { dayDate } from './week';

// Zonas del cuerpo de «¿Cómo llegas hoy?» y qué ejercicios las cargan. Viven aparte de checkIn.ts
// para que el generador las use sin importarse a sí mismo (checkIn.ts usa el generador).

export const ZONES: { id: BodyZone; label: string; flags: RestrictionFlagId[]; muscles: MuscleId[] }[] = [
  {
    id: 'shoulder',
    label: 'Hombro',
    flags: ['overhead'],
    muscles: ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior'],
  },
  {
    id: 'elbow_wrist',
    label: 'Codo o muñeca',
    flags: ['wrist_extension_loaded', 'grip_loaded'],
    muscles: ['forearms'],
  },
  { id: 'neck', label: 'Cuello', flags: ['neck_loaded', 'overhead'], muscles: ['trapezius'] },
  {
    id: 'low_back',
    label: 'Espalda baja',
    flags: ['spinal_flexion_loaded', 'spinal_rotation_loaded', 'hip_hinge_loaded', 'ballistic'],
    muscles: ['erector_spinae'],
  },
  { id: 'hip', label: 'Cadera', flags: ['deep_hip_flexion'], muscles: ['hip_flexors', 'adductors', 'gluteus_medius'] },
  {
    id: 'knee',
    label: 'Rodilla',
    flags: ['deep_knee_flexion_loaded', 'kneeling', 'jumping', 'high_impact'],
    muscles: ['quadriceps'],
  },
  { id: 'ankle_foot', label: 'Tobillo o pie', flags: ['jumping', 'high_impact'], muscles: ['calves'] },
];

export const zoneLabel = (zone: BodyZone) => ZONES.find((z) => z.id === zone)!.label.toLowerCase();

// Un ejercicio carga la zona si tiene una de sus banderas o la trabaja como músculo principal.
// En elongación solo cuentan las banderas (apoyo de rodillas, brazos arriba): estirar el músculo ayuda.
export function loadsZone(e: Exercise, zone: BodyZone, flagsOnly = false) {
  const z = ZONES.find((x) => x.id === zone)!;
  return (
    e.restrictionFlags.some((f) => z.flags.includes(f)) ||
    (!flagsOnly && e.anatomy.primary.some((m) => z.muscles.includes(m.muscle)))
  );
}

// Zonas en que llegó con dolor moderado o fuerte la semana pasada o esta (desde el lunes anterior).
// El banco de pruebas mostró que la IA dejaba sentadilla con peso la semana siguiente a llegar con
// dolor de rodilla. El ajuste del día solo actúa si vuelve a marcar dolor al llegar.
export function arrivalPainZones(history: WorkoutSession[], now = clockNow()): BodyZone[] {
  const since = dayDate('mon', new Date(now)).getTime() - 7 * 24 * 3600 * 1000;
  const zones = history
    .filter((s) => Date.parse(s.finishedAt) >= since)
    .flatMap((s) =>
      s.checkIn?.arrival === 'pain' && s.checkIn.painZone && (s.checkIn.painLevel ?? 0) >= 2
        ? [s.checkIn.painZone]
        : [],
    );
  return [...new Set(zones)];
}

// Ejercicios que esta semana no van en Fuerza por el dolor al llegar: los que cargan esas zonas.
// Solo en Fuerza, como el descanso de piernas: el trabajo de lesión y la elongación siguen ayudando.
export function arrivalRestIds(exercises: Exercise[], history: WorkoutSession[], now = clockNow()): string[] {
  const zones = arrivalPainZones(history, now);
  if (!zones.length) return [];
  return exercises.filter((e) => zones.some((z) => loadsZone(e, z))).map((e) => e.id);
}
