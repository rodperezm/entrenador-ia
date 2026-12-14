import Ionicons from '@expo/vector-icons/Ionicons';
import { ProtectionNotice } from '@/components/ProtectionNotice';
import { trainingStamp } from '@/domain/profileStamp';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { cycleInfo } from '@/domain/cycle';
import { LADDER } from '@/domain/ladder';
import { EXERCISES, EXERCISES_BY_ID } from '@/data/exercises.seed';
import { finisherOffer } from '@/domain/finisher';
import { strongPainIds } from '@/domain/generator';
import { dayMinutes } from '@/domain/timeBudget';
import { weekFocus } from '@/domain/strength';
import { aheadMonday, canArmUpcoming, DAY_LONG, isFromPastWeek, isToday, planDate, staleDays } from '@/domain/week';
import { countExercises, describeDayConfig } from '@/features/planner/describe';
import { KettlebellAdviceCard } from '@/features/planner/KettlebellAdviceCard';
import { useGenerateWeek } from '@/features/planner/useGenerateWeek';
import { WeekCard } from '@/features/planner/WeekCard';
import { WeekStrip } from '@/features/planner/WeekStrip';
import { MovedNotice } from '@/features/account/MovedNotice';
import { TermsNotice } from '@/features/account/TermsNotice';
import { UnfinishedWorkoutCard } from '@/features/workout/draft';
import { PainFollowUpCard } from '@/features/workout/PainFollowUpCard';
import { useOnline } from '@/lib/online';
import { CLOUD_BACKUP_READY } from '@/lib/cloudSync';
import { useHistory } from '@/state/history';
import { usePlan } from '@/state/plan';
import { useProfile } from '@/state/profile';
import { useSync } from '@/state/sync';
import { colors, display, radius, spacing } from '@/theme';

const SEEN_BLOCK_KEY = 'seen-block.v1';
const SEEN_LADDER_KEY = 'seen-ladder-intro.v1';
const LADDER_INTRO_AFTER_MS = 7 * 24 * 3600 * 1000;

