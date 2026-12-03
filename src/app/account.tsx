import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { type ComponentProps, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { confirmAction } from '@/components/ConfirmDialog';
import { KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui';
import { BackupSetup } from '@/features/account/BackupSetup';
import { buildDataWorkbook } from '@/features/account/excelExport';
import { useBody } from '@/state/body';
import { useHistory } from '@/state/history';
import { useProfile } from '@/state/profile';
import { useSync } from '@/state/sync';
import { colors, display, radius, spacing } from '@/theme';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Solo web: descarga el archivo con un enlace temporal.
function saveFile(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  // El navegador descarga sin cambiar la pantalla: sin esto parece que el botón no hizo nada.
  showToast('Listo: el archivo quedó en tu carpeta Descargas.');
}

export default function AccountScreen() {
  const { enabled } = useSync();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  // Cerrar sesión o borrar la cuenta cambian esta pantalla por la de entrar: el aviso de que
  // resultó vive aquí arriba para que no desaparezca con el cambio.
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: 'Cuenta y respaldo' }} />
        {notice && !enabled && (
          <View style={styles.notice} accessibilityRole="alert">
            <Ionicons name="checkmark-circle-outline" size={20} color={colors.text} />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        )}
        {enabled ? (
          <BackupActive onDone={setNotice} />
        ) : (
          <BackupSetup initialMode={mode === 'existing' ? 'existing' : 'new'} />
        )}
      </ScrollView>
      <KeyboardDoneBar />
    </>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  danger,
  disabled,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, (pressed || disabled) && { opacity: disabled ? 0.4 : 0.7 }]}
    >
      <Ionicons name={icon} size={22} color={danger ? colors.accent : colors.text} />
      <Text style={[styles.rowLabel, danger && { color: colors.accent }]}>{label}</Text>
      {!danger && <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />}
    </Pressable>
  );
}

