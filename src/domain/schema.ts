/* eslint-disable @typescript-eslint/no-redeclare -- esquema zod y su tipo comparten nombre a propósito */
import { z } from 'zod';
import { EQUIPMENT_IDS, MUSCLE_GROUPS, MUSCLE_IDS, RESTRICTION_FLAG_IDS } from './catalog';

// ---------- Primitivas ----------

export const LocalizedText = z.object({ es: z.string().min(1), en: z.string().optional() });
export type LocalizedText = z.infer<typeof LocalizedText>;

export const ExerciseId = z.string().regex(/^[a-z0-9_]+$/);
export const MuscleId = z.enum(MUSCLE_IDS);
export const MuscleGroupId = z.enum(MUSCLE_GROUPS);
export const EquipmentId = z.enum(EQUIPMENT_IDS);
export const RestrictionFlagId = z.enum(RESTRICTION_FLAG_IDS);

export const BlockType = z.enum(['warmup', 'prehab', 'main_strength', 'cooldown']);
export type BlockType = z.infer<typeof BlockType>;

export const MovementPattern = z.enum([
  'squat',
  'hinge',
  'lunge',
  'push_horizontal',
  'push_vertical',
  'pull_horizontal',
  'pull_vertical',
  'carry',
  'core_anti_extension',
  'core_anti_rotation',
  'core_flexion',
  'core_rotation',
  'isolation_arm',
  'calf',
  'cardio',
  'mobility',
  'stretch',
  'balance',
]);

export const MuscleActivation = z.object({
  muscle: MuscleId,
  intensity: z.number().min(0).max(1), // 1 = rojo intenso en el heatmap
});
export type MuscleActivation = z.infer<typeof MuscleActivation>;

// ---------- Exercise ----------

export const MediaSchema = z.object({
  status: z.enum(['placeholder', 'ready']),
  thumbnail: z.string(),
  animation: z.object({ type: z.enum(['lottie', 'mp4']), src: z.string(), loop: z.boolean() }),
  stepFrames: z.array(z.string()),
  // Video del proveedor (Gymvisual) asignado al ejercicio; null si aún no hay uno.
  provider: z
    .object({ name: z.literal('gymvisual'), id: z.string(), style: z.enum(['basic_grey', 'full_color']) })
    .nullable()
    .default(null),
  // Video de YouTube que se muestra en la ficha del ejercicio.
  youtubeId: z.string().nullable().default(null),
});

export const KettlebellGuide = z.object({
  grip: z.enum(['two_hand_horns', 'two_hand_handle', 'one_hand_handle', 'rack', 'bottoms_up']),
  startPosition: LocalizedText,
  hipHinge: z.object({ cues: z.array(LocalizedText), drillExerciseId: ExerciseId.nullable() }).nullable(),
  lumbarSafety: z.array(LocalizedText).min(1),
  // Peso sugerido para empezar, en kg, por nivel.
  suggestedWeightKg: z.object({ beginner: z.number(), intermediate: z.number(), advanced: z.number() }),
  prerequisites: z.array(ExerciseId),
});
export type KettlebellGuide = z.infer<typeof KettlebellGuide>;