export default function TodayScreen() {
  const { profile } = useProfile();
  const { week, plan } = usePlan();
  const { sessions } = useHistory();
  const { enabled: syncEnabled, status: syncStatus } = useSync();
  const { generate, readjust, generateUpcoming, generating, notice } = useGenerateWeek();
  const online = useOnline();
  const { generate: generateOnOpen } = useLocalSearchParams<{ generate?: string }>();
  const generatedOnOpen = useRef(false);
  const [seenBlock, setSeenBlock] = useState<string | null>(null);
  const [seenLadder, setSeenLadder] = useState<boolean | null>(null);
  // Momento de la última vez que se abrió o volvió a la app: sirve de «ahora» para los avisos.
  const [resumedAt, setResumedAt] = useState(() => Date.now());

  // Al volver a la app se recalcula: pudo empezar un nuevo día o una nueva semana.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setResumedAt(Date.now());
    });
    return () => sub.remove();
  }, []);

  // Al terminar el perfil, «Armar mi semana» llega aquí y arma la primera rutina.
  useEffect(() => {
    if (generateOnOpen !== '1' || generatedOnOpen.current || !profile) return;
    generatedOnOpen.current = true;
    router.setParams({ generate: undefined });
    generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generateOnOpen, profile]);

  useEffect(() => {
    AsyncStorage.getItem(SEEN_BLOCK_KEY)
      .then((seen) => setSeenBlock(seen ?? ''))
      .catch(() => {});
    AsyncStorage.getItem(SEEN_LADDER_KEY)
      .then((seen) => setSeenLadder(seen === '1'))
      .catch(() => {});
  }, []);

  if (!profile) return null;

  const stale = !!plan && staleDays(plan, week, trainingStamp(profile)).size > 0;
  const activeDays = week.days.filter((d) => d.active).length;
  // Con la semana que viene ya armada (domingo en la noche), el ciclo es el de esa semana.
  const cycle = cycleInfo(sessions, profile, week.days, planDate(plan));
  const pendingWeek = !!plan && activeDays > 0 && isFromPastWeek(plan);
  const newBlock = cycle.block > 1 && !pendingWeek && seenBlock !== null && seenBlock !== cycle.blockStart;
  const dismissNewBlock = () => {
    setSeenBlock(cycle.blockStart);
    AsyncStorage.setItem(SEEN_BLOCK_KEY, cycle.blockStart).catch(() => {});
  };
  // Una sola vez, al cumplir la primera semana de entrenamiento: cómo es su camino con la kettlebell.
  const firstSession = sessions.reduce<number | null>((min, s) => {
    const t = Date.parse(s.finishedAt);
    return min == null || t < min ? t : min;
  }, null);
  const ladderIntro =
    seenLadder === false && firstSession != null && resumedAt - firstSession >= LADDER_INTRO_AFTER_MS && !newBlock;
  const dismissLadderIntro = () => {
    setSeenLadder(true);
    AsyncStorage.setItem(SEEN_LADDER_KEY, '1').catch(() => {});
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.hello}>{profile.displayName ? `Hola, ${profile.displayName}` : 'Hola'} 👋</Text>
      <Link href="/plan-info" style={styles.lead}>
        {cycle.preparation
          ? 'Preparación · Tu Semana 1 empieza el lunes ›'
          : `Ciclo ${cycle.block} · Semana ${cycle.week}: ${cycle.weekName} · Foco: ${cycle.phaseName} ›`}
      </Link>

      {newBlock && (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Nuevo ciclo</Text>
          <Text style={styles.noticeText}>
            Mantuvimos tus patrones y cambiamos algunos ejercicios para que tu cuerpo siga progresando.
          </Text>
          <Button label="Entendido" variant="ghost" onPress={dismissNewBlock} />
        </View>
      )}

      {ladderIntro && (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Así vas a avanzar con la kettlebell</Text>
          <Text style={styles.noticeText}>
            Tu camino tiene 15 pasos, de la bisagra al snatch. Vas en el paso {cycle.stage}: {LADDER[cycle.stage - 1].name}.
          </Text>
          <Button
            label="Ver el camino"
            onPress={() => {
              dismissLadderIntro();
              router.push('/camino');
            }}
          />
          <Button label="Entendido" variant="ghost" onPress={dismissLadderIntro} />
        </View>
      )}

      {!online && (
        <View style={styles.offline} accessibilityRole="alert">
          <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
          <Text style={styles.offlineText}>
            Sin conexión. Puedes entrenar de todos modos; tu semana con IA y el respaldo esperan a que vuelva.
          </Text>
        </View>
      )}
      <MovedNotice />
      <TermsNotice />
      <UnfinishedWorkoutCard />
      <PainFollowUpCard />
      <TodayCard generating={generating} onGenerate={generate} />
      <WeekCard
        generating={generating}
        onGenerate={generate}
        onReadjust={readjust}
        onGenerateUpcoming={generateUpcoming}
      />
      <KettlebellAdviceCard />

      {stale && !pendingWeek && !canArmUpcoming() && (
        <Link href="/week" style={styles.warnLink}>
          Algunos días cambiaron. Revísalos en tu semana ›
        </Link>
      )}
      {notice && (
        <View style={styles.warn}>
          <Text style={styles.warnText}>{notice}</Text>
        </View>
      )}

      <WeekStrip />

      <Link href="/progress" style={styles.progress}>
        Ver tu progreso ›
      </Link>

      {/* Quienes empezaron antes de pedir el correo: se les invita hasta que creen su cuenta. */}
      {syncEnabled && syncStatus === 'signed_out' && (
        <Link href="/account" style={styles.backup}>
          Tu sesión se cerró: vuelve a entrar con tu correo para seguir respaldando ›
        </Link>
      )}
      {CLOUD_BACKUP_READY && !syncEnabled && (
        <Link href="/account" style={styles.backup}>
          Crea tu cuenta con tu correo para no perder tu avance ›
        </Link>
      )}
    </ScrollView>
  );
}

