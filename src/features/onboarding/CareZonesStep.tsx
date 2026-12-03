import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, CheckRow } from '@/components/ui';
import { EXERCISES } from '@/data/exercises.seed';
import {
  CARE_ZONES,
  type CareZoneId,
  careZone,
  careZonesOf,
  casesOf,
  MANY_ZONES,
  PROTECTION_TITLE,
  protectedCount,
  protectionNotice,
  setZoneCases,
  toggleZone,
} from '@/domain/careZones';
import type { LocalProfile, Sex } from '@/domain/schema';
import { useWebBack } from '@/lib/webBack';
import { colors, display, radius, spacing } from '@/theme';
import { BodyZonePicker } from './BodyZonePicker';

// «¿Qué zonas quieres cuidar?»: la persona toca en la figura (o en la lista) las zonas que le
// molestan. Hombro y rodilla preguntan además cuándo molesta, porque cambian lo que se evita.

type Conditions = LocalProfile['conditions'];
type Props = { conditions: Conditions; sex: Sex | null; onChange: (conditions: Conditions) => void };

export function CareZonesStep({ conditions, sex, onChange }: Props) {
  const [asking, setAsking] = useState<CareZoneId | null>(null);
  // «Atrás» del teléfono (Android) cierra la pregunta, en vez de retroceder con ella abierta.
  useWebBack(asking != null, () => setAsking(null));
  const zones = careZonesOf(conditions);
  const selected = zones.map((z) => z.id);
  const count = protectedCount(conditions, EXERCISES);
  const notice = protectionNotice(conditions);

  const press = (id: CareZoneId) => {
    if (careZone(id).cases.length > 1) setAsking(id);
    else onChange(toggleZone(conditions, id));
  };
  const askingZone = asking ? careZone(asking) : null;
  const askingCases = asking ? casesOf(conditions, asking) : [];

  return (
    <View style={styles.gap}>
      <Text style={styles.hint}>
        Toca en la figura las zonas que te molestan al entrenar o que quieres proteger. Puedes cambiarlas cuando
        quieras en Mi perfil.
      </Text>

      <BodyZonePicker
        gender={sex === 'female' ? 'female' : 'male'}
        selected={selected}
        focused={asking}
        onPress={press}
      />

      <View style={styles.chips}>
        {CARE_ZONES.map((z) => {
          const on = selected.includes(z.id);
          return (
            <Pressable
              key={z.id}
              accessibilityRole="button"
              aria-selected={on}
              onPress={() => press(z.id)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{z.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {notice ? (
        <View style={styles.shield}>
          <Text style={styles.shieldTitle}>{PROTECTION_TITLE}</Text>
          <Text style={styles.shieldBody}>{notice}</Text>
          <Text style={styles.shieldCount}>
            Dejamos fuera {count.out} de {count.total} ejercicios. Te quedan {count.left}.
          </Text>
          {zones.length >= MANY_ZONES && (
            <Text style={styles.shieldWarn}>
              Con {zones.length} zonas, tus rutinas tendrán menos variedad. Marca solo las que de verdad te molestan.
            </Text>
          )}
        </View>
      ) : (
        <Text style={styles.hint}>Si nada te molesta, sigue adelante.</Text>
      )}

      <Text style={styles.footer}>
        KETTAI no diagnostica ni trata. Si una molestia es fuerte o no pasa, consulta a un profesional de la salud.
      </Text>

      <Modal visible={!!askingZone} transparent animationType="fade" onRequestClose={() => setAsking(null)}>
        <Pressable style={styles.backdrop} onPress={() => setAsking(null)} accessibilityLabel="Cerrar">
          <Pressable style={styles.sheet} onPress={() => {}} accessibilityViewIsModal>
            <Text style={styles.sheetTitle}>{askingZone?.ask}</Text>
            <Text style={styles.hint}>Puedes marcar las dos. Si no marcas ninguna, la zona queda sin cuidar.</Text>
            {askingZone?.cases.map((c) => (
              <CheckRow
                key={c.conditionId}
                label={c.label ?? askingZone.label}
                checked={askingCases.includes(c.conditionId)}
                onPress={() =>
                  onChange(
                    setZoneCases(
                      conditions,
                      askingZone.id,
                      askingCases.includes(c.conditionId)
                        ? askingCases.filter((x) => x !== c.conditionId)
                        : [...askingCases, c.conditionId],
                    ),
                  )
                }
              />
            ))}
            <Button label="Listo" onPress={() => setAsking(null)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.textMuted, fontSize: 14, fontWeight: '700' },
  chipTextOn: { color: colors.onAccent },
  shield: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    padding: spacing.md,
    gap: spacing.xs,
  },
  shieldTitle: { color: colors.accent, fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  shieldBody: { color: colors.text, fontSize: 15, lineHeight: 21 },
  shieldCount: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  shieldWarn: { color: colors.text, fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: spacing.xs },
  footer: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
  backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.md,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  sheetTitle: { color: colors.text, ...display(24) },
});
