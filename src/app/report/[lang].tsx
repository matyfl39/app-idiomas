import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { speakScore } from "../../lib/exercises";
import { isLanguageCode, LANGUAGES } from "../../lib/languages";
import {
  analyzePronunciation,
  getLastSession,
  spokenEntries,
  type PronunciationReport,
} from "../../lib/pronunciation";
import { useProgress } from "../../lib/ProgressContext";
import { useSettings } from "../../lib/SettingsContext";
import { speak, stopSpeaking, useVoiceInput } from "../../lib/speech";
import { colors } from "../../lib/theme";
import { TutorError } from "../../lib/tutor";

type Word = PronunciationReport["words"][number];

export default function ReportScreen() {
  const params = useLocalSearchParams<{ lang: string }>();
  const lang = isLanguageCode(params.lang) ? params.lang : "en";
  const info = LANGUAGES[lang];
  const { settings, apiKey } = useSettings();
  const { record } = useProgress();
  const session = getLastSession();
  const entries = session?.language === lang ? session.entries : [];
  const spoken = spokenEntries(entries);

  const [report, setReport] = useState<PronunciationReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const say = useCallback(
    (text: string) => {
      speak(text, info.locale, settings.speechRate, settings.voices[lang]);
    },
    [info.locale, lang, settings.speechRate, settings.voices],
  );

  const run = useCallback(async () => {
    if (!apiKey || spoken.length === 0) return;
    setError(null);
    setLoading(true);
    try {
      const result = await analyzePronunciation({
        apiKey,
        model: settings.model,
        language: lang,
        level: settings.levels[lang],
        entries,
      });
      setReport(result);
      record(lang, { kind: "report", score: result.clarity_score });
    } catch (e) {
      setError(e instanceof TutorError ? e.message : "No se pudo crear el informe.");
    } finally {
      setLoading(false);
    }
    // Run once for this finished conversation.
  }, []);

  useEffect(() => {
    run();
    return () => stopSpeaking();
  }, [run]);

  const done = (
    <Pressable style={styles.primary} onPress={() => router.dismissTo("/")}>
      <Text style={styles.primaryText}>Volver al inicio</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: `${info.flag} Tu pronunciación` }} />

      {spoken.length === 0 ? (
        <>
          <Text style={styles.h1}>No hubo frases habladas</Text>
          <Text style={styles.muted}>
            El informe de pronunciación se basa en lo que dices con el micrófono. En tu próxima conversación
            habla en vez de escribir y al terminar verás aquí tus palabras a mejorar.
          </Text>
          {done}
        </>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.muted}>Analizando {spoken.length} frases habladas…</Text>
        </View>
      ) : error ? (
        <>
          <Text style={styles.error}>{error}</Text>
          <Pressable style={styles.primary} onPress={run}>
            <Text style={styles.primaryText}>Reintentar</Text>
          </Pressable>
          {done}
        </>
      ) : report ? (
        <>
          <View style={styles.scoreBox}>
            <Text style={styles.score}>{report.clarity_score}</Text>
            <Text style={styles.scoreLabel}>claridad al hablar (de 100)</Text>
          </View>
          <Text style={styles.summary}>{report.summary_es}</Text>

          {report.strengths_es.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>💪 Lo que hiciste bien</Text>
              {report.strengths_es.map((s, i) => (
                <Text key={i} style={styles.item}>
                  • {s}
                </Text>
              ))}
            </View>
          )}

          {report.words.length > 0 ? (
            <>
              <Text style={styles.h2}>Palabras para practicar</Text>
              {report.words.map((w, i) => (
                <WordCard key={i} word={w} locale={info.locale} say={say} />
              ))}
            </>
          ) : (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>✓ No encontré palabras problemáticas</Text>
              <Text style={styles.item}>El teléfono te entendió bien. ¡Sigue así!</Text>
            </View>
          )}

          {report.sounds_to_practice_es.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>🎯 Sonidos a trabajar</Text>
              {report.sounds_to_practice_es.map((s, i) => (
                <Text key={i} style={styles.item}>
                  • {s}
                </Text>
              ))}
            </View>
          )}

          <Text style={styles.note}>
            El informe se estima a partir de lo que el reconocimiento de voz del teléfono entendió, no es un
            análisis del audio.
          </Text>
          {done}
        </>
      ) : null}
    </ScrollView>
  );
}

function WordCard({ word, locale, say }: { word: Word; locale: string; say: (t: string) => void }) {
  const [result, setResult] = useState<{ ok: boolean; heard: string } | null>(null);
  const voice = useVoiceInput(
    locale,
    (text) => {
      setResult({ ok: speakScore(word.practice_sentence, text) >= 0.8, heard: text });
    },
    { hints: [word.practice_sentence, word.word] },
  );

  return (
    <View style={styles.card}>
      <View style={styles.wordHeader}>
        <Text style={styles.word}>{word.word}</Text>
        <Pressable onPress={() => say(word.word)} hitSlop={8}>
          <Text style={styles.listen}>🔊</Text>
        </Pressable>
      </View>
      <Text style={styles.heard}>Se entendió: “{word.heard_as}”</Text>
      <Text style={styles.item}>{word.problem_es}</Text>
      <Text style={styles.how}>👉 {word.how_to_say_es}</Text>

      <View style={styles.practice}>
        <Pressable onPress={() => say(word.practice_sentence)} style={styles.flex}>
          <Text style={styles.sentence}>{word.practice_sentence}  🔊</Text>
        </Pressable>
        {voice.supported && (
          <Pressable
            style={[styles.mic, voice.listening && styles.micOn]}
            onPress={() => (voice.listening ? voice.stop() : voice.start())}
          >
            <Text style={styles.micIcon}>{voice.listening ? "■" : "🎙️"}</Text>
          </Pressable>
        )}
      </View>
      {voice.listening && <Text style={styles.muted}>{voice.transcript || "Lee la frase en voz alta…"}</Text>}
      {result && (
        <Text style={[styles.result, { color: result.ok ? colors.success : colors.warning }]}>
          {result.ok ? "✓ ¡Se te entendió perfecto!" : `Casi. Se entendió: “${result.heard}”. Escúchala e inténtalo otra vez.`}
        </Text>
      )}
      {voice.error && <Text style={styles.error}>{voice.error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 20, gap: 14, paddingBottom: 40 },
  center: { alignItems: "center", gap: 12, paddingVertical: 40 },
  h1: { fontSize: 22, fontWeight: "700", color: colors.text },
  h2: { fontSize: 18, fontWeight: "700", color: colors.text, marginTop: 4 },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger },
  note: { color: colors.muted, fontSize: 12, fontStyle: "italic" },
  primary: { backgroundColor: colors.primary, borderRadius: 14, padding: 16, alignItems: "center" },
  primaryText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  scoreBox: { alignItems: "center", paddingVertical: 8 },
  score: { fontSize: 56, fontWeight: "800", color: colors.primary },
  scoreLabel: { color: colors.muted },
  summary: { fontSize: 16, color: colors.text },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontWeight: "700", color: colors.text, fontSize: 15 },
  item: { color: colors.text, fontSize: 14 },
  wordHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  word: { fontSize: 22, fontWeight: "700", color: colors.text },
  listen: { fontSize: 22 },
  heard: { color: colors.warning, fontSize: 13 },
  how: { color: colors.text, fontSize: 14, fontWeight: "500" },
  practice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
  },
  sentence: { color: colors.text, fontSize: 15 },
  mic: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  micOn: { backgroundColor: colors.danger },
  micIcon: { color: "#fff", fontSize: 18 },
  result: { fontSize: 14, fontWeight: "600" },
});
