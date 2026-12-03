import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

/**
 * En la web, el botón «atrás» del teléfono (Android) retrocede en el historial del navegador. Lo que
 * vive dentro de una misma página (los pasos del registro, un menú, un cuadro de confirmación, un
 * entrenamiento en curso) no tiene entrada propia: «atrás» cambiaba de página con el menú abierto, o
 * sacaba de la app y se perdía lo llenado.
 *
 * Mientras `active` sea true se deja una entrada extra en el historial; al tocar «atrás» esa entrada
 * se consume, la página no cambia y se llama a `onBack` (cerrar, o retroceder un paso). Si después de
 * eso `active` sigue en true, la entrada se vuelve a poner.
 *
 * `release()` quita la entrada antes de navegar a otra pantalla. Hay que esperarlo (await) antes de
 * `router.push/replace/back`: si no, el retroceso pendiente deshace la navegación.
 */
type Entry = { id: number; onBack: () => void };

// Entradas puestas, en orden: «atrás» atiende solo a la de más arriba (un cuadro sobre un entrenamiento).
const stack: Entry[] = [];
let ignore = 0;
let nextId = 1;
let listening = false;

const onTop = (id: number) => stack[stack.length - 1]?.id === id && window.history.state?.kettaiBack === id;

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', () => {
    if (ignore > 0) {
      ignore -= 1;
      return;
    }
    const top = stack[stack.length - 1];
    if (!top) return;
    // Se volvió a esta entrada desde otra pantalla (p. ej. «Ver técnica» y atrás): no se consumió.
    if (window.history.state?.kettaiBack === top.id) return;
    stack.pop();
    top.onBack();
  });
}

/** Saca la entrada del historial y avisa cuando el navegador terminó de retroceder. */
function drop(id: number): Promise<void> {
  const top = onTop(id);
  const i = stack.findIndex((e) => e.id === id);
  if (i >= 0) stack.splice(i, 1);
  // Si ya no es la entrada actual (otra navegación la reemplazó), no se toca el historial.
  if (!top) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener('popstate', done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 500);
    ignore += 1;
    window.addEventListener('popstate', done);
    window.history.back();
  });
}

export function useWebBack(active: boolean, onBack: () => void): { release: () => Promise<void> } {
  const id = useRef(0);
  // Tras release() no se vuelve a poner hasta que `active` pase por false.
  const released = useRef(false);
  const onBackRef = useRef(onBack);
  const [, setTick] = useState(0);

  useEffect(() => {
    onBackRef.current = onBack;
  });

  useEffect(() => {
    if (!isWeb) return;
    if (!active) released.current = false;
    if (active && !id.current && !released.current) {
      listen();
      const mine = nextId++;
      id.current = mine;
      stack.push({
        id: mine,
        onBack: () => {
          id.current = 0;
          onBackRef.current();
          // Si `onBack` no cambió nada, igual se vuelve a dibujar para reponer la entrada.
          setTick((t) => t + 1);
        },
      });
      // Se conserva el estado que guarda el navegador de la app: así reconoce que es la misma pantalla.
      window.history.pushState({ ...(window.history.state ?? {}), kettaiBack: mine }, '');
    } else if (!active && id.current) {
      const mine = id.current;
      id.current = 0;
      void drop(mine);
    }
  });

  // Al salir de la pantalla ya no hay nada que atender.
  useEffect(
    () => () => {
      const i = stack.findIndex((e) => e.id === id.current);
      if (i >= 0) stack.splice(i, 1);
    },
    [],
  );

  const release = useCallback(async () => {
    if (!isWeb || !id.current) return;
    const mine = id.current;
    id.current = 0;
    released.current = true;
    await drop(mine);
  }, []);

  return { release };
}
