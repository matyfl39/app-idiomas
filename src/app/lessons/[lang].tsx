import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { isLanguageCode, LANGUAGES } from "../../lib/languages";
import { UNITS } from "../../lib/lessons";
import { useProgress } from "../../lib/ProgressContext";
import { colors } from "../../lib/theme";

export default function LessonsScreen() {
  const params = useLocalSearchParams<{ lang: string }>();
  const lang = isLanguageCode(params.lang) ? params.lang : "en";
  const info = LANGUAGES[lang];
  const { progress } = useProgress();
  const done = progress.lessonsDone[lang];
  const nextIndex = UNITS.findIndex((u) => !done.includes(u.id));

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: `${info.flag} Aprender` }} />
      <Text style={styles.subtitle}>
        Lecciones desde cero, explicadas en español. Lee la lección, escucha cada palabra y responde el mini
        test. Luego practica con ejercicios del mismo tema.
      </Text>
      <Text style={styles.count}>
        {done.length} de {UNITS.length} lecciones completadas
      </Text>
      {UNITS.map((u, i) => {
        const isDone = done.includes(u.id);
        const isNext = i === nextIndex;
        return (
          <Pressable
            key={u.id}
            style={({ pressed }) => [styles.card, isNext && styles.cardNext, pressed && styles.pressed]}
            onPress={() => router.push({ pathname: "/lesson/[lang]", params: { lang, unit: u.id } })}
          >
            <View style={[styles.badge, isDone && styles.badgeDone]}>
              <Text style={styles.badgeText}>{isDone ? "✓" : i + 1}</Text>
            </View>
            <View style={styles.body}>
              <Text style={styles.title}>
                {u.emoji} {u.title}
              </Text>
              {isNext && <Text style={styles.next}>Siguiente lección</Text>}
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 10, paddingBottom: 40 },
  subtitle: { color: colors.muted, fontSize: 14 },
  count: { color: colors.primary, fontWeight: "700", marginBottom: 4 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardNext: { borderColor: colors.primary, borderWidth: 2 },
  pressed: { opacity: 0.7 },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeDone: { backgroundColor: colors.success },
  badgeText: { fontWeight: "800", color: colors.text },
  body: { flex: 1 },
  title: { fontSize: 16, fontWeight: "600", color: colors.text },
  next: { color: colors.primary, fontSize: 12, fontWeight: "700" },
  chevron: { fontSize: 26, color: colors.muted },
});
