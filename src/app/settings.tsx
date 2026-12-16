import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { LANGUAGE_LIST, LEVELS } from "../lib/languages";
import { useSettings } from "../lib/SettingsContext";
import { DAILY_GOALS, MODELS, SPEECH_RATES, WEEKLY_DAYS, type ModelChoice } from "../lib/settings";
import { VoicePicker } from "../components/VoicePicker";
import { colors } from "../lib/theme";

export default function SettingsScreen() {
  const { settings, apiKey, updateSettings, setApiKey } = useSettings();
  const [keyDraft, setKeyDraft] = useState(apiKey ?? "");
  const [saved, setSaved] = useState(false);

  useEffect(() => setKeyDraft(apiKey ?? ""), [apiKey]);

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Section title="Clave de Anthropic">
        <Text style={styles.help}>
          Se guarda cifrada solo en este teléfono. La creas en console.anthropic.com → API Keys.
        </Text>
        <TextInput
          style={styles.input}
          value={keyDraft}
          onChangeText={(t) => {
            setKeyDraft(t);
            setSaved(false);
          }}
          placeholder="sk-ant-..."
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <Pressable
          style={styles.primaryButton}
          onPress={async () => {
            await setApiKey(keyDraft);
            setSaved(true);
          }}
        >
          <Text style={styles.primaryButtonText}>{saved ? "Guardada ✓" : "Guardar clave"}</Text>
        </Pressable>
      </Section>

      <Section title="Modelo del tutor">
        {(Object.keys(MODELS) as ModelChoice[]).map((choice) => (
          <Option
            key={choice}
            selected={settings.model === choice}
            title={MODELS[choice].label}
            description={MODELS[choice].description}
            onPress={() => updateSettings({ model: choice })}
          />
        ))}
      </Section>

      <Section title="Mis metas">
        <Text style={styles.help}>Meta diaria (para mantener la racha 🔥)</Text>
        {DAILY_GOALS.map((g) => (
          <Option
            key={g.value}
            selected={settings.dailyGoal === g.value}
            title={`${g.label}: ${g.value} puntos`}
            description={g.description}
            onPress={() => updateSettings({ dailyGoal: g.value })}
          />
        ))}
        <Text style={styles.help}>Días por semana que quiero practicar</Text>
        <View style={styles.chips}>
          {WEEKLY_DAYS.map((d) => {
            const selected = settings.weeklyDays === d;
            return (
              <Pressable
                key={d}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => updateSettings({ weeklyDays: d })}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{d} días</Text>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section title="Tu nivel">
        {LANGUAGE_LIST.map((lang) => (
          <View key={lang.code} style={styles.levelRow}>
            <Text style={styles.levelLang}>
              {lang.flag} {lang.name}
            </Text>
            <View style={styles.chips}>
              {LEVELS.map(({ level, label }) => {
                const selected = settings.levels[lang.code] === level;
                return (
                  <Pressable
                    key={level}
                    accessibilityLabel={`${level} ${label}`}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() =>
                      updateSettings({ levels: { ...settings.levels, [lang.code]: level } })
                    }
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{level}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <Text style={styles.help}>A1 principiante · A2 básico · B1 intermedio · B2 intermedio alto · C1 avanzado</Text>
      </Section>

      <Section title="Velocidad de la voz">
        <View style={styles.chips}>
          {SPEECH_RATES.map((r) => {
            const selected = Math.abs(settings.speechRate - r.value) < 0.01;
            return (
              <Pressable
                key={r.value}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => updateSettings({ speechRate: r.value })}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Leer respuestas en voz alta</Text>
          <Switch value={settings.autoSpeak} onValueChange={(v) => updateSettings({ autoSpeak: v })} />
        </View>
      </Section>

      <Section title="Si el micrófono no te entiende bien">
        <Text style={styles.help}>
          • La app usa el reconocimiento de voz de tu teléfono en el idioma que practicas. Si no está instalado, entiende
          peor.
        </Text>
        <Text style={styles.help}>
          {Platform.OS === "ios"
            ? "• En iPhone: Ajustes → General → Teclado → Dictado activado, y agrega teclados en inglés, portugués e italiano."
            : "• En Android: abre la app Google → tu foto → Configuración → Voz → Reconocimiento de voz sin conexión, y descarga inglés (EE. UU.), portugués (Brasil) e italiano."}
        </Text>
        <Text style={styles.help}>
          • Habla con el teléfono a unos 20 cm, en un lugar sin ruido, y termina con ■ cuando acabes: la app sigue
          escuchando aunque hagas pausas.
        </Text>
      </Section>

      <Section title="Voz de cada tutor">
        <VoicePicker
          selected={settings.voices}
          rate={settings.speechRate}
          onChange={(lang, voiceId) => updateSettings({ voices: { ...settings.voices, [lang]: voiceId } })}
        />
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Option(props: { selected: boolean; title: string; description: string; onPress: () => void }) {
  return (
    <Pressable style={[styles.option, props.selected && styles.optionSelected]} onPress={props.onPress}>
      <Text style={styles.optionTitle}>
        {props.selected ? "● " : "○ "}
        {props.title}
      </Text>
      <Text style={styles.help}>{props.description}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, paddingBottom: 40 },
  section: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  help: { fontSize: 13, color: colors.muted },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: colors.text,
  },
  primaryButton: { backgroundColor: colors.primary, borderRadius: 10, padding: 12, alignItems: "center" },
  primaryButtonText: { color: "#fff", fontWeight: "600" },
  option: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, gap: 2 },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionTitle: { fontWeight: "600", color: colors.text },
  levelRow: { gap: 6 },
  levelLang: { fontWeight: "600", color: colors.text },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: "500" },
  chipTextSelected: { color: "#fff" },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  switchLabel: { color: colors.text },
});