export const ExerciseSchema = z.object({
  id: ExerciseId,
  version: z.number().int().positive(),
  name: LocalizedText,
  description: LocalizedText,

  blockTypes: z.array(BlockType).min(1),
  muscleGroups: z.array(MuscleGroupId),
  movementPattern: MovementPattern,
  kettlebellCount: z.number().int().min(1).max(2).default(1), // 2 = una en cada mano, del mismo peso
  mechanics: z.enum(['compound', 'isolation', 'mobility', 'stretch', 'cardio']),
  laterality: z.enum(['bilateral', 'unilateral', 'alternating']),
  complexityLevel: z.number().int().min(1).max(5),
  impactLevel: z.enum(['none', 'low', 'high']),
  restrictionFlags: z.array(RestrictionFlagId),

  equipment: z.object({ required: z.array(EquipmentId), optional: z.array(EquipmentId) }),

  anatomy: z.object({
    primary: z.array(MuscleActivation).min(1),
    secondary: z.array(MuscleActivation),
  }),

  prescription: z.object({
    mode: z.enum(['reps', 'time']),
    sets: z.number().int().positive(),
    repRange: z.object({ min: z.number().int(), max: z.number().int() }).nullable(),
    durationSec: z.number().int().positive().nullable(),
    restSec: z.number().int().nonnegative(),
    tempo: z.string().nullable(),
  }),

  // Cadena de progresión: kb_deadlift → kb_swing_2h → kb_swing_1h → kb_clean
  progression: z.object({
    chainId: z.string().nullable(),
    step: z.number().int().nullable(),
    next: z.array(ExerciseId),
    previous: z.array(ExerciseId),
  }),

  media: MediaSchema,

  instructions: z.object({
    steps: z
      .array(z.object({ order: z.number().int(), text: LocalizedText, frame: z.number().int().nullable() }))
      .min(1),
    keyCues: z.array(LocalizedText),
    commonMistakes: z.array(LocalizedText),
    breathing: LocalizedText.nullable(),
  }),

  kettlebellGuide: KettlebellGuide.nullable(),
  // Mancuernas: cuántas usa (una en cada mano o una sola) y peso sugerido de cada una por nivel.
  dumbbellGuide: z
    .object({
      count: z.number().int().min(1).max(2),
      suggestedWeightKg: z.object({ beginner: z.number(), intermediate: z.number(), advanced: z.number() }),
    })
    .nullable()
    .default(null),
  safetyNotes: z.array(z.object({ flag: RestrictionFlagId, note: LocalizedText })),
  cooldownStretchIds: z.array(ExerciseId),
  tags: z.array(z.string()),
});
export type Exercise = z.infer<typeof ExerciseSchema>;

// ---------- Usuario ----------

export const UserCondition = z.object({
  conditionId: z.string(),
  activeFlags: z.array(RestrictionFlagId),
  notes: z.string().nullable(),
});

export const Sex = z.enum(['male', 'female']);
export type Sex = z.infer<typeof Sex>;

export const UserProfile = z.object({
  id: z.string().uuid(),
  displayName: z.string(),
  // Datos corporales (bitácora "Cuerpo"). Opcionales para no invalidar
  // perfiles guardados antes de existir estos campos.
  sex: Sex.nullable().default(null),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  heightCm: z.number().min(100).max(250).nullable().default(null),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  equipment: z.array(EquipmentId),
  // Lo que hay fijo en el parque donde entrena (barra, banca). Lo portátil lo lleva consigo.
  // Antes la banca del parque se guardaba como silla: se lee como banca.
  parkEquipment: z
    .array(EquipmentId)
    .default([])
    .transform((ids) => [...new Set(ids.map((e) => (e === 'chair' ? 'bench' : e)))] as typeof ids),
  kettlebellWeightsKg: z.array(z.number().positive()),
  kettlebellPairsKg: z.array(z.number().positive()).default([]), // pesos de los que tiene dos
  dumbbellWeightsKg: z.array(z.number().positive()).default([]),
  dumbbellPairsKg: z.array(z.number().positive()).default([]), // pesos de mancuerna de los que tiene dos
  conditions: z.array(UserCondition),
  excludedExerciseIds: z.array(ExerciseId),
});
export type UserProfile = z.infer<typeof UserProfile>;

// Perfil guardado en el teléfono mientras no hay cuenta en Supabase.
// Al crear la cuenta se sube y recibe su `id`.
// Señales de alerta que la persona marcó al crear su perfil (ver HEALTH_ALERTS en catalog).
// Con alguna marcada se le recomienda consultar antes de empezar y no se ofrecen circuitos HIIT ni AMRAP.
export const HealthAlertId = z.enum(['chest', 'dizzy', 'heart', 'surgery', 'doctor']);
export type HealthAlertId = z.infer<typeof HealthAlertId>;

export const LocalProfile = UserProfile.omit({ id: true }).extend({
  healthAlerts: z.array(HealthAlertId).optional(), // sin responder = undefined; respondió «ninguna» = []
  // Experiencia con kettlebell, aparte de la condición física (`level`). Sin responder, vale el nivel
  // (ver domain/experience).
  kettlebellExperience: z.enum(['none', 'basic', 'skilled']).optional(),
  disclaimerAcceptedAt: z.string(),
  // Versión de los Términos y condiciones que aceptó (content/terms) y cuándo. Sin valor: perfil
  // anterior a los Términos; la app le pide aceptarlos.
  termsVersion: z.string().optional(),
  termsAcceptedAt: z.string().optional(),
  updatedAt: z.string(),
  // Último cambio que afecta a la rutina (ver domain/profileStamp). Sin él vale `updatedAt`.
  trainingUpdatedAt: z.string().optional(),
});
export type LocalProfile = z.infer<typeof LocalProfile>;

