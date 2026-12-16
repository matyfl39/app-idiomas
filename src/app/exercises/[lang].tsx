import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useAudioPlayer } from "expo-audio";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAware } from "../../components/KeyboardAware";
import {
  generateExercises,
  isCorrect,
  sentenceWords,
  shuffle,
  speakScore,
  TOPICS,
  type Exercise,
  type ExerciseSet,
  type TopicId,
} from "../../lib/exercises";
import { isLanguageCode, LANGUAGES } from "../../lib/languages";
import { findUnit, loadCachedLesson } from "../../lib/lessons";
import { useProgress } from "../../lib/ProgressContext";
import { useSettings } from "../../lib/SettingsContext";
import { speak, stopSpeaking, useVoiceInput } from "../../lib/speech";
import { colors } from "../../lib/theme";
import { TutorError } from "../../lib/tutor";

type Result = { correct: boolean; given: string };

export default function ExercisesScreen() {
  const params = useLocalSearchParams<{ lang: string; lesson?: string }>();
  const unit = findUnit(params.lesson);
  const lang = isLanguageCode(params.lang) ? params.lang : "en";
  const info = LANGUAGES[lang];
  const { settings, apiKey } = useSettings();
  const { record } = useProgress();
  const level = settings.levels[lang];
  const insets = useSafeAreaInsets();

  const [topic, setTopic] = useState<TopicId>("random");
  const [set, setSet] = useState<ExerciseSet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);

  useEffect(() => () => stopSpeaking(), []);

  const say = useCallback(
    (text: string) => {
      speak(text, info.locale, settings.speechRate, settings.voices[lang]);
    },
    [info.locale, lang, settings.speechRate, settings.voices],
  );

  const start = async () => {
    if (!apiKey) {
      setError("Primero agrega tu clave de Anthropic en Ajustes.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      let lesson: { title: string; vocabulary: string[] } | undefined;
      if (unit) {
        const cached = await loadCachedLesson(lang, unit.id);
        const vocabulary = cached
          ? cached.sections.flatMap((s) => s.items.map((i) => `${i.target} (${i.spanish})`))
          : [unit.covers];
        lesson = { title: unit.title, vocabulary };
      }
      const generated = await generateExercises({
        apiKey,
        model: settings.model,
        language: lang,
        level: unit ? "A1" : level,
        topic,
        lesson,
      });
      if (generated.exercises.length === 0) throw new TutorError("No llegaron ejercicios válidos. Inténtalo de nuevo.");
      setSet(generated);
      setIndex(0);
      setResults([]);
    } catch (e) {
      setError(e instanceof TutorError ? e.message : "Algo salió mal. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  const title = `${info.flag} Ejercicios · ${level}`;

  // 1. Pick a topic.
  if (!set) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Stack.Screen options={{ title }} />
        <Text style={styles.h1}>{unit ? `${unit.emoji} ${unit.title}` : "¿De qué tema practicamos?"}</Text>
        <Text style={styles.muted}>
          8 ejercicios mezclados: elegir, completar, ordenar, traducir y pronunciar.{" "}
          {unit ? "Solo con lo que aprendiste en la lección." : `Nivel ${level}.`}
        </Text>
        {!unit && (
          <View style={styles.chips}>
            {TOPICS.map((t) => (
              <Pressable
                key={t.id}
                style={[styles.chip, topic === t.id && styles.chipOn]}
                onPress={() => setTopic(t.id)}
              >
                <Text style={[styles.chipText, topic === t.id && styles.chipTextOn]}>{t.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={[styles.primary, loading && styles.disabled]} disabled={loading} onPress={start}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryText}>Empezar</Text>
          )}
        </Pressable>
        {loading && <Text style={styles.muted}>Preparando tus ejercicios…</Text>}
      </ScrollView>
    );
  }

  // 3. Summary.
  if (index >= set.exercises.length) {
    const right = results.filter((r) => r.correct).length;
    const total = set.exercises.length;
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Stack.Screen options={{ title }} />
        <Text style={styles.score}>
          {right} / {total}
        </Text>
        <Text style={styles.h1}>
          {right === total ? "¡Perfecto! 🎉" : right >= total * 0.7 ? "¡Muy bien! 💪" : "¡Sigue practicando! 🌱"}
        </Text>
        {set.exercises.map((ex, i) =>
          results[i] && !results[i].correct ? (
            <View key={i} style={styles.review}>
              <Text style={styles.reviewPrompt}>{ex.prompt}</Text>
              <Text style={styles.reviewAnswer}>✓ {ex.correct_answer}</Text>
              <Text style={styles.muted}>{ex.explanation_es}</Text>
            </View>
          ) : null,
        )}
        <Pressable style={styles.primary} onPress={start} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Otra ronda del mismo tema</Text>}
        </Pressable>
        <Pressable style={styles.secondary} onPress={() => setSet(null)}>
          <Text style={styles.secondaryText}>Cambiar de tema</Text>
        </Pressable>
        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>
    );
  }

  // 2. One exercise at a time.
  const exercise = set.exercises[index];
  return (
    <KeyboardAware>
      <Stack.Screen options={{ title }} />
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(index / set.exercises.length) * 100}%` }]} />
      </View>
      <ExerciseCard
        key={index}
        exercise={exercise}
        locale={info.locale}
        say={say}
        bottomInset={insets.bottom}
        onDone={(result) => {
          setResults((prev) => [...prev, result]);
          record(lang, { kind: "exercise", correct: result.correct });
          setIndex((i) => i + 1);
        }}
      />
    </KeyboardAware>
  );
}

interface CardProps {
  exercise: Exercise;
  locale: string;
  say: (text: string) => void;
  bottomInset: number;
  onDone: (result: Result) => void;
}

function ExerciseCard({ exercise, locale, say, bottomInset, onDone }: CardProps) {
  const [answer, setAnswer] = useState("");
  const [checked, setChecked] = useState<Result | null>(null);
  // Reorder: indexes of chosen word tiles.
  const tiles = useMemo(
    () => (exercise.type === "reorder" ? shuffle(exercise.correct_answer.replace(/[.!?¿¡]/g, "").split(/\s+/)) : []),
    [exercise],
  );
  const [picked, setPicked] = useState<number[]>([]);

  const check = (given: string) => {
    let correct: boolean;
    if (exercise.type === "speak") correct = speakScore(exercise.correct_answer, given) >= 0.8;
    else if (exercise.type === "reorder")
      correct = sentenceWords(given).join(" ") === sentenceWords(exercise.correct_answer).join(" ");
    else correct = isCorrect(exercise, given);
    const result = { correct, given };
    setChecked(result);
    if (exercise.type !== "translate" || correct) say(exercise.correct_answer);
  };

  // Speaking: what was heard goes into the answer so the student can listen to
  // their own attempt, record again, and only then check it.
  const voice = useVoiceInput(locale, (text) => setAnswer(text), {
    record: true,
    hints: exercise.type === "speak" ? [exercise.correct_answer, ...sentenceWords(exercise.correct_answer)] : [],
  });
  const recording = useAudioPlayer(voice.recordingUri ? { uri: voice.recordingUri } : null);

  const retry = () => {
    setAnswer("");
    setChecked(null);
    voice.start();
  };

  // "Empezar de nuevo": wait until the cancelled attempt has fully ended, then listen again.
  const [restartPending, setRestartPending] = useState(false);
  useEffect(() => {
    if (restartPending && !voice.listening) {
      setRestartPending(false);
      retry();
    }
  }, [restartPending, voice.listening]);

  const reorderText = picked.map((i) => tiles[i]).join(" ");
  const currentAnswer = exercise.type === "reorder" ? reorderText : answer;
  const canCheck = !checked && !voice.listening && currentAnswer.trim().length > 0;

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.instruction}>{exercise.instruction_es}</Text>
        <View style={styles.promptRow}>
          <Text style={styles.prompt}>{exercise.prompt}</Text>
          {exercise.type === "speak" && (
            <Pressable onPress={() => say(exercise.prompt)} hitSlop={8}>
              <Text style={styles.listen}>🔊</Text>
            </Pressable>
          )}
        </View>

        {exercise.type === "multiple_choice" &&
          exercise.options.map((opt) => {
            const isPicked = answer === opt;
            const showRight = checked && isCorrect(exercise, opt);
            const showWrong = checked && isPicked && !checked.correct;
            return (
              <Pressable
                key={opt}
                disabled={!!checked}
                style={[
                  styles.option,
                  isPicked && styles.optionPicked,
                  showRight && styles.optionRight,
                  showWrong && styles.optionWrong,
                ]}
                onPress={() => setAnswer(opt)}
              >
                <Text style={styles.optionText}>{opt}</Text>
              </Pressable>
            );
          })}

        {(exercise.type === "fill_blank" || exercise.type === "translate") && (
          <TextInput
            style={styles.input}
            value={answer}
            onChangeText={setAnswer}
            editable={!checked}
            placeholder="Tu respuesta…"
            autoCapitalize="none"
            autoCorrect={false}
            multiline={exercise.type === "translate"}
          />
        )}

        {exercise.type === "reorder" && (
          <>
            <Pressable style={styles.answerLine} disabled={!!checked} onPress={() => setPicked((p) => p.slice(0, -1))}>
              <Text style={styles.answerLineText}>{reorderText || "Toca las palabras en orden"}</Text>
            </Pressable>
            <View style={styles.chips}>
              {tiles.map((word, i) => {
                const used = picked.includes(i);
                return (
                  <Pressable
                    key={i}
                    disabled={used || !!checked}
                    style={[styles.tile, used && styles.tileUsed]}
                    onPress={() => setPicked((p) => [...p, i])}
                  >
                    <Text style={styles.tileText}>{word}</Text>
                  </Pressable>
                );
              })}
            </View>
            {picked.length > 0 && !checked && (
              <Pressable onPress={() => setPicked([])}>
                <Text style={styles.link}>Borrar todo</Text>
              </Pressable>
            )}
          </>
        )}

        {exercise.type === "speak" &&
          (voice.supported ? (
            <View style={styles.speakBox}>
              <Pressable
                style={[styles.mic, voice.listening && styles.micOn]}
                onPress={() => (voice.listening ? voice.stop() : retry())}
              >
                <Text style={styles.micIcon}>{voice.listening ? "■" : "🎙️"}</Text>
              </Pressable>
              <Text style={answer && !voice.listening ? styles.heard : styles.muted}>
                {voice.listening
                  ? voice.transcript || "Te escucho… toca ■ cuando termines"
                  : answer
                    ? `Se entendió: “${answer}”`
                    : "Toca y lee la frase en voz alta"}
              </Text>
              {voice.listening && (
                <View style={styles.speakActions}>
                  <Pressable style={styles.speakAction} onPress={voice.stop}>
                    <Text style={styles.speakActionText}>■ Parar</Text>
                  </Pressable>
                  <Pressable
                    style={styles.speakAction}
                    onPress={() => {
                      // Throw away this attempt and listen again from the start.
                      setRestartPending(true);
                      voice.cancel();
                    }}
                  >
                    <Text style={styles.speakActionText}>🔁 Empezar de nuevo</Text>
                  </Pressable>
                </View>
              )}
              {!voice.listening && answer !== "" && (
                <View style={styles.speakActions}>
                  {voice.recordingUri && (
                    <Pressable
                      style={styles.speakAction}
                      onPress={() => {
                        stopSpeaking();
                        recording.seekTo(0);
                        recording.play();
                      }}
                    >
                      <Text style={styles.speakActionText}>▶️ Escuchar mi voz</Text>
                    </Pressable>
                  )}
                  <Pressable style={styles.speakAction} onPress={retry}>
                    <Text style={styles.speakActionText}>🔁 Repetir</Text>
                  </Pressable>
                </View>
              )}
              {voice.error && <Text style={styles.error}>{voice.error}</Text>}
            </View>
          ) : (
            <TextInput
              style={styles.input}
              value={answer}
              onChangeText={setAnswer}
              editable={!checked}
              placeholder="Usa el 🎙️ del teclado y lee la frase"
            />
          ))}

        {checked && (
          <View style={[styles.feedback, checked.correct ? styles.feedbackRight : styles.feedbackWrong]}>
            <Text style={[styles.feedbackTitle, { color: checked.correct ? colors.success : colors.danger }]}>
              {checked.correct ? "✓ ¡Correcto!" : "✗ No exactamente"}
            </Text>
            {!checked.correct && (
              <Pressable onPress={() => say(exercise.correct_answer)}>
                <Text style={styles.correctAnswer}>{exercise.correct_answer}  🔊</Text>
              </Pressable>
            )}
            <Text style={styles.explanation}>{exercise.explanation_es}</Text>
            {!checked.correct && exercise.type === "speak" && voice.supported && (
              <Pressable onPress={retry}>
                <Text style={styles.link}>🔁 Intentar de nuevo</Text>
              </Pressable>
            )}
            {!checked.correct && exercise.type === "translate" && (
              <Pressable onPress={() => setChecked({ ...checked, correct: true })}>
                <Text style={styles.link}>Mi respuesta también era correcta</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(bottomInset, 12) }]}>
        {checked ? (
          <Pressable style={styles.primary} onPress={() => onDone(checked)}>
            <Text style={styles.primaryText}>Continuar</Text>
          </Pressable>
        ) : (
          <View style={styles.footerRow}>
            <Pressable style={styles.skip} onPress={() => setChecked({ correct: false, given: "" })}>
              <Text style={styles.secondaryText}>No sé</Text>
            </Pressable>
            <Pressable
              style={[styles.primary, styles.flex, !canCheck && styles.disabled]}
              disabled={!canCheck}
              onPress={() => check(currentAnswer)}
            >
              <Text style={styles.primaryText}>Comprobar</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 20, gap: 14 },
  h1: { fontSize: 22, fontWeight: "700", color: colors.text },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text },
  chipTextOn: { color: "#fff", fontWeight: "600" },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  secondary: { padding: 12, alignItems: "center" },
  secondaryText: { color: colors.primary, fontWeight: "600" },
  disabled: { opacity: 0.4 },
  score: { fontSize: 48, fontWeight: "800", color: colors.primary, textAlign: "center" },
  review: { backgroundColor: colors.card, borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: colors.border },
  reviewPrompt: { color: colors.text },
  reviewAnswer: { color: colors.success, fontWeight: "600" },
  progressTrack: { height: 6, backgroundColor: colors.border, marginHorizontal: 20, marginTop: 8, borderRadius: 3 },
  progressFill: { height: 6, backgroundColor: colors.primary, borderRadius: 3 },
  instruction: { color: colors.muted, fontSize: 14, fontWeight: "600", textTransform: "uppercase" },
  promptRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  prompt: { flex: 1, fontSize: 22, color: colors.text, fontWeight: "600" },
  listen: { fontSize: 26 },
  option: { backgroundColor: colors.card, borderRadius: 12, padding: 14, borderWidth: 2, borderColor: colors.border },
  optionPicked: { borderColor: colors.primary },
  optionRight: { borderColor: colors.success, backgroundColor: colors.successSoft },
  optionWrong: { borderColor: colors.danger, backgroundColor: "#FDECEC" },
  optionText: { fontSize: 17, color: colors.text },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 17,
    color: colors.text,
    minHeight: 52,
  },
  answerLine: {
    minHeight: 56,
    borderBottomWidth: 2,
    borderBottomColor: colors.border,
    justifyContent: "center",
    paddingVertical: 8,
  },
  answerLineText: { fontSize: 18, color: colors.text },
  tile: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  tileUsed: { opacity: 0.25 },
  tileText: { fontSize: 16, color: colors.text },
  link: { color: colors.primary, fontWeight: "600" },
  speakBox: { alignItems: "center", gap: 10, paddingVertical: 10 },
  heard: { color: colors.text, fontSize: 16, textAlign: "center" },
  speakActions: { flexDirection: "row", gap: 10, flexWrap: "wrap", justifyContent: "center" },
  speakAction: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.card,
  },
  speakActionText: { color: colors.primary, fontWeight: "600" },
  mic: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  micOn: { backgroundColor: colors.danger },
  micIcon: { fontSize: 30, color: "#fff" },
  feedback: { borderRadius: 12, padding: 14, gap: 6 },
  feedbackRight: { backgroundColor: colors.successSoft },
  feedbackWrong: { backgroundColor: colors.warningSoft },
  feedbackTitle: { fontWeight: "800", fontSize: 17 },
  correctAnswer: { fontSize: 17, fontWeight: "600", color: colors.text },
  explanation: { color: colors.text },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  footerRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  skip: { padding: 14 },
});
