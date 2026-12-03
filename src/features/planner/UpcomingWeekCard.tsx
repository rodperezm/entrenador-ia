import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { cycleInfo } from '@/domain/cycle';
import { dayMinutes } from '@/domain/timeBudget';
import { upcomingFor } from '@/domain/upcoming';
import { DAY_LONG, isFromPastWeek, isToday, nextMonday, nextMondayLabel } from '@/domain/week';
import { useHistory } from '@/state/history';
import { usePlan } from '@/state/plan';
import { useProfile } from '@/state/profile';
import { colors, radius, spacing } from '@/theme';
import { AiProgress } from './AiProgress';
import { countExercises } from './describe';
import { WeekSports } from './WeekSports';

// El domingo desde las 21:00 (ver canArmUpcoming): se arma la semana que viene. La de hoy sigue igual
// en «Hoy» y en «Semana»; la nueva espera guardada hasta el lunes.
export function UpcomingWeekCard({
  generating,
  onGenerate,
  now,
}: {
  generating: boolean;
  onGenerate: () => void;
  now: Date;
}) {
  const { profile } = useProfile();
  const { week, plan } = usePlan();
  const { sessions } = useHistory();
  const [reminding, setReminding] = useState(false);
  if (!profile) return null;

  const monday = nextMonday(now);
  const starts = nextMondayLabel(now);
  const cycle = cycleInfo(sessions, profile, week.days, monday);
  const ready = upcomingFor(plan, monday);

  if (ready) {
    return (
      <View style={styles.card}>
        <View style={styles.header}>
          <Ionicons name="checkmark-circle-outline" size={18} color={colors.accent} />
          <Text style={styles.title}>Tu Semana {cycle.week} está lista</Text>
        </View>
        <Text style={styles.detail}>
          {`Empieza el ${starts}.${ready.generator === 'llm' ? ' La armó la IA con lo que registraste.' : ''} Desde el lunes la ves en Hoy y en Semana.`}
        </Text>
        {ready.days.map((d) => (
          <Text key={d.day} style={styles.item}>
            {DAY_LONG[d.day]}: {countExercises(d)} ejercicios · ≈ {dayMinutes(d.blocks)} min
          </Text>
        ))}
      </View>
    );
  }

  // Hoy hay una sesión en la app y todavía no está marcada como lista: se recuerda antes de armar,
  // porque la IA usa lo que quedó registrado.
  const today = week.days.find((d) => isToday(d.day, now));
  const todayPlanned =
    !!today?.active &&
    !!plan &&
    !isFromPastWeek(plan, now) &&
    plan.days.some((d) => d.day === today.day && d.blocks.length > 0);
  const trainedToday = sessions.some((s) => new Date(s.finishedAt).toDateString() === now.toDateString());
  const pendingToday = todayPlanned && !trainedToday;
  const arm = () => {
    if (pendingToday && !reminding) setReminding(true);
    else {
      setReminding(false);
      onGenerate();
    }
  };

  return (
    <View style={[styles.card, styles.active]}>
      <View style={styles.header}>
        <Ionicons name="sparkles-outline" size={18} color={colors.accent} />
        <Text style={styles.title}>Arma tu Semana {cycle.week}</Text>
      </View>
      <Text style={styles.detail}>
        Empieza el {starts}. La IA usa lo que registraste: pesos, esfuerzo y molestias.
        {generating ? '' : ' Puede tardar hasta un minuto y medio.'}
      </Text>
      {!generating && <WeekSports now={monday} />}
      {reminding && today ? (
        <View style={styles.reminder}>
          <Text style={styles.reminderTitle}>Hoy tenías una sesión en la app</Text>
          <Text style={styles.detail}>
            Todavía no está marcada como lista. La IA arma tu próxima semana con lo que registraste: si la hiciste,
            regístrala antes.
          </Text>
          <Button
            label="Ir a la sesión de hoy"
            onPress={() => {
              setReminding(false);
              router.push({ pathname: '/day/[day]', params: { day: today.day } });
            }}
          />
          <Button label="Armar de todos modos" variant="ghost" onPress={arm} />
        </View>
      ) : (
        <Button
          label={generating ? 'La IA está armando tu semana…' : `Armar mi Semana ${cycle.week} con IA`}
          onPress={arm}
          disabled={generating}
        />
      )}
      <AiProgress active={generating} />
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
  item: { color: colors.text, fontSize: 14, fontWeight: '700' },
  reminder: { backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  reminderTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
});
