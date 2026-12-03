import { showToast } from '@/components/Toast';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { Button } from '@/components/ui';
import {
  bodyFat,
  calcIndices,
  clsFat,
  clsIMC,
  FAT_LABEL,
  FOLD_SITES,
  fmtNum,
  LIGHT_LABEL,
  mergeIntoDay,
  todayISO,
} from '@/domain/body';
import { DateField } from '@/components/DateField';
import { useBody } from '@/state/body';
import { useProfile } from '@/state/profile';
import { colors, radius, spacing } from '@/theme';

// Acepta coma decimal ("88,5"). Vacío → null; inválido → NaN.
const num = (s: string) => {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const inRange = (v: number | null, min: number, max: number) => v == null || (!Number.isNaN(v) && v >= min && v <= max);

const TAPE_FIELDS = [
  { key: 'weightKg', label: 'Peso', unit: 'kg', min: 20, max: 400, placeholder: '78,4' },
  { key: 'chestCm', label: 'Tórax', unit: 'cm', min: 30, max: 250, placeholder: '102' },
  { key: 'abdomenCm', label: 'Abdomen', unit: 'cm', min: 30, max: 250, placeholder: '94' },
  { key: 'waistCm', label: 'Cintura', unit: 'cm', min: 30, max: 250, placeholder: '88,5' },
  { key: 'hipCm', label: 'Cadera', unit: 'cm', min: 30, max: 250, placeholder: '100' },
] as const;
type TapeKey = (typeof TAPE_FIELDS)[number]['key'];

export default function NewBodyRecord() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const folds = type === 'folds';
  // Solo el peso: el registro rápido, sin cinta.
  const onlyWeight = type === 'weight';
  const { profile } = useProfile();
  const { records, saveRecord, saveFold } = useBody();
  const [date, setDate] = useState(todayISO());
  const [tape, setTape] = useState<Record<TapeKey, string>>({
    weightKg: '',
    chestCm: '',
    waistCm: '',
    abdomenCm: '',
    hipCm: '',
  });
  const [takes, setTakes] = useState<Record<string, string[]>>({});
  const [foldWeight, setFoldWeight] = useState('');

  // La fecha del registro no puede ser futura.
  const recordDate = date <= todayISO() ? date : null;

  const sex = profile?.sex ?? null;

  if (folds && !sex) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>Para registrar pliegues necesitamos tu sexo y fecha de nacimiento en tu perfil.</Text>
        {/* Abre solo «Sobre ti»; al guardar se vuelve aquí, ya con los datos, para seguir con los pliegues. */}
        <Button
          label="Completar mis datos"
          onPress={() => router.push({ pathname: '/onboarding', params: { edit: 'about' } })}
        />
      </View>
    );
  }

  // --- Medidas ---
  const values = Object.fromEntries(TAPE_FIELDS.map((f) => [f.key, num(tape[f.key])])) as Record<
    TapeKey,
    number | null
  >;
  // El peso tiene su propio camino («Solo el peso»): con la cinta van solo los perímetros.
  const fields = TAPE_FIELDS.filter((f) => (f.key === 'weightKg') === onlyWeight);
  const tapeValid = TAPE_FIELDS.every((f) => inRange(values[f.key], f.min, f.max));
  const anyTape = TAPE_FIELDS.some((f) => values[f.key] != null);
  const preview = calcIndices({ id: '', date: recordDate ?? todayISO(), ...values }, profile?.heightCm ?? null);

  // --- Pliegues ---
  const sites = sex ? FOLD_SITES[sex] : [];
  const siteValues = Object.fromEntries(
    sites.map((s) => [s.id, (takes[s.id] ?? []).map(num).filter((v): v is number => v != null && !Number.isNaN(v))]),
  );
  const foldsValid = sites.every((s) => (takes[s.id] ?? []).every((t) => inRange(num(t), 1, 80)));
  const allSites = sites.every((s) => siteValues[s.id].length > 0);
  const fat = sex
    ? bodyFat({ id: '', date: recordDate ?? todayISO(), sex, sites: siteValues }, profile?.birthDate ?? null)
    : null;

  // Con pliegues el peso es obligatorio: sin él no se pueden calcular los kilos de grasa y de masa magra.
  // Si ese día ya se registró el peso, se usa ese y basta con confirmarlo.
  const sameDayWeight = records.find((r) => r.date === recordDate)?.weightKg ?? null;
  const typedWeight = num(foldWeight);
  const weightForFolds = typedWeight ?? sameDayWeight;
  const foldWeightValid = inRange(typedWeight, 20, 400);

  const canSave =
    !!recordDate &&
    (folds ? foldsValid && allSites && foldWeightValid && weightForFolds != null : tapeValid && anyTape);

  const save = () => {
    if (!recordDate) return;
    if (folds && sex) {
      saveFold({ date: recordDate, sex, sites: siteValues });
      if (typedWeight != null) saveRecord(mergeIntoDay(records, recordDate, { weightKg: typedWeight }));
    } else {
      // Sobre lo que ya había ese día: el peso de hoy no borra las medidas de cinta de hoy, ni al revés.
      saveRecord(mergeIntoDay(records, recordDate, values));
    }
    showToast('Medición guardada.');
    router.back();
  };

  return (
    <>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Stack.Screen options={{ title: folds ? 'Registrar pliegues' : onlyWeight ? 'Registrar peso' : 'Registrar medidas' }} />
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View style={styles.field}>
            <Text style={styles.fieldLabel} numberOfLines={1}>
              Fecha
            </Text>
            <View style={styles.fieldInputRow}>
              <View style={{ flex: 1 }}>
                <DateField value={date} onChange={setDate} maximumDate={new Date()} invalid={!recordDate} />
              </View>
              <Text style={styles.unit} />
            </View>
          </View>

          {!onlyWeight && (
          <Link href={{ pathname: '/guide', params: { tab: folds ? 'folds' : 'tape' } }} asChild>
            <Pressable accessibilityRole="link" style={styles.guideLink}>
              <Ionicons name="book-outline" size={20} color={colors.accent} />
              <Text style={styles.guideText}>
                {folds ? '¿Cómo medir los pliegues? Ver la guía' : '¿Dónde va la cinta? Ver la guía'}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          </Link>
          )}

          {!folds ? (
            <>
              {fields.map((f) => (
                <Field
                  key={f.key}
                  label={f.label}
                  unit={f.unit}
                  value={tape[f.key]}
                  onChange={(v) => setTape((t) => ({ ...t, [f.key]: v }))}
                  placeholder={f.placeholder}
                  error={!inRange(values[f.key], f.min, f.max)}
                  range={`Entre ${f.min} y ${f.max} ${f.unit}`}
                  decimal
                />
              ))}
              <Text style={styles.hint}>
                {onlyWeight
                  ? 'Pésate en ayunas y con poca ropa, siempre a la misma hora: así los cambios se comparan bien.'
                  : 'Todo es opcional: registra solo lo que mediste.\n\nCintura: bajo el ombligo, donde va el cinturón.'}
              </Text>
              {/* El IMC sale del peso: sin campo de peso en «Con cinta», ahí no hay nada que calcular. */}
              {onlyWeight && (
                <View style={styles.preview}>
                  <Text style={styles.previewLabel}>IMC calculado</Text>
                  <Text style={styles.previewValue}>
                    {fmtNum(preview.imc)} {preview.imc != null ? `· ${LIGHT_LABEL[clsIMC(preview.imc)]}` : ''}
                  </Text>
                </View>
              )}
            </>
          ) : (
            <>
              <Text style={styles.hint}>
                Jackson-Pollock 3 pliegues. Mide del lado derecho y anota lo que marca el caliper en milímetros (mm), de
                1 a 80. Repite cada pliegue 2 o 3 veces: se promedian para reducir el error de pinza.
              </Text>
              <Field
                label="Peso"
                unit="kg"
                value={foldWeight}
                onChange={setFoldWeight}
                placeholder={sameDayWeight != null ? fmtNum(sameDayWeight) : '78,4'}
                error={!foldWeightValid}
                range="Entre 20 y 400 kg"
                decimal
              />
              <Text style={styles.hint}>
                {sameDayWeight != null && typedWeight == null
                  ? `Usaremos tu peso de ese día: ${fmtNum(sameDayWeight)} kg. Cámbialo si te pesaste de nuevo.`
                  : 'Obligatorio: con tu peso calculamos los kilos de grasa y de masa magra.'}
              </Text>
              {!foldsValid && <Text style={styles.rangeText}>Cada toma va entre 1 y 80 mm.</Text>}
              {sites.map((s) => (
                <View key={s.id} style={styles.site}>
                  <Text style={styles.siteTitle}>{s.label}</Text>
                  <Text style={styles.hint}>{s.how}</Text>
                  <View style={styles.takes}>
                    {[0, 1, 2].map((i) => {
                      const v = takes[s.id]?.[i] ?? '';
                      return (
                        <TextInput
                          key={i}
                          value={v}
                          onChangeText={(t) =>
                            setTakes((all) => {
                              const arr = [...(all[s.id] ?? ['', '', ''])];
                              arr[i] = t;
                              return { ...all, [s.id]: arr };
                            })
                          }
                          placeholder={`Toma ${i + 1}`}
                          placeholderTextColor={colors.textMuted}
                          keyboardType="decimal-pad"
                          style={[styles.input, styles.takeInput, !inRange(num(v), 1, 80) && styles.inputError]}
                        />
                      );
                    })}
                    <Text style={styles.takeUnit} numberOfLines={1}>
                      mm
                    </Text>
                  </View>
                </View>
              ))}
              <View style={styles.preview}>
                <Text style={styles.previewLabel}>% de grasa (Siri)</Text>
                <Text style={styles.previewValue}>
                  {fat?.pct != null && sex
                    ? `${fmtNum(fat.pct)} % · ${FAT_LABEL[clsFat(fat.pct, sex, fat.age)]}`
                    : profile?.birthDate
                      ? weightForFolds == null
                        ? 'Falta tu peso'
                        : 'Completa los 3 pliegues'
                      : 'Falta tu fecha de nacimiento en el perfil'}
                </Text>
              </View>
            </>
          )}

          <Button label="Guardar" onPress={save} disabled={!canSave} />
        </ScrollView>
      </KeyboardAvoidingView>
      <KeyboardDoneBar />
    </>
  );
}

