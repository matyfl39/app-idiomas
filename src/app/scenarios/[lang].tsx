import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { isLanguageCode, LANGUAGES } from "../../lib/languages";
import { SCENARIOS } from "../../lib/scenarios";
import { useSettings } from "../../lib/SettingsContext";
import { colors } from "../../lib/theme";

export default function ScenariosScreen() {
  const params = useLocalSearchParams<{ lang: string }>();
  const lang = isLanguageCode(params.lang) ? params.lang : "en";
  const info = LANGUAGES[lang];
  const { settings } = useSettings();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: `${info.flag} Situaciones` }} />
      <Text style={styles.subtitle}>
        Practica conversaciones de la vida real en {info.name.toLowerCase()} (nivel {settings.levels[lang]}). El
        tutor actúa su papel y te corrige al mismo tiempo.
      </Text>
      {SCENARIOS.map((s) => (
        <Pressable
          key={s.id}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          onPress={() =>
            router.push({ pathname: "/conversation/[lang]", params: { lang, scenario: s.id } })
          }
        >
          <Text style={styles.emoji}>{s.emoji}</Text>
          <View style={styles.body}>
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.description}>{s.description}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 10 },
  subtitle: { color: colors.muted, fontSize: 14, marginBottom: 6 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { opacity: 0.7 },
  emoji: { fontSize: 30 },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 17, fontWeight: "600", color: colors.text },
  description: { fontSize: 13, color: colors.muted },
  chevron: { fontSize: 26, color: colors.muted },
});
