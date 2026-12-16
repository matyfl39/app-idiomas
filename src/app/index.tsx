import { Link, router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LANGUAGE_LIST, levelLabel } from "../lib/languages";
import { currentStreak, thisWeek, todayPoints } from "../lib/progress";
import { useProgress } from "../lib/ProgressContext";
import { useSettings } from "../lib/SettingsContext";
import { MODELS } from "../lib/settings";
import { voiceInputSupported } from "../lib/speech";
import { colors } from "../lib/theme";

export default function HomeScreen() {
  const { ready, settings, apiKey } = useSettings();
  const { progress } = useProgress();
  const streak = currentStreak(progress, settings.dailyGoal);
  const today = todayPoints(progress);
  const weekDone = thisWeek(progress, settings.dailyGoal).filter((d) => d.met).length;

  if (!ready) return null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Link href="/progress" asChild>
        <Pressable style={styles.progress}>
          <View style={styles.progressTop}>
            <Text style={styles.streak}>🔥 {streak}</Text>
            <View style={styles.flex}>
              <Text style={styles.progressText}>
                {today >= settings.dailyGoal
                  ? "¡Meta de hoy cumplida!"
                  : `Hoy: ${today} de ${settings.dailyGoal} puntos`}
              </Text>
              <View style={styles.bar}>
                <View
                  style={[styles.barFill, { width: `${Math.min(100, (today / settings.dailyGoal) * 100)}%` }]}
                />
              </View>
            </View>
          </View>
          <Text style={styles.progressMeta}>
            Semana: {Math.min(weekDone, settings.weeklyDays)}/{settings.weeklyDays} días · Ver mi progreso ›
          </Text>
        </Pressable>
      </Link>

      <Text style={styles.title}>¿Qué idioma practicamos hoy?</Text>
      <Text style={styles.subtitle}>
        Conversa por voz con tu tutor o haz ejercicios. Te corrige y te explica en español.
      </Text>

      {!apiKey && (
        <Link href="/settings" asChild>
          <Pressable style={styles.notice}>
            <Text style={styles.noticeTitle}>Falta un paso</Text>
            <Text style={styles.noticeText}>
              Agrega tu clave de Anthropic en Ajustes para que el tutor pueda responder. Toca aquí.
            </Text>
          </Pressable>
        </Link>
      )}

      {!voiceInputSupported && (
        <View style={styles.warning}>
          <Text style={styles.noticeTitle}>Modo Expo Go</Text>
          <Text style={styles.noticeText}>
            Para hablar, toca el micrófono 🎙️ de tu teclado y dicta tu frase. Pon el teclado en
            el idioma que practicas para que te entienda bien.
          </Text>
        </View>
      )}

      {LANGUAGE_LIST.map((lang) => (
        <View key={lang.code} style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.flag}>{lang.flag}</Text>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{lang.name}</Text>
              <Text style={styles.cardMeta}>
                Nivel {settings.levels[lang.code]} · {levelLabel(settings.levels[lang.code])} · con{" "}
                {lang.tutorName}
              </Text>
            </View>
          </View>
          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [styles.action, pressed && styles.cardPressed]}
              onPress={() => router.push({ pathname: "/lessons/[lang]", params: { lang: lang.code } })}
            >
              <Text style={styles.actionText}>📘 Aprender</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.action, styles.actionPrimary, pressed && styles.cardPressed]}
              onPress={() => router.push({ pathname: "/conversation/[lang]", params: { lang: lang.code } })}
            >
              <Text style={styles.actionPrimaryText}>🗣️ Conversar</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.action, pressed && styles.cardPressed]}
              onPress={() => router.push({ pathname: "/scenarios/[lang]", params: { lang: lang.code } })}
            >
              <Text style={styles.actionText}>🎭 Situaciones</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.action, pressed && styles.cardPressed]}
              onPress={() => router.push({ pathname: "/exercises/[lang]", params: { lang: lang.code } })}
            >
              <Text style={styles.actionText}>✏️ Ejercicios</Text>
            </Pressable>
          </View>
        </View>
      ))}

      <Link href="/settings" asChild>
        <Pressable style={styles.settingsButton}>
          <Text style={styles.settingsText}>⚙️  Ajustes · {MODELS[settings.model].label}</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 12 },
  flex: { flex: 1 },
  progress: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  progressTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  streak: { fontSize: 26, fontWeight: "800", color: colors.text },
  progressText: { color: colors.text, fontWeight: "600", marginBottom: 6 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.border },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  progressMeta: { color: colors.primary, fontSize: 13, fontWeight: "600" },
  title: { fontSize: 26, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 15, color: colors.muted, marginBottom: 8 },
  notice: {
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  warning: { backgroundColor: colors.warningSoft, borderRadius: 14, padding: 14 },
  noticeTitle: { fontWeight: "700", color: colors.primary },
  noticeText: { color: colors.text, fontSize: 14 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    flexGrow: 1,
    flexBasis: "45%",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.primary,
  },
  actionPrimary: { backgroundColor: colors.primary },
  actionText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  actionPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  cardPressed: { opacity: 0.7 },
  flag: { fontSize: 36 },
  cardBody: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 19, fontWeight: "600", color: colors.text },
  cardMeta: { fontSize: 13, color: colors.muted },
  settingsButton: { alignSelf: "center", padding: 12, marginTop: 8 },
  settingsText: { color: colors.primary, fontWeight: "600" },
});