// Lo que toca hoy, para entrar a entrenar con un solo toque. Si la semana que viene ya está armada
// (domingo en la noche), lo que toca mañana lunes: la semana anterior terminó.
function TodayCard({ generating, onGenerate }: { generating: boolean; onGenerate: () => void }) {
  const { profile } = useProfile();
  const { week, plan } = usePlan();
  const { sessions } = useHistory();
  const ahead = aheadMonday(plan);
  const cfg = week.days.find((d) => (ahead ? d.day === 'mon' : isToday(d.day)));
  if (!profile || !cfg) return null;

  const dayPlan = plan?.days.find((p) => p.day === cfg.day);
  const stale = !!plan && staleDays(plan, week, trainingStamp(profile)).has(cfg.day);
  const trained = !ahead && sessions.some((s) => new Date(s.finishedAt).toDateString() === new Date().toDateString());
  const cycle = cycleInfo(sessions, profile, week.days, ahead ?? undefined);
  const preparing = cycle.preparation;
  const pendingWeek = !!plan && week.days.some((d) => d.active) && isFromPastWeek(plan);
  const painful = strongPainIds(sessions);
  const painfulToday = (dayPlan?.blocks ?? [])
    .flatMap((b) => b.slots)
    .filter((s) => painful.includes(s.exerciseId))
    .map((s) => EXERCISES_BY_ID.get(s.exerciseId)?.name.es ?? s.exerciseId);
  const openDay = () => router.push({ pathname: '/day/[day]', params: { day: cfg.day } });

  let title = `${ahead ? 'Mañana' : 'Hoy'}, ${DAY_LONG[cfg.day].toLowerCase()}`;
  let detail = describeDayConfig(cfg, profile.conditions.length > 0, weekFocus(week.days, ahead ?? undefined)[cfg.day]?.focus);
  let action: { label: string; onPress: () => void; ghost?: boolean } | null = null;
  let tooLong = false;
  let closingNote: string | null = null;

  const weekMissing = !plan?.days.length || pendingWeek;
  // Sin semana armada, el recuadro semanal es el que lleva la acción.
  const waitingWeek = weekMissing && !preparing;

  if (weekMissing && preparing) {
    title = 'Arma tus días de preparación';
    detail =
      'Tu ciclo empieza el lunes, con un buen plan. Hasta entonces, días de técnica para conocer la app y los ejercicios.';
    action = { label: 'Armar mi preparación', onPress: onGenerate };
  } else if (waitingWeek && cfg.active) {
    detail = canArmUpcoming()
      ? 'Hoy no tienes una rutina armada. Más abajo puedes armar tu semana que viene.'
      : 'Tu rutina de hoy aparece cuando armes la semana.';
  } else if (!cfg.active) {
    detail = 'Día de descanso. Recuperar también es parte del entrenamiento.';
  } else if (!dayPlan || (stale && !trained)) {
    detail = 'Este día cambió y necesita su rutina.';
    // Arma al entrar al día (ver `armar` en day/[day].tsx): un toque, y se ve la rutina lista.
    action = {
      label: 'Armar la rutina de hoy',
      onPress: () => router.push({ pathname: '/day/[day]', params: { day: cfg.day, armar: '1' } }),
    };
  } else if (trained) {
    title = 'Hoy ya entrenaste 💪';
    detail = `${countExercises(dayPlan)} ejercicios · ≈ ${dayMinutes(dayPlan.blocks)} min`;
    action = { label: 'Ver la rutina de hoy', onPress: openDay, ghost: true };
  } else if (painfulToday.length) {
    title = 'Antes de entrenar';
    detail = `Marcaste dolor fuerte en ${painfulToday.join(', ')}. Rehaz este día para cambiarlo por uno más suave.`;
    action = { label: 'Revisar la rutina de hoy', onPress: openDay };
  } else {
    const minutes = dayMinutes(dayPlan.blocks);
    detail = `${countExercises(dayPlan)} ejercicios · ≈ ${minutes} min`;
    tooLong = minutes > cfg.availableMinutes && !dayPlan.timeNoticeDismissed && !cfg.fitToTime;
    const closing = finisherOffer({
      slots: dayPlan.blocks
        .filter((b) => b.type === 'main_strength')
        .flatMap((b) => b.slots.map((slot, i) => ({ key: `c${i}`, slot })))
        .filter((s) => s.slot.role === 'C'),
      dayExerciseIds: dayPlan.blocks.flatMap((b) => b.slots.map((s) => s.exerciseId)),
      location: dayPlan.location,
      profile,
      exercises: EXERCISES,
      history: sessions,
      cycle,
      advice: dayPlan.finisher,
    });
    // Solo se anuncia cuando hay una sugerencia; el cierre normal no necesita aviso.
    if (closing && closing.suggested !== 'normal') {
      const who = dayPlan.finisher ? 'La IA te sugiere' : 'Te sugerimos';
      closingNote =
        closing.suggested === 'hiit'
          ? `${who} cerrar con HIIT · ≈ ${closing.hiit.minutes} min`
          : `${who} cerrar con AMRAP · ${closing.amrap.minutes} min`;
    }
    action = {
      label: 'Empezar entrenamiento',
      onPress: () => router.push({ pathname: '/workout/[day]', params: { day: cfg.day } }),
    };
  }

  return (
    <View style={[styles.today, waitingWeek && styles.todayQuiet]}>
      <Text style={styles.todayTitle}>{title}</Text>
      <Text style={styles.todayDetail}>{detail}</Text>
      {cfg.active && !!dayPlan && !weekMissing && <ProtectionNotice conditions={profile.conditions} compact />}
      {tooLong && (
        <Link href={{ pathname: '/day/[day]', params: { day: cfg.day } }} style={styles.warnLink}>
          Completa toma más de tus {cfg.availableMinutes} min. Revísala ›
        </Link>
      )}
      {closingNote && (
        <View style={styles.closing}>
          <Ionicons name="flash-outline" size={18} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.closingText}>{closingNote}</Text>
            <Text style={styles.closingHint}>Lo eliges al llegar al bloque C.</Text>
          </View>
        </View>
      )}
      {action && (
        <Button
          label={action.label}
          onPress={action.onPress}
          variant={action.ghost ? 'ghost' : 'primary'}
          disabled={generating}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  today: {
    // La tarjeta de hoy es lo principal de la pantalla: fondo más claro, borde marcado y más aire.
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.accent,
    padding: spacing.xl,
    gap: spacing.md,
  },
  todayQuiet: { borderColor: colors.border, borderWidth: 1, backgroundColor: colors.surface },
  closing: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  closingText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  closingHint: { color: colors.textMuted, fontSize: 13 },
  todayTitle: { color: colors.text, ...display(28) },
  todayDetail: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  notice: { backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  noticeTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  noticeText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  backup: { color: colors.link, fontSize: 14, fontWeight: '700' },
  progress: { color: colors.link, fontSize: 15, fontWeight: '700', textAlign: 'center', padding: spacing.sm },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  hello: { color: colors.text, ...display(32) },
  lead: { color: colors.textMuted, fontSize: 14, marginBottom: spacing.sm },
  warn: { backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: spacing.md },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  offlineText: { color: colors.warning, fontSize: 13, lineHeight: 18, flex: 1 },
  warnText: { color: colors.warning, fontSize: 13, lineHeight: 18 },
  warnLink: { color: colors.warning, fontSize: 14, fontWeight: '700' },
});
