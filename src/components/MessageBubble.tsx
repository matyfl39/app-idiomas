import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ChatEntry } from "../lib/tutor";
import { colors } from "../lib/theme";

interface Props {
  entry: ChatEntry;
  onSpeak?: (text: string) => void;
}

export function MessageBubble({ entry, onSpeak }: Props) {
  const [showTranslation, setShowTranslation] = useState(false);

  if (entry.role === "user") {
    return (
      <View style={styles.userWrap}>
        <View style={styles.userBubble}>
          <Text style={styles.userText}>
            {entry.mode === "voice" ? "🎙️ " : ""}
            {entry.text}
          </Text>
        </View>
        {entry.correction && <Correction correction={entry.correction} onSpeak={onSpeak} />}
      </View>
    );
  }

  return (
    <View style={styles.tutorWrap}>
      <View style={styles.tutorBubble}>
        <Text style={styles.tutorText}>{entry.text}</Text>
        {showTranslation && entry.translation ? (
          <Text style={styles.translation}>{entry.translation}</Text>
        ) : null}
        <View style={styles.actions}>
          {onSpeak && (
            <Pressable onPress={() => onSpeak(entry.text)} hitSlop={8}>
              <Text style={styles.action}>🔊 Escuchar</Text>
            </Pressable>
          )}
          {entry.translation ? (
            <Pressable onPress={() => setShowTranslation((v) => !v)} hitSlop={8}>
              <Text style={styles.action}>{showTranslation ? "Ocultar traducción" : "🇪🇸 Traducir"}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Correction({
  correction,
  onSpeak,
}: {
  correction: NonNullable<ChatEntry["correction"]>;
  onSpeak?: (text: string) => void;
}) {
  if (!correction.has_errors) {
    return (
      <View style={[styles.correction, styles.correctionOk]}>
        <Text style={styles.okTitle}>✓ ¡Bien dicho!</Text>
        {correction.tip_es ? <Text style={styles.correctionText}>{correction.tip_es}</Text> : null}
      </View>
    );
  }

  return (
    <View style={[styles.correction, styles.correctionFix]}>
      <Text style={styles.fixTitle}>Mejor dilo así:</Text>
      <Pressable onPress={() => onSpeak?.(correction.corrected_text)}>
        <Text style={styles.corrected}>
          {correction.corrected_text}
          {onSpeak ? "  🔊" : ""}
        </Text>
      </Pressable>
      {correction.mistakes.map((m, i) => (
        <Text key={i} style={styles.correctionText}>
          <Text style={styles.strike}>{m.original}</Text> → <Text style={styles.fixed}>{m.fixed}</Text>
          {"  "}
          {m.explanation_es}
        </Text>
      ))}
      {correction.tip_es ? <Text style={styles.tip}>💡 {correction.tip_es}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  userWrap: { alignItems: "flex-end", gap: 6 },
  userBubble: {
    backgroundColor: colors.userBubble,
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    maxWidth: "85%",
  },
  userText: { color: "#fff", fontSize: 16 },
  tutorWrap: { alignItems: "flex-start" },
  tutorBubble: {
    backgroundColor: colors.tutorBubble,
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    maxWidth: "85%",
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  tutorText: { color: colors.text, fontSize: 16 },
  translation: { color: colors.muted, fontSize: 14, fontStyle: "italic" },
  actions: { flexDirection: "row", gap: 16 },
  action: { color: colors.primary, fontSize: 13, fontWeight: "600" },
  correction: { borderRadius: 12, padding: 10, maxWidth: "85%", gap: 4 },
  correctionOk: { backgroundColor: colors.successSoft },
  correctionFix: { backgroundColor: colors.warningSoft },
  okTitle: { color: colors.success, fontWeight: "700" },
  fixTitle: { color: colors.warning, fontWeight: "700" },
  corrected: { color: colors.text, fontSize: 15, fontWeight: "600" },
  correctionText: { color: colors.text, fontSize: 13 },
  strike: { textDecorationLine: "line-through", color: colors.danger },
  fixed: { color: colors.success, fontWeight: "600" },
  tip: { color: colors.muted, fontSize: 13 },
});
