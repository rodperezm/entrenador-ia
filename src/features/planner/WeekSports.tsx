import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/components/Chip';
import { activeSport, sportLabel } from '@/domain/sports';
import type { DayOfWeek } from '@/domain/schema';
import { DAY_LONG, DAYS } from '@/domain/week';
import { usePlan } from '@/state/plan';
import { colors, radius, spacing } from '@/theme';
import { SportSection } from './SportSection';

// «¿Tienes algún deporte esta semana?»: antes de que la IA arme la semana. Muestra los que ya están
// (los fijos vienen marcados) y deja agregar o cambiar el de cualquier día.
// `now`: la semana que se arma (el domingo en la noche, el lunes que viene). Sin él, la actual.
export function WeekSports({ now }: { now?: Date } = {}) {
  const { week, updateDay } = usePlan();
  const [editing, setEditing] = useState<DayOfWeek | null>(null);
  const list = week.days.flatMap((d) => {
    const sport = activeSport(d, now);
    return sport ? [{ day: d.day, sport }] : [];
  });
  const cfg = editing ? week.days.find((d) => d.day === editing) : undefined;

  return (
    <View style={styles.box}>
      <Text style={styles.title}>{now ? '¿Tienes algún deporte la semana que viene?' : '¿Tienes algún deporte esta semana?'}</Text>
      <Text style={styles.detail}>
        {list.length
          ? 'La IA acomoda la Fuerza alrededor de estos:'
          : 'Si juegas pádel, fútbol u otro, anótalo antes de armar: la IA acomoda la Fuerza alrededor.'}
      </Text>
      {list.map(({ day, sport }) => (
        <Text key={day} style={styles.item}>
          {DAY_LONG[day]}: {sportLabel(sport)}
          {sport.repeat ? ' · todas las semanas' : now ? ' · solo esa semana' : ' · solo esta semana'}
        </Text>
      ))}
      <Text style={styles.detail}>Toca un día para agregar o cambiar:</Text>
      <View style={styles.chips}>
        {DAYS.map((d) => (
          <Chip
            key={d.id}
            label={d.short}
            active={editing === d.id}
            onPress={() => setEditing(editing === d.id ? null : d.id)}
          />
        ))}
      </View>
      {editing && cfg && (
        <SportSection
          title={DAY_LONG[editing]}
          sport={activeSport(cfg, now)}
          now={now}
          hasStrength={cfg.active && cfg.blocks.main.enabled}
          onChange={(sport) =>
            updateDay(editing, (d) => {
              const { sport: _old, ...rest } = d;
              return sport ? { ...rest, sport } : rest;
            })
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  title: { color: colors.text, fontSize: 15, fontWeight: '800' },
  detail: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  item: { color: colors.text, fontSize: 14, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
