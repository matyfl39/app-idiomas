import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { isLanguageCode, LANGUAGES } from "../../lib/languages";
import { findUnit, getLesson, type Lesson } from "../../lib/lessons";
import { useProgress } from "../../lib/ProgressContext";
import { useSettings } from "../../lib/SettingsContext";
import { speak, stopSpeaking } from "../../lib/speech";
import { colors } from "../../lib/theme";
import { TutorError } from "../../lib/tutor";

export default function LessonScreen() {
  const params = useLocalSearchParams<{ lang: string; unit: string }>();
  const lang = isLanguageCode(params.lang) ? params.lang : "en";
  const info = LANGUAGES[lang];
  const unit = findUnit(params.unit);
  const { settings, apiKey } = useSettings();
  const { progress, record } = useProgress();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [finished, setFinished] = useState(false);

  const say = useCallback(
    (text: string) => {
      speak(text, info.locale, Math.min(settings.speechRate, 0.9), settings.voices[lang]);
    },
    [info.locale, lang, settings.speechRate, settings.voices],
  );

  const load = useCallback(async () => {
    if (!unit) return;
    if (!apiKey) {
      setError("Primero agrega tu clave de Anthropic en Ajustes.");
      return;
    }
    setError(null);
    try {
      setLesson(await getLesson({ apiKey, model: settings.model, language: lang, unit }));
    } catch (e) {
      setError(e instanceof TutorError ? e.message : "No se pudo cargar la lección.");
    }
    // Load once per opened lesson.
  }, []);

  useEffect(() => {
    load();
    return () => stopSpeaking();
  }, [load]);

  if (!unit) return null;

  const quiz = lesson?.quiz ?? [];
  const answered = Object.keys(answers).length;
  const correct = quiz.filter((q, i) => answers[i] === q.correct_index).length;
  const alreadyDone = progress.lessonsDone[lang].includes(unit.id);

  const finish = () => {
    setFinished(true);
    if (!alreadyDone) record(lang, { kind: "lesson", unitId: unit.id });
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: `${unit.emoji} ${unit.title}` }} />

      {!lesson ? (
        error ? (
          <>
            <Text style={styles.error}>{error}</Text>
            {apiKey && (
              <Pressable style={styles.primary} onPress={load}>
                <Text style={styles.primaryText}>Reintentar</Text>
              </Pressable>
            )}
          </>
        ) : (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.muted}>Preparando tu lección… (solo tarda la primera vez)</Text>
          </View>
        )
      ) : (
        <>
          <Text style={styles.intro}>{lesson.intro_es}</Text>

          {lesson.sections.map((section, si) => (
            <View key={si} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title_es}</Text>
              <Text style={styles.explanation}>{section.explanation_es}</Text>
              {section.items.map((item, ii) => (
                <Pressable key={ii} style={styles.item} onPress={() => say(item.target)}>
                  <View style={styles.itemMain}>
                    <Text style={styles.target}>{item.target}</Text>
                    <Text style={styles.spanish}>{item.spanish}</Text>
                    {item.sounds_like_es ? <Text style={styles.sounds}>🗣️ {item.sounds_like_es}</Text> : null}
                    {item.note_es ? <Text style={styles.note}>{item.note_es}</Text> : null}
                  </View>
                  <Text style={styles.listen}>🔊</Text>
                </Pressable>
              ))}
            </View>
          ))}

          {lesson.tip_es ? (
            <View style={styles.tip}>
              <Text style={styles.tipText}>💡 {lesson.tip_es}</Text>
            </View>
          ) : null}

          {quiz.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>✅ Mini test</Text>
              {quiz.map((q, qi) => {
                const picked = answers[qi];
                const isAnswered = picked !== undefined;
                return (
                  <View key={qi} style={styles.question}>
                    <Text style={styles.questionText}>
                      {qi + 1}. {q.question_es}
                    </Text>
                    {q.options.map((opt, oi) => {
                      const right = isAnswered && oi === q.correct_index;
                      const wrong = isAnswered && oi === picked && picked !== q.correct_index;
                      return (
                        <Pressable
                          key={oi}
                          disabled={isAnswered}
                          style={[styles.option, right && styles.optionRight, wrong && styles.optionWrong]}
                          onPress={() => {
                            setAnswers((a) => ({ ...a, [qi]: oi }));
                            if (oi === q.correct_index) say(opt);
                          }}
                        >
                          <Text style={styles.optionText}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                    {isAnswered && <Text style={styles.note}>{q.explanation_es}</Text>}
                  </View>
                );
              })}
            </View>
          )}

          {finished || alreadyDone ? (
            <View style={styles.doneBox}>
              <Text style={styles.doneTitle}>
                {finished ? `🎉 ¡Lección completada! ${correct}/${quiz.length} en el test` : "✓ Ya completaste esta lección"}
              </Text>
              <Pressable
                style={styles.primary}
                onPress={() =>
                  router.push({ pathname: "/exercises/[lang]", params: { lang, lesson: unit.id } })
                }
              >
                <Text style={styles.primaryText}>✏️ Practicar con ejercicios de esta lección</Text>
              </Pressable>
              <Pressable style={styles.secondary} onPress={() => router.back()}>
                <Text style={styles.secondaryText}>Volver a las lecciones</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={[styles.primary, answered < quiz.length && styles.disabled]}
              disabled={answered < quiz.length}
              onPress={finish}
            >
              <Text style={styles.primaryText}>
                {answered < quiz.length ? `Responde el test (${answered}/${quiz.length})` : "Terminar lección"}
              </Text>
            </Pressable>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14, paddingBottom: 40 },
  center: { alignItems: "center", gap: 12, paddingVertical: 40 },
  muted: { color: colors.muted, textAlign: "center" },
  error: { color: colors.danger },
  intro: { fontSize: 16, color: colors.text },
  section: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  explanation: { fontSize: 15, color: colors.text, lineHeight: 21 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    padding: 12,
  },
  itemMain: { flex: 1, gap: 2 },
  target: { fontSize: 18, fontWeight: "700", color: colors.text },
  spanish: { fontSize: 14, color: colors.text },
  sounds: { fontSize: 13, color: colors.primary },
  note: { fontSize: 13, color: colors.muted },
  listen: { fontSize: 22 },
  tip: { backgroundColor: colors.warningSoft, borderRadius: 12, padding: 12 },
  tipText: { color: colors.text },
  question: { gap: 6 },
  questionText: { fontWeight: "600", color: colors.text },
  option: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10 },
  optionRight: { borderColor: colors.success, backgroundColor: colors.successSoft },
  optionWrong: { borderColor: colors.danger, backgroundColor: "#FDECEC" },
  optionText: { color: colors.text, fontSize: 15 },
  doneBox: { gap: 10 },
  doneTitle: { fontSize: 17, fontWeight: "700", color: colors.success, textAlign: "center" },
  primary: { backgroundColor: colors.primary, borderRadius: 14, padding: 16, alignItems: "center" },
  primaryText: { color: "#fff", fontWeight: "700", fontSize: 15, textAlign: "center" },
  secondary: { padding: 12, alignItems: "center" },
  secondaryText: { color: colors.primary, fontWeight: "600" },
  disabled: { opacity: 0.5 },
});
