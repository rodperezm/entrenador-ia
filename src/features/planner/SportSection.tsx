import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Chip } from '@/components/Chip';
import { Stepper } from '@/components/ui';
import {
  newSport,
  type Sport,
  SPORT_LOAD_LABELS,
  type SportLoad,
  SPORTS,
  withSport,
} from '@/domain/sports';
import { colors, radius, spacing } from '@/theme';

// «¿Otro deporte este día?»: pádel, fútbol… La semana de Fuerza se arma alrededor de él.
export function SportSection({
  sport,
  hasStrength,
  onChange,
  title,
  now,
}: {
  /** Semana para la que se anota (por defecto, la actual; el domingo en la noche, la que viene). */
  now?: Date;
  /** Título en vez de «¿Otro deporte este día?» (por ejemplo, el nombre del día). */
  title?: string;
  sport: Sport | null;
  /** Si el día también tiene Fuerza: solo entonces importa si el deporte va antes o después. */
  hasStrength: boolean;
  onChange: (sport: Sport | null) => void;
}) {
  const set = (patch: Partial<Sport>) => {
    if (sport) onChange(withSport(sport, patch, now));
  };
  const loads = sport?.loads ?? [];
  return (
    <View style={styles.box}>
      <Text style={styles.section}>{title ?? '¿Otro deporte este día?'}</Text>
      {!title && (
        <Text style={styles.muted}>
          Si juegas pádel, fútbol u otro deporte, la Fuerza se acomoda: no cansa lo que vas a necesitar y evita
          piernas pesadas el día antes.
        </Text>
      )}
      <View style={styles.chips}>
        <Chip label="Ninguno" active={!sport} onPress={() => onChange(null)} />
        {SPORTS.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            active={sport?.id === s.id}
            onPress={() => onChange(sport ? withSport(sport, { id: s.id }, now) : newSport(s.id, now))}
          />
        ))}
      </View>

      {sport && (
        <>
          {sport.id === 'other' && (
            <>
              <Text style={styles.label}>¿Qué usa más?</Text>
              <View style={styles.chips}>
                {(Object.keys(SPORT_LOAD_LABELS) as SportLoad[]).map((l) => (
                  <Chip
                    key={l}
                    label={SPORT_LOAD_LABELS[l]}
                    active={loads.includes(l)}
                    onPress={() => set({ loads: loads.includes(l) ? loads.filter((x) => x !== l) : [...loads, l] })}
                  />
                ))}
              </View>
            </>
          )}

          <View style={styles.row}>
            <Text style={styles.label}>Minutos</Text>
            <Stepper
              value={sport.minutes}
              min={15}
              max={240}
              step={15}
              suffix="'"
              onChange={(minutes) => set({ minutes })}
            />
          </View>

          <Text style={styles.label}>¿Qué tan fuerte?</Text>
          <View style={styles.segment}>
            {(
              [
                ['easy', 'Suave'],
                ['normal', 'Normal'],
                ['hard', 'Intenso'],
              ] as const
            ).map(([id, label]) => (
              <Segment key={id} label={label} on={sport.intensity === id} onPress={() => set({ intensity: id })} />
            ))}
          </View>

          {hasStrength && (
            <>
              <Text style={styles.label}>¿Cuándo, respecto de la Fuerza?</Text>
              <View style={styles.segment}>
                {(
                  [
                    ['before', 'Antes'],
                    ['after', 'Después'],
                    ['apart', 'Separado'],
                  ] as const
                ).map(([id, label]) => (
                  <Segment key={id} label={label} on={sport.timing === id} onPress={() => set({ timing: id })} />
                ))}
              </View>
              <Text style={styles.muted}>
                {sport.timing === 'before'
                  ? 'Llegas con cansancio: la Fuerza va más liviana y sin nada técnico ni explosivo.'
                  : sport.timing === 'after'
                    ? 'La Fuerza va más corta y no cansa lo que vas a necesitar en la cancha.'
                    : 'Con varias horas de separación, basta con no cargar fuerte la misma zona.'}
              </Text>
            </>
          )}

          <View style={styles.row}>
            <Text style={styles.label}>Se repite todas las semanas</Text>
            <Switch
              value={sport.repeat}
              onValueChange={(repeat) => set({ repeat })}
              trackColor={{ false: colors.surfaceAlt, true: colors.accent }}
              thumbColor="#fff"
              ios_backgroundColor={colors.surfaceAlt}
              {...({ activeThumbColor: colors.white } as object)}
            />
          </View>
          {!sport.repeat && <Text style={styles.muted}>{now ? 'Solo esa semana.' : 'Solo esta semana.'}</Text>}
        </>
      )}
    </View>
  );
}

function Segment({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      aria-selected={on}
      onPress={onPress}
      style={[styles.segBtn, on && styles.segOn]}
    >
      <Text style={[styles.segText, on && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  section: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: spacing.md },
  label: { color: colors.textMuted, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center' },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.textMuted, fontWeight: '700' },
});
