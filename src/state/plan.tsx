import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  type DayConfig,
  type DayOfWeek,
  PlannedByWeek,
  StoredWeekPlan,
  type UpcomingWeekPlan,
  WeekConfig,
} from '@/domain/schema';
import { keepUpcoming, promoteUpcoming, withUpcoming } from '@/domain/upcoming';
import { plannedThisWeek, setPlannedHistory, weekKey } from '@/domain/cycle';
import { withEvenAlternating } from '@/domain/sides';
import { backupBeforeOverwrite, loadSafely, parseWhole } from '@/lib/safeStore';
import {
  aheadMonday,
  applyDayChoice,
  type DayChoice,
  dayChoiceOf,
  defaultWeekConfig,
  normalizeDay,
  sameChoice,
} from '@/domain/week';

const WEEK_KEY = 'week-config.v1';
const PLAN_KEY = 'week-plan.v1';
// Cuándo cambió cada uno en este teléfono. Van en claves aparte para no tocar el formato guardado
// (la huella de la semana se calcula sobre su contenido). El respaldo las usa para saber cuál es más nuevo.
const WEEK_AT_KEY = 'week-config.updatedAt';
const PLAN_AT_KEY = 'week-plan.updatedAt';
// Días de Fuerza planificados cada semana: con eso el ciclo sabe si una semana pasada se cumplió.
const PLANNED_KEY = 'week-planned.v1';

type PlanState = {
  week: WeekConfig;
  plan: StoredWeekPlan | null;
  loading: boolean;
  /** Última vez que la semana o la rutina cambiaron en este teléfono (null = no se sabe). */
  weekUpdatedAt: string | null;
  planUpdatedAt: string | null;
  updateDay: (day: DayOfWeek, patch: (d: DayConfig) => DayConfig) => void;
  updateAllDays: (patch: (d: DayConfig) => DayConfig) => void;
  /** Aplica las partes elegidas a cada día; los días que ya las tienen no se tocan. */
  applyDayChoices: (choices: Partial<Record<DayOfWeek, DayChoice>>) => void;
  savePlan: (p: StoredWeekPlan) => Promise<void>;
  /** Guarda la semana siguiente (armada el domingo en la noche) sin tocar la vigente. */
  saveUpcoming: (p: UpcomingWeekPlan) => Promise<void>;
  /** Vuelve a la semana inicial y borra la rutina guardada. */
  resetPlan: () => Promise<void>;
  /** Trae la semana y la rutina de la nube, con la fecha que tenían allá. */
  importPlan: (
    w: WeekConfig | null,
    p: StoredWeekPlan | null,
    at?: { week?: string | null; plan?: string | null },
  ) => Promise<void>;
};