function BackupActive({ onDone }: { onDone: (notice: string | null) => void }) {
  const { status, email, lastSyncAt, syncNow, signOut, signInAgain, removeAccount, wipeLocal, exportData } = useSync();
  const { profile } = useProfile();
  const { sessions } = useHistory();
  const { records, folds } = useBody();
  const [error, setError] = useState<string | null>(null);
  // Lo que se está haciendo («Borrando tu cuenta…»): mientras dura, las acciones de la cuenta se apagan.
  const [busy, setBusy] = useState<string | null>(null);
  const run = (working: string, action: () => Promise<unknown>, done: string | null, failed: string) => {
    setError(null);
    onDone(null);
    setBusy(working);
    return action()
      .then(() => onDone(done))
      .catch(() => setError(failed))
      .finally(() => setBusy(null));
  };

  const lost = status === 'signed_out';
  const pending = status === 'pending' || lost;
  const statusText = {
    off: 'Respaldo apagado',
    syncing: 'Sincronizando…',
    ok: 'Todo al día',
    pending: 'Pendiente: se sube en cuanto haya conexión.',
    signed_out: 'Tu sesión se cerró en este teléfono. El respaldo está en pausa: vuelve a entrar con tu correo.',
  }[status];
  // Vuelve a la pantalla de entrar, en modo «Ya tengo cuenta». Lo del teléfono no se toca.
  const goSignIn = async () => {
    router.setParams({ mode: 'existing' });
    await signInAgain();
  };
  const lastCopy = lastSyncAt
    ? new Date(lastSyncAt).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' })
    : null;

  const download = async () => {
    const json = exportData();
    if (Platform.OS === 'web') {
      saveFile(new Blob([json], { type: 'application/json' }), 'mis-datos-kettai.json');
      return;
    }
    await Share.share({ title: 'Mis datos de KETTAI', message: json });
  };

  const downloadExcel = () => {
    const bytes = buildDataWorkbook({ profile, sessions, records, folds });
    saveFile(new Blob([bytes as BlobPart], { type: XLSX_TYPE }), 'mis-datos-kettai.xlsx');
  };

  const askSignOut = () =>
    confirmAction({
      title: '¿Cerrar sesión en este teléfono?',
      message: 'Dejará de sincronizar. Tu respaldo y lo guardado en este teléfono se mantienen.',
      label: 'Cerrar sesión',
      onConfirm: () =>
        run(
          'Cerrando sesión…',
          signOut,
          'Sesión cerrada. Tus datos siguen en este teléfono.',
          'No se pudo cerrar la sesión. Inténtalo de nuevo.',
        ),
    });

  const askWipe = () =>
    confirmAction({
      title: '¿Borrar los datos de este teléfono?',
      message: pending
        ? 'Hay cambios que todavía no se copian a tu respaldo: si borras ahora, se pierden. Se cierra la sesión y este teléfono queda como nuevo.'
        : 'Se cierra la sesión y este teléfono queda como nuevo. Tu respaldo en la nube se mantiene: lo recuperas entrando con tu correo.',
      label: 'Borrar de este teléfono',
      danger: true,
      onConfirm: () =>
        run(
          'Borrando los datos de este teléfono…',
          () => wipeLocal().then(() => router.replace('/onboarding')),
          null,
          'No se pudo borrar. Inténtalo de nuevo.',
        ),
    });

  const askDelete = () =>
    confirmAction({
      title: '¿Borrar tu cuenta y tu respaldo?',
      message:
        'Se borra todo lo guardado en la nube y no se puede recuperar. Lo que está en este teléfono se mantiene.',
      label: 'Borrar mi cuenta',
      danger: true,
      onConfirm: () =>
        run(
          'Borrando tu cuenta…',
          removeAccount,
          'Tu cuenta y tu respaldo se borraron. Lo guardado en este teléfono se mantiene.',
          'No se pudo borrar. Revisa tu conexión e inténtalo de nuevo.',
        ),
    });

  return (
    <>
      <View style={styles.statusCard}>
        <View style={[styles.statusIcon, pending && { backgroundColor: colors.warningSoft }]}>
          <Ionicons
            name={pending ? 'cloud-upload-outline' : 'shield-checkmark'}
            size={30}
            color={pending ? colors.warning : colors.accent}
          />
        </View>
        <Text style={styles.statusTitle}>Respaldo activo</Text>
        {email && <Text style={styles.body}>{email}</Text>}
        <View style={styles.divider} />
        <Text style={[styles.statusText, pending && { color: colors.warning }]}>{statusText}</Text>
        {lastCopy && <Text style={styles.small}>Última copia: {lastCopy}</Text>}
      </View>
      {lost ? (
        <Button label="Volver a entrar con mi correo" onPress={goSignIn} />
      ) : (
        <Button
          label={status === 'syncing' ? 'Sincronizando…' : 'Sincronizar ahora'}
          onPress={syncNow}
          disabled={status === 'syncing'}
        />
      )}

      <Text style={styles.section}>Tus datos</Text>
      <View style={styles.group}>
        {Platform.OS === 'web' && (
          <>
            <ActionRow icon="grid-outline" label="Descargar mis datos en Excel" onPress={downloadExcel} />
            <View style={styles.rowDivider} />
          </>
        )}
        <ActionRow icon="download-outline" label="Descargar respaldo completo (JSON)" onPress={download} />
        <View style={styles.rowDivider} />
        <ActionRow icon="lock-closed-outline" label="Cómo cuidamos tus datos" onPress={() => router.push('/privacy')} />
        <View style={styles.rowDivider} />
        <ActionRow icon="document-text-outline" label="Términos y condiciones" onPress={() => router.push('/terms')} />
      </View>

      <Text style={styles.section}>Tu cuenta</Text>
      <View style={styles.group}>
        <ActionRow icon="log-out-outline" label="Cerrar sesión en este teléfono" onPress={askSignOut} disabled={!!busy} />
        <View style={styles.rowDivider} />
        <ActionRow
          icon="phone-portrait-outline"
          label="Borrar los datos de este teléfono"
          onPress={askWipe}
          disabled={!!busy}
        />
        <View style={styles.rowDivider} />
        <ActionRow
          icon="trash-outline"
          label="Borrar mi cuenta y mi respaldo"
          onPress={askDelete}
          danger
          disabled={!!busy}
        />
      </View>
      {busy && (
        <Text style={styles.busy} accessibilityRole="alert">
          {busy}
        </Text>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 48 },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  error: { color: colors.warning, fontSize: 14, lineHeight: 20 },
  busy: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.md,
  },
  noticeText: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '600', flex: 1 },
  statusCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statusTitle: { color: colors.text, ...display(28) },
  statusText: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  small: { color: colors.textMuted, fontSize: 13 },
  divider: { alignSelf: 'stretch', height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  section: { color: colors.text, ...display(24), marginTop: spacing.md },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  rowLabel: { color: colors.text, fontSize: 16, fontWeight: '600', flex: 1 },
  rowDivider: { height: 1, backgroundColor: colors.border, marginLeft: 50 },
});
