import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/theme';

// Aviso corto de que algo resultó («Medición guardada»). Aparece abajo, no tapa nada que haya que
// tocar y se va solo. Para preguntar antes de actuar está ConfirmDialog; para errores, el texto de
// cada pantalla.
const VISIBLE_MS = 3500;

type Toast = { id: number; text: string };
let current: Toast | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: Toast | null) => {
  current = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Muestra el aviso. Se puede llamar desde cualquier parte; lo dibuja <ToastHost />. */
export const showToast = (text: string) => set({ id: nextId++, text });

/** Va una sola vez, en la raíz de la app. */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const toast = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      if (current?.id === toast.id) set(null);
    }, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    // Sobre la barra de pestañas, y sin atrapar los toques de lo que queda debajo.
    <View style={[styles.wrap, { bottom: insets.bottom + 84 }]} pointerEvents="none">
      <View style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text style={styles.text}>{toast.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.lg },
  toast: {
    maxWidth: 420,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  text: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '700', textAlign: 'center' },
});