const PlanContext = createContext<PlanState | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [week, setWeek] = useState<WeekConfig>(defaultWeekConfig);
  const [plan, setPlan] = useState<StoredWeekPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [weekUpdatedAt, setWeekUpdatedAt] = useState<string | null>(null);
  const [planUpdatedAt, setPlanUpdatedAt] = useState<string | null>(null);
  // Hasta terminar la carga no se escribe: se guardaría la semana por defecto sobre la real.
  const loaded = useRef(false);
  const plannedRef = useRef<Record<string, number>>({});
  const weekRef = useRef(week);
  useEffect(() => {
    weekRef.current = week;
  }, [week]);
  const planRef = useRef(plan);
  useEffect(() => {
    planRef.current = plan;
  }, [plan]);
  // Claves cuya carga no dejó copia de lo que había: antes de escribirlas se reintenta la copia.
  const unsafe = useRef(new Set<string>());

  // Suma lo que venga de la rutina guardada o del respaldo; lo anotado en este teléfono manda.
  const mergePlanned = useCallback((extra: unknown) => {
    const parsed = PlannedByWeek.safeParse(extra);
    if (!parsed.success || !Object.keys(parsed.data).length) return;
    const next = { ...parsed.data, ...plannedRef.current };
    if (Object.keys(next).length === Object.keys(plannedRef.current).length) return;
    plannedRef.current = next;
    setPlannedHistory(next);
    AsyncStorage.setItem(PLANNED_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const write = useCallback(async (key: string, value: unknown) => {
    if (unsafe.current.has(key)) {
      await backupBeforeOverwrite(AsyncStorage, key);
      unsafe.current.delete(key);
    }
    await AsyncStorage.setItem(key, JSON.stringify(value));
  }, []);
  const stamp = useCallback((key: string, set: (at: string | null) => void, at: string | null) => {
    set(at);
    (at ? AsyncStorage.setItem(key, at) : AsyncStorage.removeItem(key)).catch(() => {});
  }, []);
  // `touch`: la persona cambió la semana (no es solo un ajuste de formato al cargar).
  const saveWeek = useCallback(
    (next: WeekConfig, touch = true) => {
      void write(WEEK_KEY, next).catch(() => {});
      if (touch) stamp(WEEK_AT_KEY, setWeekUpdatedAt, new Date().toISOString());
    },
    [stamp, write],
  );

  useEffect(() => {
    // Lo que no se entiende (por ejemplo, tras un cambio de formato) queda copiado en `.bak`.
    Promise.all([
      loadSafely(AsyncStorage, WEEK_KEY, parseWhole(WeekConfig)),
      loadSafely(AsyncStorage, PLAN_KEY, parseWhole(StoredWeekPlan)),
      AsyncStorage.getItem(WEEK_AT_KEY).catch(() => null),
      AsyncStorage.getItem(PLAN_AT_KEY).catch(() => null),
      AsyncStorage.getItem(PLANNED_KEY).catch(() => null),
    ]).then(([weekRes, planRes, weekAt, planAt, plannedRaw]) => {
      try {
        const planned = PlannedByWeek.safeParse(JSON.parse(plannedRaw ?? '{}'));
        if (planned.success) {
          plannedRef.current = planned.data;
          setPlannedHistory(planned.data);
        }
      } catch {
        // Sin registro: el ciclo usa la configuración de hoy, como antes.
      }
      mergePlanned(planRes.value?.plannedByWeek);
      setWeekUpdatedAt(weekAt);
      if (!weekRes.safe) unsafe.current.add(WEEK_KEY);
      if (!planRes.safe) unsafe.current.add(PLAN_KEY);
      const w = weekRes.value;
      // Una semana armada el domingo que quedó esperando (versión 1.33.0 o anterior) pasa a ser la vigente.
      const p = promoteUpcoming(planRes.value);
      if (p && p !== planRes.value) {
        void write(PLAN_KEY, p).catch(() => {});
        stamp(PLAN_AT_KEY, setPlanUpdatedAt, new Date().toISOString());
      } else setPlanUpdatedAt(planAt);
      loaded.current = true;
      if (w) {
        const fixed = { days: w.days.map(normalizeDay) };
        setWeek(fixed);
        if (fixed.days.some((d, i) => d !== w.days[i])) {
          saveWeek(fixed, false);
        }
      }
      setPlan(p && withEvenAlternating(p)); // la semana ya armada también
      setLoading(false);
    });
  }, [mergePlanned, saveWeek, stamp, write]);

  // Lo mismo si llega desde otro teléfono con una versión anterior, o al volver a la app.
  useEffect(() => {
    const check = () => {
      const current = planRef.current;
      const next = promoteUpcoming(current);
      if (!loaded.current || !next || next === current) return;
      planRef.current = next;
      setPlan(next);
      void write(PLAN_KEY, next).catch(() => {});
      stamp(PLAN_AT_KEY, setPlanUpdatedAt, new Date().toISOString());
    };
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [stamp, write]);

  const updateDay = useCallback(
    (day: DayOfWeek, patch: (d: DayConfig) => DayConfig) => {
      setWeek((prev) => {
        if (!loaded.current) return prev;
        const next = { days: prev.days.map((d) => (d.day === day ? patch(d) : d)) };
        saveWeek(next);
        return next;
      });
    },
    [saveWeek],
  );

  const applyDayChoices = useCallback(
    (choices: Partial<Record<DayOfWeek, DayChoice>>) => {
      setWeek((prev) => {
        if (!loaded.current) return prev;
        const next = {
          days: prev.days.map((d) => {
            const c = choices[d.day];
            return !c || sameChoice(dayChoiceOf(d), c) ? d : applyDayChoice(d, c);
          }),
        };
        saveWeek(next);
        return next;
      });
    },
    [saveWeek],
  );

  const updateAllDays = useCallback(
    (patch: (d: DayConfig) => DayConfig) => {
      setWeek((prev) => {
        if (!loaded.current) return prev;
        const next = { days: prev.days.map(patch) };
        saveWeek(next);
        return next;
      });
    },
    [saveWeek],
  );

  // Venga de las reglas o de la IA, los alternados quedan en número par (ver evenAlternatingReps).
  const savePlan = useCallback(
    async (raw: StoredWeekPlan) => {
      // Deja anotado cuántos días de Fuerza tiene esta semana, para juzgarla después con eso.
      // La semana armada el domingo para la que viene se anota en su propia semana.
      const key = aheadMonday(raw) && raw.forWeek ? raw.forWeek : weekKey();
      plannedRef.current = { ...plannedRef.current, [key]: plannedThisWeek(weekRef.current.days) };
      setPlannedHistory(plannedRef.current);
      AsyncStorage.setItem(PLANNED_KEY, JSON.stringify(plannedRef.current)).catch(() => {});
      // La semana siguiente que espera (armada el domingo) no se pierde al cambiar la vigente.
      const { upcoming: _upcoming, ...current } = withEvenAlternating(raw);
      const p = { ...current, plannedByWeek: plannedRef.current, ...keepUpcoming(planRef.current) };
      await write(PLAN_KEY, p);
      planRef.current = p;
      setPlan(p);
      stamp(PLAN_AT_KEY, setPlanUpdatedAt, new Date().toISOString());
    },
    [stamp, write],
  );

  const saveUpcoming = useCallback(
    async (raw: UpcomingWeekPlan) => {
      plannedRef.current = { ...plannedRef.current, [raw.forWeek]: plannedThisWeek(weekRef.current.days) };
      setPlannedHistory(plannedRef.current);
      AsyncStorage.setItem(PLANNED_KEY, JSON.stringify(plannedRef.current)).catch(() => {});
      // Pasa a ser la vigente de inmediato: la semana anterior ya terminó (desde la 1.34.0).
      const p = promoteUpcoming({
        ...withUpcoming(planRef.current, withEvenAlternating(raw)),
        plannedByWeek: plannedRef.current,
      })!;
      await write(PLAN_KEY, p);
      planRef.current = p;
      setPlan(p);
      stamp(PLAN_AT_KEY, setPlanUpdatedAt, new Date().toISOString());
    },
    [stamp, write],
  );

  const resetPlan = useCallback(async () => {
    await AsyncStorage.multiRemove([WEEK_KEY, PLAN_KEY, WEEK_AT_KEY, PLAN_AT_KEY, PLANNED_KEY]);
    plannedRef.current = {};
    setPlannedHistory({});
    setWeekUpdatedAt(null);
    setPlanUpdatedAt(null);
    setWeek(defaultWeekConfig());
    setPlan(null);
  }, []);

  const importPlan = useCallback(
    async (w: WeekConfig | null, p: StoredWeekPlan | null, at: { week?: string | null; plan?: string | null } = {}) => {
      if (w) {
        const fixed = { days: w.days.map(normalizeDay) };
        await write(WEEK_KEY, fixed);
        setWeek(fixed);
        stamp(WEEK_AT_KEY, setWeekUpdatedAt, at.week ?? null);
      }
      if (p) {
        mergePlanned(p.plannedByWeek);
        // Si en la nube quedó una semana armada el domingo y ya llegó su lunes, pasa a ser la vigente.
        const current = promoteUpcoming(p) ?? p;
        await write(PLAN_KEY, current);
        planRef.current = current;
        setPlan(current);
        stamp(PLAN_AT_KEY, setPlanUpdatedAt, current === p ? (at.plan ?? null) : new Date().toISOString());
      }
    },
    [mergePlanned, stamp, write],
  );

  return (
    <PlanContext.Provider
      value={{
        week,
        plan,
        loading,
        weekUpdatedAt,
        planUpdatedAt,
        updateDay,
        updateAllDays,
        applyDayChoices,
        savePlan,
        saveUpcoming,
        resetPlan,
        importPlan,
      }}
    >
      {children}
    </PlanContext.Provider>
  );
}

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error('usePlan debe usarse dentro de <PlanProvider>');
  return ctx;
}