// ---------- Plan semanal ----------

export const DayOfWeek = z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
export type DayOfWeek = z.infer<typeof DayOfWeek>;

// true = la persona fijó la cantidad de ejercicios; sin valor, la ajusta la app según los minutos.
const fixedCount = z.boolean().optional();

// Lo que el usuario configura para un día en el planner.
export const DayConfig = z.object({
  day: DayOfWeek,
  active: z.boolean(), // false = día de descanso
  location: z.enum(['home', 'park']),
  availableMinutes: z.number().int().min(10).max(120).default(45), // tiempo que tiene ese día
  // Día de lesión con fuerza suave: pocos ejercicios, sin balísticos ni saltos.
  gentleStrength: z.boolean().default(false),
  // Día de Movilidad: calentamiento corto y un bloque de movilidad con elongación (va en el bloque
  // prehab), sin elongación aparte. Sin lesiones, todo día de apoyo con prehab es de Movilidad.
  mobility: z.boolean().optional(),
  // Otro deporte ese día (pádel, fútbol…): la semana se arma alrededor de él. Ver domain/sports.
  sport: z
    .object({
      id: z.string(),
      minutes: z.number().int().min(10).max(300),
      intensity: z.enum(['easy', 'normal', 'hard']),
      // Respecto de la Fuerza del mismo día: antes, después o separado por varias horas.
      timing: z.enum(['before', 'after', 'apart']),
      repeat: z.boolean(), // se repite todas las semanas
      week: z.string().optional(), // lunes AAAA-MM-DD de la única semana en que va, si no se repite
      loads: z.array(z.enum(['legs', 'impact', 'shoulder', 'grip', 'rotation'])).optional(), // solo «Otro»
    })
    .optional(),
  // La persona pidió ajustar Fuerza a sus minutos. Sin esto, Fuerza va completa aunque tome
  // más tiempo y se le avisa; la elección queda guardada y la recibe también la IA.
  fitToTime: z.boolean().optional(),
  blocks: z.object({
    warmup: z.object({
      enabled: z.boolean(),
      minutes: z.number().int().min(5).max(15),
      exerciseCount: z.number().int().min(1).max(8).default(4),
      fixedCount,
    }),
    prehab: z.object({ enabled: z.boolean(), exerciseCount: z.number().int().min(1).max(6), fixedCount }),
    main: z.object({
      enabled: z.boolean(),
      exerciseCount: z.number().int().min(1).max(10),
      muscleGroups: z.array(MuscleGroupId),
      fixedCount,
    }),
    cooldown: z.object({ enabled: z.boolean(), exerciseCount: z.number().int().min(1).max(8).default(4), fixedCount }),
  }),
});
export type DayConfig = z.infer<typeof DayConfig>;

export const WeekConfig = z.object({ days: z.array(DayConfig).length(7) });
export type WeekConfig = z.infer<typeof WeekConfig>;

// Orden dentro de Fuerza: A potencia, B fuerza, C remate.
export const StrengthRole = z.enum(['A', 'B', 'C']);
export type StrengthRole = z.infer<typeof StrengthRole>;

export const ExerciseSlot = z.object({
  exerciseId: ExerciseId,
  sets: z.number().int().positive(),
  reps: z.number().int().positive().nullable(),
  durationSec: z.number().int().positive().nullable(),
  weightKg: z.number().positive().nullable(),
  restSec: z.number().int().nonnegative(),
  rationale: z.string().nullable(), // explicación del LLM ("subimos a 16 kg porque...")
  role: StrengthRole.optional(), // solo en Fuerza; las rutinas antiguas no lo tienen
});

export type ExerciseSlot = z.infer<typeof ExerciseSlot>;

export const PlannedBlock = z.object({ type: BlockType, slots: z.array(ExerciseSlot) });
export type PlannedBlock = z.infer<typeof PlannedBlock>;

