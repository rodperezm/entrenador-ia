import { useState } from 'react';
import { trainingStamp } from '@/domain/profileStamp';
import { EXERCISES } from '@/data/exercises.seed';
import { guardAiPlan } from '@/domain/aiGuard';
import { bodyFat, calcIndices } from '@/domain/body';
import { cycleInfo } from '@/domain/cycle';
import { generateWeekByRules, weekLocks } from '@/domain/generator';
import { planningAt } from '@/domain/clock';
import {
  aheadMonday,
  canArmUpcoming,
  configHash,
  dayConfigHash,
  dayHashes,
  isFromPastWeek,
  mondayKey,
  nextMonday,
} from '@/domain/week';
import { useBody } from '@/state/body';
import { useHistory } from '@/state/history';
import { usePlan } from '@/state/plan';
import { useProfile } from '@/state/profile';
import { showToast } from '@/components/Toast';
import { isOnline } from '@/lib/online';
import { AiPlanError, buildAiRequest, generateWeekWithAi } from './aiPlan';
import { mergeReadjusted, remainingDays } from './readjust';

// Arma la semana completa: primero con la IA y, si falla, con las reglas de la app.
// Lo usan «Hoy», «Mi semana» y la pantalla de un día cuando la semana aún está vacía.
export function useGenerateWeek() {
  const { profile } = useProfile();
  const { week, plan, savePlan, saveUpcoming } = usePlan();
  const { sessions } = useHistory();
  const { records, folds } = useBody();
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Arma con IA la semana que viene, desde el domingo en la noche (ver canArmUpcoming). Todo se calcula
  // como si ya fuera el lunes (ciclo, deportes de esa semana, zonas). Queda guardada aparte: la semana
  // en curso y la sesión del domingo no se tocan. Si algo falla no se guarda nada: el lunes se arma
  // como siempre.
  const generateUpcoming = async () => {
    if (!profile) return;
    if (!isOnline()) {
      setNotice('Estás sin conexión. Cuando vuelva podrás armar tu próxima semana; si no, el lunes.');
      return;
    }
    const monday = nextMonday(new Date());
    setGenerating(true);
    setNotice(null);
    try {
      const stamp = trainingStamp(profile);
      const last = records[0];
      const idx = last ? calcIndices(last, profile.heightCm) : null;
      const fat = folds[0] ? bodyFat(folds[0], profile.birthDate).pct : null;
      const ready = planningAt(monday, () => {
        const cycleBlock = cycleInfo(sessions, profile, week.days).blockStart;
        return {
          meta: {
            generatedAt: new Date().toISOString(),
            forWeek: mondayKey(monday),
            configHash: configHash(week, stamp),
            dayHashes: dayHashes(week, stamp),
            cycleBlock,
          },
          ...weekLocks(plan, cycleBlock, EXERCISES, week.days),
          request: buildAiRequest(
            week,
            profile,
            EXERCISES,
            sessions,
            { imc: idx?.imc ?? null, ice: idx?.ice ?? null, fatPct: fat, weightKg: last?.weightKg ?? null },
            plan,
          ),
        };
      });
      const { plan: aiPlan } = await generateWeekWithAi(ready.request, week);
      const guarded = planningAt(monday, () =>
        guardAiPlan(aiPlan, {
          days: week.days,
          profile,
          exercises: EXERCISES,
          history: sessions,
          lockedByDay: ready.lockedByDay,
          rotate: ready.rotate,
          mainCandidates: ready.request.candidates
            .filter((c) => c.blocks.includes('main_strength'))
            .map((c) => c.id),
        }),
      );
      await saveUpcoming({ ...guarded, ...ready.meta, generator: 'llm' });
    } catch (err) {
      if (err instanceof AiPlanError && err.code === 'session_lost') {
        setNotice(
          'Tu sesión se cerró en este teléfono. Vuelve a entrar con tu correo en «Cuenta y respaldo» para armar tu semana con IA.',
        );
      } else if (err instanceof AiPlanError && err.code === 'weekly_limit') {
        setNotice('Ya usaste tu semana con IA de la semana que viene. El lunes la armamos con las reglas de la app.');
      } else {
        const reason = err instanceof AiPlanError ? err.message : 'error inesperado';
        console.warn(`IA no disponible para la próxima semana: ${reason}`);
        setNotice('Esta vez la IA no respondió. Puedes intentarlo de nuevo; si no, el lunes armas tu semana.');
      }
    } finally {
      setGenerating(false);
    }
  };

  const generate = async () => {
    if (!profile) return;
    // Con la semana que viene ya armada (o el domingo desde las 21:00, fuera de la preparación), volver a
    // armar es volver a armar la semana que viene. Si no, se armaba la semana que terminaba y se
    // guardaba encima (incidente del 13-12-2026).
    if (aheadMonday(plan) || (canArmUpcoming() && !cycleInfo(sessions, profile, week.days).preparation)) {
      await generateUpcoming();
      return;
    }
    setGenerating(true);
    setNotice(null);
    const meta = {
      generatedAt: new Date().toISOString(),
      configHash: configHash(week, trainingStamp(profile)),
      dayHashes: dayHashes(week, trainingStamp(profile)),
      cycleBlock: cycleInfo(sessions, profile, week.days).blockStart,
    };
    // Misma semana: la Fuerza se conserva. Semana nueva del mismo ciclo: se conservan las anclas
    // (para medir el progreso) y el resto rota, para que la semana no sea una copia.
    const { lockedByDay, rotate } = weekLocks(plan, meta.cycleBlock, EXERCISES, week.days);
    // La preparación previa al lunes es técnica: la arman las reglas, sin gastar IA.
    if (cycleInfo(sessions, profile, week.days).preparation) {
      // Se arma al instante y sin pantalla de espera: sin un aviso no queda claro si pasó algo.
      try {
        const result = generateWeekByRules(week, profile, EXERCISES, sessions, Date.now(), lockedByDay, rotate);
        await savePlan({ ...result, ...meta, generator: 'rules' });
        showToast('Listo: armamos tus días de preparación.');
      } catch {
        setNotice('No pudimos armar tus días de preparación. Inténtalo de nuevo.');
      }
      setGenerating(false);
      return;
    }
    // Sin conexión se avisa de inmediato, en vez de esperar a que la consulta falle.
    if (!isOnline()) {
      const hasCurrentWeek = !!plan?.days.length && !isFromPastWeek(plan);
      if (!hasCurrentWeek) {
        const result = generateWeekByRules(week, profile, EXERCISES, sessions, Date.now(), lockedByDay, rotate);
        await savePlan({ ...result, ...meta, generator: 'rules' });
      }
      setNotice(
        hasCurrentWeek
          ? 'Estás sin conexión: tu semana sigue igual. Cuando vuelva, podrás armarla con IA.'
          : 'Estás sin conexión: armamos tu semana con las reglas de la app. Cuando vuelva, puedes pedirla con IA.',
      );
      setGenerating(false);
      return;
    }
    try {
      const last = records[0];
      const idx = last ? calcIndices(last, profile.heightCm) : null;
      const fat = folds[0] ? bodyFat(folds[0], profile.birthDate).pct : null;
      const request = buildAiRequest(
        week,
        profile,
        EXERCISES,
        sessions,
        {
          imc: idx?.imc ?? null,
          ice: idx?.ice ?? null,
          fatPct: fat,
          weightKg: last?.weightKg ?? null,
        },
        plan,
      );
      const { plan: aiPlan } = await generateWeekWithAi(request, week);
      const guarded = guardAiPlan(aiPlan, {
        days: week.days,
        profile,
        exercises: EXERCISES,
        history: sessions,
        lockedByDay,
        rotate,
        mainCandidates: request.candidates.filter((c) => c.blocks.includes('main_strength')).map((c) => c.id),
      });
      await savePlan({ ...guarded, ...meta, generator: 'llm' });
    } catch (err) {
      // Sesión cerrada: se avisa para volver a entrar, sin gastar la semana con IA de otra cuenta.
      if (err instanceof AiPlanError && err.code === 'session_lost') {
        const hasCurrentWeek = !!plan?.days.length && !isFromPastWeek(plan);
        if (!hasCurrentWeek) {
          const result = generateWeekByRules(week, profile, EXERCISES, sessions, Date.now(), lockedByDay, rotate);
          await savePlan({ ...result, ...meta, generator: 'rules' });
        }
        setNotice(
          `Tu sesión se cerró en este teléfono. Vuelve a entrar con tu correo en «Cuenta y respaldo» para armar tu semana con IA.${
            hasCurrentWeek ? ' Tu semana sigue igual.' : ' Por ahora la armamos con las reglas de la app.'
          }`,
        );
        setGenerating(false);
        return;
      }
      // Límite semanal: si ya hay una semana armada, se conserva tal como está.
      if (err instanceof AiPlanError && err.code === 'weekly_limit') {
        const hasCurrentWeek = !!plan?.days.length && !isFromPastWeek(plan);
        if (hasCurrentWeek) {
          setNotice('Ya armaste tu semana con IA. Tu semana sigue igual; el domingo desde las 21:00 podrás armar la siguiente.');
          setGenerating(false);
          return;
        }
        const result = generateWeekByRules(week, profile, EXERCISES, sessions, Date.now(), lockedByDay, rotate);
        await savePlan({ ...result, ...meta, generator: 'rules' });
        setNotice('Ya usaste tu semana con IA. Esta vez la armamos con las reglas de la app.');
        setGenerating(false);
        return;
      }
      // Respaldo: reglas dentro de la app (sin conexión, sin clave, etc.).
      const result = generateWeekByRules(week, profile, EXERCISES, sessions, Date.now(), lockedByDay, rotate);
      await savePlan({ ...result, ...meta, generator: 'rules' });
      const reason = err instanceof AiPlanError ? err.message : 'error inesperado';
      console.warn(`IA no disponible: ${reason}`);
      setNotice(
        'Esta vez la IA no respondió, pero tu semana ya está lista. Puedes volver a intentarlo con IA.',
      );
    } finally {
      setGenerating(false);
    }
  };

  // Reajusta con IA solo los días que faltan de la semana (por ejemplo, tras anotar un partido a mitad
  // de semana). Gasta una de las semanas con IA del plan de la persona: si ya no le quedan, la
  // función responde weekly_limit y la semana queda como estaba (las reglas ya la ajustaron).
  const readjust = async () => {
    if (!profile || !plan) return;
    const remaining = remainingDays(week.days, sessions);
    if (!remaining.length) return;
    if (!isOnline()) {
      setNotice('Estás sin conexión: tu semana sigue igual. Cuando vuelva, podrás volver a armarla con IA.');
      return;
    }
    setGenerating(true);
    setNotice(null);
    try {
      const cycleBlock = cycleInfo(sessions, profile, week.days).blockStart;
      const { lockedByDay, rotate } = weekLocks(plan, cycleBlock, EXERCISES, week.days);
      const last = records[0];
      const idx = last ? calcIndices(last, profile.heightCm) : null;
      const fat = folds[0] ? bodyFat(folds[0], profile.birthDate).pct : null;
      const full = buildAiRequest(
        week,
        profile,
        EXERCISES,
        sessions,
        { imc: idx?.imc ?? null, ice: idx?.ice ?? null, fatPct: fat, weightKg: last?.weightKg ?? null },
        plan,
      );
      const request = { ...full, week: full.week.filter((d) => remaining.includes(d.day)) };
      if (!request.week.length) {
        setNotice('Los días que faltan los arma la app (Movilidad o Estiramiento): no hace falta la IA.');
        return;
      }
      const { plan: aiPlan } = await generateWeekWithAi(request, week);
      const guarded = guardAiPlan(aiPlan, {
        days: week.days,
        profile,
        exercises: EXERCISES,
        history: sessions,
        lockedByDay,
        rotate,
        mainCandidates: request.candidates.filter((c) => c.blocks.includes('main_strength')).map((c) => c.id),
      });
      const stamp = trainingStamp(profile);
      await savePlan(
        mergeReadjusted(plan, guarded, remaining, (day) =>
          dayConfigHash(week.days.find((d) => d.day === day)!, stamp, week),
        ),
      );
      setNotice('Listo: la IA reajustó los días que te quedan de la semana.');
    } catch (err) {
      if (err instanceof AiPlanError && err.code === 'weekly_limit') {
        setNotice(
          'Tu plan ya usó sus semanas con IA de esta semana. Tus días siguen ajustados con las reglas de la app.',
        );
      } else {
        const reason = err instanceof AiPlanError ? err.message : 'error inesperado';
        console.warn(`IA no disponible para reajustar: ${reason}`);
        setNotice('Esta vez la IA no respondió. Tus días siguen como estaban; puedes intentarlo de nuevo.');
      }
    } finally {
      setGenerating(false);
    }
  };

  return { generate, readjust, generateUpcoming, generating, notice };
}
