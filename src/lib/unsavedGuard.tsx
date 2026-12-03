import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { confirmAction } from '@/components/ConfirmDialog';
import { useWebBack } from '@/lib/webBack';
import { colors } from '@/theme';

/**
 * Pantallas donde se cambia algo y hay que tocar «Guardar»: si hubo cambios (`dirty`), salir con la
 * flecha de arriba o con «atrás» del teléfono pregunta antes, porque los cambios se pierden. Sin
 * cambios, se sale directo como siempre.
 *
 * `headerLeft` va en las opciones de la pantalla (reemplaza la flecha solo mientras hay cambios).
 * `release()` hay que esperarlo antes de navegar después de guardar.
 */
export function useUnsavedGuard(
  dirty: boolean,
  fallback: Href,
): { release: () => Promise<void>; headerLeft: (() => ReactNode) | undefined } {
  const { release } = useWebBack(dirty, ask);

  function ask() {
    confirmAction({
      title: '¿Salir sin guardar?',
      message: 'Los cambios que hiciste se pierden.',
      label: 'Salir sin guardar',
      onConfirm: async () => {
        await release();
        if (router.canGoBack()) router.back();
        else router.replace(fallback);
      },
    });
  }

  const headerLeft = dirty
    ? () => (
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={ask} hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
      )
    : undefined;

  return { release, headerLeft };
}