export const DayPlan = z.object({
  day: DayOfWeek,
  location: z.enum(['home', 'park']),
  blocks: z.array(PlannedBlock),
  // La persona ya respondió el aviso de tiempo de esta rutina: no se vuelve a insistir.
  timeNoticeDismissed: z.boolean().optional(),
  // La persona cambió las zonas de Fuerza de este día: se arma con ellas y no cuenta para su
  // progresión (sí como sesión). Vale solo para esta rutina; la semana siguiente mandan las reglas.
  chosenGroups: z.array(MuscleGroupId).optional(),
  // Con zonas elegidas: lo que había armado la app o la IA (sus zonas y su Fuerza), para mostrar
  // qué proponía, volver a esos mismos ejercicios y no perder las anclas del ciclo.
  proposedGroups: z.array(MuscleGroupId).optional(),
  proposedMain: z.array(ExerciseSlot).optional(),
  // Cómo cerrar la sesión según la IA. Las reglas de la app deciden qué se ofrece.
  finisher: z.object({ format: z.enum(['normal', 'hiit', 'amrap']), reason: z.string().nullable() }).optional(),
});
export type DayPlan = z.infer<typeof DayPlan>;

// Salida estructurada que debe devolver el LLM (validada antes de guardar).
export const GeneratedWeekPlan = z.object({ days: z.array(DayPlan), summary: z.string() });
export type GeneratedWeekPlan = z.infer<typeof GeneratedWeekPlan>;

export const PlannedByWeek = z.record(z.string(), z.number().int().min(0).max(7));
export type PlannedByWeek = z.infer<typeof PlannedByWeek>;

// Plan guardado: incluye con qué se generó y la configuración usada,
// para saber si quedó desactualizado al cambiar la semana o el perfil.
const WeekPlanMeta = {
  generatedAt: z.string(),
  generator: z.enum(['rules', 'llm']),
  configHash: z.string(),
  // Huella de la configuración de cada día al armar su rutina (permite rehacer un solo día).
  dayHashes: z.partialRecord(DayOfWeek, z.string()).optional(),
  // Bloque en que se armó: dentro del mismo bloque, los ejercicios de Fuerza se mantienen.
  cycleBlock: z.string().optional(),
  // Semana para la que se armó (lunes AAAA-MM-DD), si no es la de `generatedAt`: la que se arma el
  // domingo en la noche es para la semana siguiente.
  forWeek: z.string().optional(),
};

// La semana siguiente, armada el domingo en la noche. Espera dentro de la semana guardada hasta el
// lunes, cuando pasa a ser la vigente (ver domain/upcoming).
export const UpcomingWeekPlan = GeneratedWeekPlan.extend({ ...WeekPlanMeta, forWeek: z.string() });
export type UpcomingWeekPlan = z.infer<typeof UpcomingWeekPlan>;

export const StoredWeekPlan = GeneratedWeekPlan.extend({
  ...WeekPlanMeta,
  // Días de Fuerza planificados en cada semana (lunes AAAA-MM-DD → cantidad). Va aquí para que el
  // respaldo lo lleve a otro teléfono: sin esto, el ciclo se contaría distinto en cada uno.
  plannedByWeek: PlannedByWeek.optional(),
  // Va dentro de la semana guardada para que el respaldo la lleve; las versiones anteriores la ignoran.
  upcoming: UpcomingWeekPlan.optional(),
});
export type StoredWeekPlan = z.infer<typeof StoredWeekPlan>;

// ---------- Historial ----------

export const PainSide = z.enum(['left', 'right', 'both']);
export type PainSide = z.infer<typeof PainSide>;

export const SetLog = z.object({
  exerciseId: ExerciseId,
  setNo: z.number().int().positive(),
  targetReps: z.number().int().positive().nullable(), // lo planificado, para decidir la progresión
  repsDone: z.number().int().nonnegative().nullable(),
  durationSec: z.number().int().nonnegative().nullable(),
  weightKg: z.number().nonnegative().nullable(),
  plannedWeightKg: z.number().nonnegative().nullable().optional(), // si es mayor que weightKg, la persona lo bajó
  rpe: z.number().min(1).max(10).nullable(), // esfuerzo percibido (10 = no podía más)
  painFlag: z.boolean(), // hubo dolor moderado o fuerte (se mantiene por compatibilidad)
  // 0 nada · 1 leve · 2 moderado · 3 fuerte. Registros antiguos no lo tienen.
  painLevel: z.number().int().min(0).max(3).nullable().default(null),
  painSide: PainSide.nullable().optional(), // en ejercicios a un lado: dónde dolió
  // En ejercicios a un lado, si la persona lo marca: qué lado le costó más, o que estuvieron iguales.
  weakSide: z.enum(['left', 'right', 'even']).optional(),
  techniqueOk: z.boolean().optional(), // bloque A y fila técnica: la persona confirmó que mantuvo la técnica
  format: z.enum(['hiit', 'amrap']).optional(), // bloque C en circuito: no cuenta para subir cargas
});
export type SetLog = z.infer<typeof SetLog>;

