import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Body, { type ExtendedBodyPart, type Slug } from 'react-native-body-highlighter';
import { CARE_ZONES, type CareZoneId } from '@/domain/careZones';
import { colors, radius, spacing } from '@/theme';

// Figura del cuerpo (frente o espalda, hombre o mujer) con un punto tocable por cada zona que se
// puede cuidar. Las articulaciones no son zonas de la librería (que pinta músculos), así que los
// puntos van encima, en las coordenadas del dibujo.

type Side = 'front' | 'back';
type Gender = 'male' | 'female';
type Dots = Partial<Record<CareZoneId, [number, number][]>>;

// Marco de cada dibujo en la librería: x, y, ancho y alto.
const VIEW_BOX: Record<Gender, Record<Side, [number, number, number, number]>> = {
  male: { front: [0, 0, 724, 1448], back: [724, 0, 724, 1448] },
  female: { front: [-50, -40, 734, 1538], back: [756, 0, 774, 1448] },
};

// Dos puntos = lado izquierdo y derecho; marcan la misma zona.
const DOTS: Record<Gender, Record<Side, Dots>> = {
  male: {
    front: {
      neck: [[362, 285]],
      shoulder: [[236, 345], [496, 345]],
      elbow: [[196, 512], [532, 512]],
      wrist: [[136, 672], [608, 672]],
      hip: [[268, 650], [460, 650]],
      knee: [[288, 985], [440, 985]],
      ankle: [[290, 1250], [440, 1250]],
      sole: [[272, 1345], [458, 1345]],
    },
    back: {
      neck: [[1086, 285]],
      upper_back: [[1086, 400]],
      low_back: [[1086, 570]],
      shoulder: [[960, 345], [1212, 345]],
      elbow: [[920, 512], [1252, 512]],
      wrist: [[850, 672], [1322, 672]],
      hip: [[985, 660], [1187, 660]],
      knee: [[1012, 990], [1160, 990]],
      heel: [[1000, 1310], [1172, 1310]],
    },
  },
  female: {
    front: {
      neck: [[320, 290]],
      shoulder: [[203, 328], [438, 328]],
      elbow: [[178, 485], [463, 485]],
      wrist: [[82, 645], [559, 645]],
      hip: [[212, 640], [428, 640]],
      knee: [[265, 1023], [376, 1023]],
      ankle: [[272, 1275], [369, 1275]],
      sole: [[255, 1418], [386, 1418]],
    },
    back: {
      neck: [[1143, 258]],
      upper_back: [[1143, 395]],
      low_back: [[1143, 560]],
      shoulder: [[1025, 328], [1262, 328]],
      elbow: [[1000, 490], [1285, 490]],
      wrist: [[905, 645], [1380, 645]],
      hip: [[1040, 650], [1246, 650]],
      knee: [[1058, 1000], [1228, 1000]],
      heel: [[1090, 1405], [1195, 1405]],
    },
  },
};

const ALL_SLUGS: Slug[] = [
  'abs', 'adductors', 'ankles', 'biceps', 'calves', 'chest', 'deltoids', 'feet', 'forearm', 'gluteal', 'hamstring',
  'hands', 'head', 'knees', 'lower-back', 'neck', 'obliques', 'quadriceps', 'tibialis', 'trapezius', 'triceps',
  'upper-back',
];
const FIGURE: ExtendedBodyPart[] = [
  ...ALL_SLUGS.map((slug) => ({ slug, color: colors.bodyMuscle })),
  { slug: 'hair' as Slug, color: colors.bodyBase },
];

const HEIGHT = 420;
const WIDTH = HEIGHT / 2;
const DOT = 22; // punto visible
const TARGET = 44; // área que responde al dedo

type Props = {
  gender: Gender;
  selected: CareZoneId[];
  /** Zona abierta para elegir sus casos (hombro o rodilla): se destaca aunque aún no esté marcada. */
  focused?: CareZoneId | null;
  onPress: (zone: CareZoneId) => void;
};

export function BodyZonePicker({ gender, selected, focused, onPress }: Props) {
  const [side, setSide] = useState<Side>('front');
  const [vx, vy, vw, vh] = VIEW_BOX[gender][side];
  // El dibujo se ajusta entero dentro del marco, centrado (como hace el SVG).
  const k = Math.min(WIDTH / vw, HEIGHT / vh);
  const ox = (WIDTH - vw * k) / 2;
  const oy = (HEIGHT - vh * k) / 2;
  const dots = DOTS[gender][side];
  const otherSide = CARE_ZONES.filter((z) => !dots[z.id]).map((z) => z.label.toLowerCase());

  return (
    <View style={styles.wrap}>
      <View style={styles.segment} accessibilityRole="tablist">
        {(['front', 'back'] as const).map((s) => (
          <Pressable
            key={s}
            accessibilityRole="tab"
            aria-selected={side === s}
            onPress={() => setSide(s)}
            style={[styles.segmentItem, side === s && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, side === s && styles.segmentTextOn]}>
              {s === 'front' ? 'Frente' : 'Espalda'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={{ width: WIDTH, height: HEIGHT }}>
        <Body
          data={FIGURE}
          side={side}
          gender={gender}
          scale={HEIGHT / 400}
          border="none"
          defaultFill={colors.bodyMuscle}
        />
        {CARE_ZONES.flatMap((z) =>
          (dots[z.id] ?? []).map(([x, y], i) => {
            const on = selected.includes(z.id);
            const hot = on || focused === z.id;
            return (
              <Pressable
                key={`${z.id}-${i}`}
                accessibilityRole="button"
                accessibilityLabel={z.label}
                aria-selected={on}
                onPress={() => onPress(z.id)}
                style={[
                  styles.target,
                  { left: ox + (x - vx) * k - TARGET / 2, top: oy + (y - vy) * k - TARGET / 2 },
                ]}
              >
                <View style={[styles.halo, hot && styles.haloOn]}>
                  <View style={[styles.dot, on && styles.dotOn]} />
                </View>
              </Pressable>
            );
          }),
        )}
      </View>
      <Text style={styles.other}>
        {side === 'front' ? 'En la espalda' : 'De frente'}: {otherSide.join(', ')}.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm },
  segment: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    padding: 3,
    gap: 3,
  },
  segmentItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingVertical: 9, borderRadius: radius.pill },
  segmentOn: { backgroundColor: colors.surfaceAlt },
  segmentText: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
  segmentTextOn: { color: colors.text },
  target: {
    position: 'absolute',
    width: TARGET,
    height: TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 1.5,
    borderColor: 'rgba(244, 244, 247, 0.6)',
    backgroundColor: 'rgba(244, 244, 247, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloOn: { borderColor: colors.accent, borderWidth: 2, backgroundColor: 'rgba(255, 80, 64, 0.3)' },
  dot: { width: DOT / 2, height: DOT / 2, borderRadius: DOT / 4, backgroundColor: colors.text },
  dotOn: { backgroundColor: colors.accent },
  other: { color: colors.textMuted, fontSize: 12, alignSelf: 'flex-start' },
});
