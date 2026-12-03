import { useEffect, useState } from 'react';
import type { AiQuota } from '@/domain/aiQuota';
import { supabase } from '@/lib/supabase';

// Cuántas semanas con IA le quedan a la persona esta semana. Lo lleva el servidor (función `ai_quota`,
// migraciones 0003 y 0013); consultarlo no gasta nada. Sirve para decirlo ANTES de tocar el botón, en
// vez de hacerla confirmar y esperar para responderle que no.

/**
 * `refreshKey`: al cambiar se vuelve a consultar (por ejemplo, al terminar de armar una semana).
 * Sin sesión o sin conexión devuelve null y la pantalla queda como antes.
 */
export function useAiQuota(refreshKey: unknown): AiQuota | null {
  const [quota, setQuota] = useState<AiQuota | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // Solo si ya hay sesión: consultar el cupo no debe crear una cuenta.
        const { data: auth } = await supabase.auth.getSession();
        if (!auth.session) return;
        const { data, error } = await supabase
          .rpc('ai_quota')
          .single<{ used: number; weekly_limit: number | null; unlimited: boolean }>();
        if (error || !data || !alive) return;
        setQuota({ used: data.used, limit: data.weekly_limit, unlimited: data.unlimited });
      } catch {
        // Sin conexión: no se muestra nada.
      }
    })();
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  return quota;
}