function Field({
  label,
  unit,
  value,
  onChange,
  placeholder,
  error,
  range,
  decimal,
}: {
  label: string;
  unit?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  error?: boolean;
  /** Qué valores se aceptan («Entre 30 y 250 cm»): se muestra solo si el valor está fuera. */
  range?: string;
  decimal?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.fieldInputRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={decimal ? 'decimal-pad' : 'numbers-and-punctuation'}
          style={[styles.input, { flex: 1, minWidth: 0 }, error && styles.inputError]}
        />
        {unit && <Text style={styles.unit}>{unit}</Text>}
      </View>
      {error && range && <Text style={styles.rangeText}>{range}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  guideLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  guideText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 48 },
  center: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  text: { color: colors.text, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  fieldLabel: { color: colors.text, fontSize: 15, fontWeight: '700', width: 96 },
  fieldInputRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  unit: { color: colors.textMuted, fontWeight: '700', width: 26 },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  inputError: { borderColor: colors.warning },
  rangeText: { color: colors.warning, fontSize: 13, lineHeight: 18 },
  preview: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  previewLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  previewValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  site: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  siteTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  takes: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  takeUnit: { color: colors.textMuted, fontWeight: '700', minWidth: 34, flexShrink: 0 },
  // minWidth: en web un campo no se encoge bajo su ancho propio y las tomas se salían de la tarjeta.
  takeInput: { flex: 1, minWidth: 0, textAlign: 'center', backgroundColor: colors.bg },
});