export type PainLevel = 0 | 1 | 2 | 3;
// Registros antiguos solo tenían "Dolor" sí/no: cuenta como moderado.
export const painOf = (l: Pick<SetLog, 'painFlag' | 'painLevel'>): PainLevel =>
  (l.painLevel ?? (l.painFlag ? 2 : 0)) as PainLevel;

// Zonas para «¿Cómo llegas hoy?» cuando la persona llega con dolor.
export const BodyZone = z.enum(['shoulder', 'elbow_wrist', 'neck', 'low_back', 'hip', 'knee', 'ankle_foot']);
export type BodyZone = z.infer<typeof BodyZone>;

// Lo que la persona dice de cómo llega y cómo le fue. Manda sobre el plan del día y
// sobre la progresión siguiente, y se le envía a la IA.
export const CheckIn = z.object({
  arrival: z.enum(['energized', 'normal', 'tired', 'pain']),
  painZone: BodyZone.optional(),
  painLevel: z.number().int().min(1).max(3).optional(),
  afterWarmup: z.enum(['activated', 'tired', 'very_tired']).optional(),
});
export type CheckIn = z.infer<typeof CheckIn>;
// De más suave a más exigente: «Me quedé con ganas», «Bien» (right; antes se llamaba «Justo»),
// «Con lo justo» (tight: lo terminó al límite) y «Fue mucho».
export const Feeling = z.enum(['wanted_more', 'right', 'tight', 'too_much']);
export type Feeling = z.infer<typeof Feeling>;
export const PainFollowUp = z.enum(['better', 'same', 'worse']);
export type PainFollowUp = z.infer<typeof PainFollowUp>;
// «No puedo hacerlo»: no conoce el ejercicio, le resulta muy difícil, no se siente seguro o el
// lugar no se lo permite.
export const CantDoReason = z.enum(['dont_know', 'not_safe', 'no_place', 'too_hard']);
export type CantDoReason = z.infer<typeof CantDoReason>;

export const WorkoutSession = z.object({
  id: z.string(),
  day: DayOfWeek,
  location: z.enum(['home', 'park']),
  startedAt: z.string(),
  finishedAt: z.string(),
  completed: z.boolean(), // false si se terminó antes de tiempo
  sets: z.array(SetLog),
  // Resultado del desafío AMRAP, para compararlo cuando se repita.
  amrap: z
    .object({
      exerciseIds: z.array(ExerciseId),
      minutes: z.number().int().positive(),
      rounds: z.number().int().nonnegative(),
      extraReps: z.number().int().nonnegative(),
    })
    .optional(),
  checkIn: CheckIn.optional(),
  feeling: Feeling.optional(), // «¿Cómo estuvo hoy?» al terminar
  painFollowUp: PainFollowUp.optional(), // al día siguiente, si hubo dolor moderado o fuerte
  // Ejercicios que la persona no pudo hacer: se cambiaron por uno más simple y no vuelven por un ciclo.
  cantDo: z
    .array(z.object({ exerciseId: ExerciseId, reason: CantDoReason, replacedBy: ExerciseId.nullable() }))
    .optional(),
  // Ejercicios que hizo con la modificación más fácil: se mantienen, pero la próxima vez no sube la carga.
  modified: z.array(ExerciseId).optional(),
  // Día armado con las zonas que eligió la persona: cuenta como sesión y kilos movidos, pero no para
  // la progresión (cargas, etapa técnica, «mejoraste»). El dolor que marque sí cuenta siempre.
  chosenByUser: z.boolean().optional(),
  // Hecha en semana de descarga. No se guarda: la pone `markDeload` (domain/cycle) a partir del historial.
  deload: z.boolean().optional(),
});
export type WorkoutSession = z.infer<typeof WorkoutSession>;
