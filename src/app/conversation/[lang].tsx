import { Link, router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAware } from "../../components/KeyboardAware";
import { MessageBubble } from "../../components/MessageBubble";
import { isLanguageCode, LANGUAGES } from "../../lib/languages";
import { useProgress } from "../../lib/ProgressContext";
import { useSettings } from "../../lib/SettingsContext";
import { speak, stopSpeaking, useVoiceInput, type SpeechMeta } from "../../lib/speech";
import { colors } from "../../lib/theme";
import { setLastSession } from "../../lib/pronunciation";
import { sentenceWords } from "../../lib/exercises";
import { findScenario } from "../../lib/scenarios";
import { askTutor, openingLine, START_MARKER, TutorError, type ChatEntry } from "../../lib/tutor";

let nextId = 0;
const newId = () => `${Date.now()}-${nextId++}`;

export default function ConversationScreen() {
  const params = useLocalSearchParams<{ lang: string; scenario?: string }>();
  const lang = isLanguageCode(params.lang) ? params.lang : "en";
  const scenario = findScenario(params.scenario);
  const info = LANGUAGES[lang];
  const { settings, apiKey } = useSettings();
  const { record } = useProgress();
  const level = settings.levels[lang];
  const insets = useSafeAreaInsets();

  const [entries, setEntries] = useState<ChatEntry[]>(() => {
    // Role-plays are opened by the tutor in character (see the effect below).
    if (scenario) return [];
    const opening = openingLine(lang, level);
    return [{ id: newId(), role: "tutor", text: opening.text, translation: opening.translation }];
  });
  const [draft, setDraft] = useState("");
  // In Expo Go there is no in-app microphone: the user dictates with the
  // keyboard's mic instead. When this is on, messages are corrected as speech.
  const [dictation, setDictation] = useState(true);
  const [thinking, setThinking] = useState(!!scenario);
  const [showGoals, setShowGoals] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatEntry>>(null);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const say = useCallback(
    (text: string) => {
      speak(text, info.locale, settings.speechRate, settings.voices[lang]);
    },
    [info.locale, lang, settings.speechRate, settings.voices],
  );

  const openScenario = useCallback(async () => {
    if (!scenario) return;
    if (!apiKey) {
      setThinking(false);
      setError("Primero agrega tu clave de Anthropic en Ajustes.");
      return;
    }
    setError(null);
    setThinking(true);
    try {
      const turn = await askTutor({
        apiKey,
        model: settings.model,
        language: lang,
        level,
        history: [],
        userText: START_MARKER,
        mode: "text",
        scenario,
      });
      setEntries([{ id: newId(), role: "tutor", text: turn.reply, translation: turn.reply_translation_es }]);
      if (settings.autoSpeak) say(turn.reply);
    } catch (e) {
      setError(e instanceof TutorError ? e.message : "No se pudo empezar la situación. Inténtalo de nuevo.");
    } finally {
      setThinking(false);
    }
  }, [apiKey, lang, level, say, scenario, settings.autoSpeak, settings.model]);

  // Greet out loud when the conversation opens (or let the tutor open the role-play).
  useEffect(() => {
    if (scenario) openScenario();
    else if (settings.autoSpeak) say(entriesRef.current[0].text);
    return () => stopSpeaking();
    // Only on mount.
  }, []);

  const send = useCallback(
    async (text: string, mode: "voice" | "text", speechMeta?: SpeechMeta) => {
      const trimmed = text.trim();
      if (!trimmed || thinking) return;
      if (!apiKey) {
        setError("Primero agrega tu clave de Anthropic en Ajustes.");
        return;
      }
      setError(null);
      const history = entriesRef.current;
      const userEntry: ChatEntry = { id: newId(), role: "user", text: trimmed, mode, speech: speechMeta };
      setEntries((prev) => [...prev, userEntry]);
      setThinking(true);
      try {
        const turn = await askTutor({
          apiKey,
          model: settings.model,
          language: lang,
          level,
          history,
          userText: trimmed,
          mode,
          scenario,
        });
        setEntries((prev) => [
          ...prev.map((e) => (e.id === userEntry.id ? { ...e, correction: turn.correction } : e)),
          { id: newId(), role: "tutor", text: turn.reply, translation: turn.reply_translation_es },
        ]);
        if (settings.autoSpeak) say(turn.reply);
        record(lang, { kind: "message", spoken: mode === "voice" });
      } catch (e) {
        // Drop the unanswered message so the history stays consistent.
        setEntries((prev) => prev.filter((x) => x.id !== userEntry.id));
        setDraft(trimmed);
        setDraftFromVoice(mode === "voice");
        draftMetaRef.current = speechMeta ?? null;
        setError(e instanceof TutorError ? e.message : "Algo salió mal. Inténtalo de nuevo.");
      } finally {
        setThinking(false);
      }
    },
    [apiKey, lang, level, record, say, scenario, settings.autoSpeak, settings.model, thinking],
  );

  // Whether the text in the box came from the microphone, so it is corrected as speech.
  const [draftFromVoice, setDraftFromVoice] = useState(false);

  // When the user stops talking, the transcript goes into the text box instead
  // of being sent right away, so they can review or fix it before sending.
  const lastTutorWords = useMemo(() => {
    const last = [...entries].reverse().find((e) => e.role === "tutor");
    return last ? Array.from(new Set(sentenceWords(last.text))).filter((w) => w.length > 2) : [];
  }, [entries]);

  // Recognizer clues for what is in the box, kept for the pronunciation report.
  const draftMetaRef = useRef<SpeechMeta | null>(null);
  const voice = useVoiceInput(
    info.locale,
    (text, meta) => {
      setDraft((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      setDraftFromVoice(true);
      const prev = draftMetaRef.current;
      draftMetaRef.current = prev
        ? {
            heard: `${prev.heard} ${meta.heard}`,
            confidence:
              prev.confidence !== null && meta.confidence !== null
                ? (prev.confidence + meta.confidence) / 2
                : (prev.confidence ?? meta.confidence),
            unclear: [...prev.unclear, ...meta.unclear],
            alternatives: [...prev.alternatives, ...meta.alternatives],
          }
        : meta;
    },
    // Words from the tutor's last reply are the ones the student most likely repeats.
    { hints: lastTutorWords },
  );

  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [entries, thinking, voice.transcript]);

  /** End the conversation and open the pronunciation report. */
  const finish = () => {
    voice.cancel();
    stopSpeaking();
    setLastSession(lang, entriesRef.current);
    if (scenario) record(lang, { kind: "scenario", scenarioId: scenario.id });
    router.replace({ pathname: "/report/[lang]", params: { lang } });
  };

  const onMicPress = () => {
    if (voice.listening) voice.stop();
    else voice.start();
  };

  return (
    <KeyboardAware>
      <Stack.Screen
        options={{
          title: scenario ? `${scenario.emoji} ${scenario.title}` : `${info.flag} ${info.tutorName} · ${level}`,
          headerRight: () =>
            entries.some((e) => e.role === "user") ? (
              <Pressable onPress={finish} hitSlop={10}>
                <Text style={styles.finish}>Terminar</Text>
              </Pressable>
            ) : null,
        }}
      />

      {scenario && (
        <Pressable style={styles.goals} onPress={() => setShowGoals((v) => !v)}>
          <Text style={styles.goalsTitle}>
            🎯 Tus objetivos {showGoals ? "▲" : "▼"}
          </Text>
          {showGoals &&
            scenario.goals.map((g, i) => (
              <Text key={i} style={styles.goalItem}>
                {i + 1}. {g}
              </Text>
            ))}
        </Pressable>
      )}

      <FlatList
        ref={listRef}
        style={styles.flex}
        contentContainerStyle={styles.list}
        data={entries}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <MessageBubble entry={item} onSpeak={say} />}
        ListFooterComponent={
          <View style={styles.footer}>
            {voice.listening && (
              <Text style={styles.live}>{voice.transcript || "Te escucho… toca ■ para terminar o ✕ para cancelar"}</Text>
            )}
            {thinking && (
              <View style={styles.thinking}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.muted}>{info.tutorName} está pensando…</Text>
              </View>
            )}
          </View>
        }
      />

      {!voice.supported && (
        <View style={styles.dictationBar}>
          <Pressable
            style={[styles.dictationChip, dictation && styles.dictationChipOn]}
            onPress={() => setDictation((v) => !v)}
          >
            <Text style={[styles.dictationChipText, dictation && styles.dictationChipTextOn]}>
              {dictation ? "🎙️ Hablando (dictado del teclado)" : "✍️ Escribiendo"}
            </Text>
          </Pressable>
          {dictation && (
            <Text style={styles.dictationHint}>
              Toca el 🎙️ del teclado, habla en {info.name.toLowerCase()} y envía.
            </Text>
          )}
        </View>
      )}

      {(error || voice.error) && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error ?? voice.error}</Text>
          {scenario && entries.length === 0 && apiKey && (
            <Pressable onPress={openScenario}>
              <Text style={styles.errorLink}>Reintentar</Text>
            </Pressable>
          )}
          {!apiKey && (
            <Link href="/settings" style={styles.errorLink}>
              Ir a Ajustes
            </Link>
          )}
        </View>
      )}

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {voice.supported && (
          <Pressable
            accessibilityLabel={voice.listening ? "Terminar de hablar" : "Hablar"}
            style={[styles.mic, voice.listening && styles.micActive, thinking && styles.disabled]}
            disabled={thinking}
            onPress={onMicPress}
          >
            <Text style={styles.micIcon}>{voice.listening ? "■" : "🎙️"}</Text>
          </Pressable>
        )}
        {voice.listening && (
          <Pressable accessibilityLabel="Cancelar grabación" style={styles.cancel} onPress={voice.cancel}>
            <Text style={styles.cancelIcon}>✕</Text>
          </Pressable>
        )}
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={(t) => {
            setDraft(t);
            if (!t.trim()) {
              setDraftFromVoice(false);
              draftMetaRef.current = null;
            }
          }}
          placeholder={
            voice.listening
              ? "Toca ■ para terminar y revisar"
              : `Escribe o toca 🎙️ en ${info.name.toLowerCase()}…`
          }
          multiline
          editable={!voice.listening}
        />
        <Pressable
          accessibilityLabel="Enviar"
          style={[styles.send, (!draft.trim() || thinking || voice.listening) && styles.disabled]}
          disabled={!draft.trim() || thinking || voice.listening}
          onPress={() => {
            const text = draft;
            const spoken = draftFromVoice || (!voice.supported && dictation);
            const meta = draftFromVoice ? (draftMetaRef.current ?? undefined) : undefined;
            setDraft("");
            setDraftFromVoice(false);
            draftMetaRef.current = null;
            send(text, spoken ? "voice" : "text", meta);
          }}
        >
          <Text style={styles.sendIcon}>➤</Text>
        </Pressable>
      </View>
    </KeyboardAware>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 16, gap: 12 },
  footer: { gap: 8 },
  live: {
    alignSelf: "flex-end",
    color: colors.primary,
    fontStyle: "italic",
    fontSize: 16,
    maxWidth: "85%",
  },
  thinking: { flexDirection: "row", gap: 8, alignItems: "center" },
  muted: { color: colors.muted },
  errorBox: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#FDECEC",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  errorText: { color: colors.danger, flex: 1 },
  errorLink: { color: colors.primary, fontWeight: "600" },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  mic: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  micActive: { backgroundColor: colors.danger },
  micIcon: { fontSize: 24, color: "#fff" },
  cancel: {
    width: 44,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelIcon: { fontSize: 22, color: colors.muted, fontWeight: "700" },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendIcon: { color: "#fff", fontSize: 18 },
  disabled: { opacity: 0.4 },
  finish: { color: colors.primary, fontWeight: "700", fontSize: 16 },
  goals: {
    marginHorizontal: 16,
    marginTop: 4,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    gap: 4,
  },
  goalsTitle: { fontWeight: "700", color: colors.primary },
  goalItem: { color: colors.text, fontSize: 14 },
  dictationBar: { paddingHorizontal: 16, paddingBottom: 8, gap: 4 },
  dictationChip: {
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  dictationChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  dictationChipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  dictationChipTextOn: { color: colors.primary },
  dictationHint: { color: colors.muted, fontSize: 12 },
});
