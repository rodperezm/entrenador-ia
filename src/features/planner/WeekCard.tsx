import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { EXERCISES } from '@/data/exercises.seed';
import { cycleInfo } from '@/domain/cycle';
import { missingPatterns } from '@/domain/patterns';
import { canArmUpcoming, isFromPastWeek, UPCOMING_FROM_HOUR } from '@/domain/week';
import { useHistory } from '@/state/history';
import { usePlan } from '@/state/plan';
import { useProfile } from '@/state/profile';
import { colors, radius, spacing } from '@/theme';
import { AiProgress } from './AiProgress';
import { remainingDays } from './readjust';
import { UpcomingWeekCard } from './UpcomingWeekCard';
import { WeekSports } from './WeekSports';

// Recuadro semanal de Hoy: siempre visible, se activa cuando toca armar la semana.
export function WeekCard({
  generating,
  onGenerate,
  onReadjust,
  onGenerateUpcoming,
}: {
  generating: boolean;
  onGenerate: () => void;
  /** Reajusta con IA los días que faltan (gasta una semana con IA del plan). */
  onReadjust?: () => void;
  /** Arma la semana que viene (el domingo desde las 21:00). */
  onGenerateUpcoming?: () => void;
}) {
  const { profile } = useProfile();
  const { week, plan } = usePlan();
  const { sessions } = useHistory();
  // Se revisa cada minuto: a las 21:00 del domingo el recuadro cambia aunque la app siga abierta.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  if (!profile || !week.days.some((d) => d.active)) return null;

  if (onGenerateUpcoming && canArmUpcoming(now)) {
    return <UpcomingWeekCard generating={generating} onGenerate={onGenerateUpcoming} now={now} />;
  }

  const cycle = cycleInfo(sessions, profile, week.days);
  const armed = !!plan?.days.length && !isFromPastWeek(plan);

  if (cycle.preparation) {
    return (
      <View style={styles.card}>
        <View style={styles.header}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
          <Text style={styles.title}>Tu semana con IA</Text>
        </View>
        <Text style={styles.detail}>
          Cada domingo desde las {UPCOMING_FROM_HOUR}:00 la IA arma tu semana siguiente con lo que registraste: pesos, esfuerzo y molestias.
        </Text>
        <View style={styles.locked}>
          <Text style={styles.lockedText}>Se activa {now.getDay() === 0 ? 'hoy' : 'este domingo'} a las {UPCOMING_FROM_HOUR}:00</Text>
        </View>
      </View>
    );
  }

  if (!armed) {
    return (
      <View style={[styles.card, styles.active]}>
        <View style={styles.header}>
          <Ionicons name="sparkles-outline" size={18} color={colors.accent} />
          <Text style={styles.title}>Tu Semana {cycle.week} está lista para armarse</Text>
        </View>
        <Text style={styles.detail}>
          La IA usa lo que registraste: pesos, esfuerzo y molestias.
          {generating ? '' : ' Puede tardar hasta un minuto y medio.'}
        </Text>
        {!generating && <WeekSports />}
        <Button
          label={generating ? 'La IA está armando tu semana…' : `Armar mi Semana ${cycle.week} con IA`}
          onPress={onGenerate}
          disabled={generating}
        />
        <AiProgress active={generating} />
      </View>
    );
  }

  const byAi = plan.generator === 'llm';
  const missing = missingPatterns(plan.days, week, profile, EXERCISES);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="checkmark-circle-outline" size={18} color={colors.accent} />
        <Text style={styles.title}>Tu semana {cycle.week} está lista</Text>
      </View>
      <Text style={styles.detail}>
        {byAi
          ? `La armó la IA con lo que registraste. La próxima la puedes armar el domingo desde las ${UPCOMING_FROM_HOUR}:00.`
          : 'La armamos con las reglas de la app. Si quieres, pídela con IA en la pestaña Semana.'}
      </Text>
      {missing.map((m) => (
        <View key={m.label} style={styles.missing}>
          <Text style={styles.missingTitle}>Esta semana no hay ejercicios de {m.label}</Text>
          <Text style={styles.detail}>{m.reason}</Text>
        </View>
      ))}
      {onReadjust && remainingDays(week.days, sessions).length > 0 && (
        <>
          <Text style={styles.detail}>
            ¿Surgió un partido u otro cambio? Anótalo en el día (pestaña Semana): la app reacomoda los días al instante.
            Si quieres, la IA puede volver a armar los días que te quedan; usa una de las semanas con IA de tu plan.
          </Text>
          <Button
            label={generating ? 'La IA está armando tu semana…' : 'Volver a armar mi semana con IA'}
            onPress={onReadjust}
            disabled={generating}
            variant="ghost"
          />
          <AiProgress active={generating} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  active: { borderColor: colors.accent },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  detail: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  locked: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  lockedText: { color: colors.textMuted, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  missing: { backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: spacing.md, gap: 4 },
  missingTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
});
