import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { careZonesShort, PROTECTION_TITLE, protectionNotice } from '@/domain/careZones';
import type { LocalProfile } from '@/domain/schema';
import { colors, radius, spacing } from '@/theme';

// «Protección activada»: recuerda en cada rutina qué zonas se están cuidando.
// Completo en la rutina del día; corto (una línea) en Hoy.
type Props = { conditions: LocalProfile['conditions']; compact?: boolean };

export function ProtectionNotice({ conditions, compact }: Props) {
  const notice = protectionNotice(conditions);
  if (!notice) return null;

  if (compact) {
    return (
      <View style={styles.chip} accessibilityRole="text">
        <Ionicons name="shield-checkmark" size={15} color={colors.accent} />
        <Text style={styles.chipText} numberOfLines={1}>
          {PROTECTION_TITLE} · {careZonesShort(conditions) || 'tus zonas'}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.box}>
      <Ionicons name="shield-checkmark" size={22} color={colors.accent} />
      <View style={styles.texts}>
        <Text style={styles.title}>{PROTECTION_TITLE}</Text>
        <Text style={styles.body}>{notice}</Text>
        <Text style={styles.hint}>Cambia tus zonas en Mi perfil. KETTAI no diagnostica ni trata.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    maxWidth: '100%',
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: { color: colors.text, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  box: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    padding: spacing.md,
  },
  texts: { flex: 1, gap: 2 },
  title: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  body: { color: colors.text, fontSize: 14, lineHeight: 20 },
  hint: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
});
