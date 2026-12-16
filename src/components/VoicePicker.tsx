import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { LANGUAGE_LIST, type LanguageCode } from "../lib/languages";
import { speak } from "../lib/speech";
import { colors } from "../lib/theme";
import { getVoices, rankVoices, type RankedVoice, type Voice } from "../lib/voices";

const SAMPLES: Record<LanguageCode, string> = {
  en: "Hi! I'm really happy to practice English with you today.",
  pt: "Oi! Que bom praticar português com você hoje.",
  it: "Ciao! Che bello fare pratica di italiano con te oggi.",
};

/** How many voices to offer per language, best first. */
const MAX_VOICES = 6;

interface Props {
  selected: Record<LanguageCode, string | null>;
  rate: number;
  onChange: (lang: LanguageCode, voiceId: string | null) => void;
}

export function VoicePicker({ selected, rate, onChange }: Props) {
  const [voices, setVoices] = useState<Voice[] | null>(null);

  useEffect(() => {
    getVoices().then(setVoices);
  }, []);

  if (!voices) return <ActivityIndicator color={colors.primary} />;

  return (
    <View style={styles.container}>
      {LANGUAGE_LIST.map((lang) => {
        const ranked = rankVoices(voices, lang.locale).filter((r) => r.score >= 0);
        const options = ranked.slice(0, MAX_VOICES);
        const current = selected[lang.code];
        const pick = (voiceId: string | null) => {
          onChange(lang.code, voiceId);
          speak(SAMPLES[lang.code], lang.locale, rate, voiceId);
        };
        return (
          <View key={lang.code} style={styles.lang}>
            <Text style={styles.langTitle}>
              {lang.flag} {lang.name}
            </Text>
            {options.length === 0 ? (
              <Text style={styles.help}>No hay voces instaladas para este idioma.</Text>
            ) : (
              <>
                <VoiceRow
                  label="Automática"
                  detail="La más natural disponible"
                  selected={!current || !ranked.some((r) => r.voice.identifier === current)}
                  onPress={() => pick(null)}
                />
                {options.map((r, i) => (
                  <VoiceRow
                    key={r.voice.identifier}
                    label={voiceLabel(r, i)}
                    detail={r.tags.join(" · ") || "estándar"}
                    selected={current === r.voice.identifier}
                    onPress={() => pick(r.voice.identifier)}
                  />
                ))}
              </>
            )}
          </View>
        );
      })}
      <Text style={styles.help}>
        Toca una voz para escucharla. Si todas suenan robóticas, instala voces mejores en tu teléfono:{" "}
        {Platform.OS === "ios"
          ? "Ajustes → Accesibilidad → Contenido leído → Voces, y descarga las que dicen Mejorada o Premium."
          : "Ajustes → Texto a voz → Motor de Google (⚙️) → Instalar datos de voz, y descarga inglés, portugués (Brasil) e italiano."}
      </Text>
    </View>
  );
}

/** iOS voices have real names (Samantha, Luciana…); Android ones are codes, so number them. */
function voiceLabel(r: RankedVoice, index: number): string {
  const name = r.voice.name;
  const looksLikeCode = /[-_]/.test(name) && !/\s/.test(name);
  return looksLikeCode ? `Voz ${index + 1}` : name;
}

function VoiceRow(props: { label: string; detail: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.row, props.selected && styles.rowSelected]} onPress={props.onPress}>
      <Text style={styles.rowLabel}>
        {props.selected ? "● " : "○ "}
        {props.label}
      </Text>
      <Text style={styles.rowDetail}>{props.detail}  🔊</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  lang: { gap: 6 },
  langTitle: { fontWeight: "600", color: colors.text },
  help: { fontSize: 13, color: colors.muted },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  rowSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  rowLabel: { color: colors.text, fontWeight: "500" },
  rowDetail: { color: colors.muted, fontSize: 12 },
});
