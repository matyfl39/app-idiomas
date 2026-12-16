import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LANGUAGE_LIST } from "../lib/languages";
import { bestStreak, currentStreak, thisWeek, todayPoints } from "../lib/progress";
import { useProgress } from "../lib/ProgressContext";
import { UNITS } from "../lib/lessons";
import { SCENARIOS } from "../lib/scenarios";
import { useSettings } from "../lib/SettingsContext";
import { colors } from "../lib/theme";

export default function ProgressScreen() {
  const { progress } = useProgress();
  const { settings } = useSettings();
  const goal = settings.dailyGoal;
  const streak = currentStreak(progress, goal);
  const best = bestStreak(progress, goal);
  const today = todayPoints(progress);
  const week = thisWeek(progress, goal);
  const weekDone = week.filter((d) => d.met).length;
  const weekGoal = settings.weeklyDays;
  const scenariosTried = SCENARIOS.filter((s) => (progress.scenariosDone[s.id] ?? 0) > 0).length;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.row}>
        <View style={[styles.stat, styles.flex]}>
          <Text style={styles.big}>🔥 {streak}</Text>
          <Text style={styles.label}>{streak === 1 ? "día de racha" : "días de racha"}</Text>
          <Text style={styles.small}>Mejor racha: {best}</Text>
        </View>
        <View style={[styles.stat, styles.flex]}>
          <Text style={styles.big}>
            {Math.min(today, goal)}/{goal}
          </Text>
          <Text style={styles.label}>puntos hoy</Text>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.min(100, (today / goal) * 100)}%` }]} />
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          Meta semanal: {Math.min(weekDone, weekGoal)} de {weekGoal} días {weekDone >= weekGoal ? "🏆" : ""}
        </Text>
        <View style={styles.week}>
          {week.map((d) => (
            <View key={d.key} style={styles.dayCol}>
              <View
                style={[
                  styles.dot,
                  d.met && styles.dotMet,
                  !d.met && d.points > 0 && styles.dotPartial,
                  d.isToday && styles.dotToday,
                  d.isFuture && styles.dotFuture,
                ]}
              >
                <Text style={styles.dotText}>{d.met ? "✓" : ""}</Text>
              </View>
              <Text style={[styles.dayLabel, d.isToday && styles.dayLabelToday]}>{d.label}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.small}>
          {weekDone >= weekGoal
            ? "¡Cumpliste tu meta de la semana!"
            : `Te faltan ${weekGoal - weekDone} ${weekGoal - weekDone === 1 ? "día" : "días"} esta semana.`}
        </Text>
      </View>

      <Text style={styles.h2}>Por idioma</Text>
      {LANGUAGE_LIST.map((lang) => {
        const s = progress.stats[lang.code];
        const accuracy = s.exercisesAnswered ? Math.round((s.exercisesCorrect / s.exercisesAnswered) * 100) : null;
        const clarity = s.clarity.slice(-5);
        const lastClarity = clarity[clarity.length - 1]?.score;
        const firstClarity = s.clarity[0]?.score;
        const empty =
          s.messages + s.exercisesAnswered + s.scenariosFinished + progress.lessonsDone[lang.code].length === 0;
        return (
          <View key={lang.code} style={styles.card}>
            <Text style={styles.cardTitle}>
              {lang.flag} {lang.name} · {settings.levels[lang.code]}
            </Text>
            {empty ? (
              <Text style={styles.small}>Todavía no practicaste este idioma.</Text>
            ) : (
              <>
                <Line label="Lecciones completadas" value={`${progress.lessonsDone[lang.code].length} de ${UNITS.length}`} />
                <Line label="Frases en conversación" value={`${s.messages} (${s.spokenMessages} habladas)`} />
                <Line label="Situaciones completadas" value={String(s.scenariosFinished)} />
                <Line
                  label="Ejercicios"
                  value={accuracy === null ? "0" : `${s.exercisesAnswered} · ${accuracy}% correctos`}
                />
                {lastClarity !== undefined && (
                  <Line
                    label="Claridad al hablar"
                    value={`${lastClarity}/100${
                      firstClarity !== undefined && s.clarity.length > 1
                        ? lastClarity >= firstClarity
                          ? `  ▲ desde ${firstClarity}`
                          : `  ▼ desde ${firstClarity}`
                        : ""
                    }`}
                  />
                )}
                {clarity.length > 1 && (
                  <View style={styles.sparkline}>
                    {clarity.map((c, i) => (
                      <View key={i} style={[styles.spark, { height: 6 + (c.score / 100) * 40 }]} />
                    ))}
                  </View>
                )}
              </>
            )}
          </View>
        );
      })}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>🎭 Situaciones probadas</Text>
        <Text style={styles.small}>
          {scenariosTried} de {SCENARIOS.length}
          {scenariosTried < SCENARIOS.length ? ". Prueba una nueva para sumar 5 puntos." : ". ¡Las probaste todas!"}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>¿Cómo sumo puntos?</Text>
        <Text style={styles.small}>
          1 por cada frase en una conversación · 1 por ejercicio respondido y 1 más si es correcto · 5 por terminar
          una situación · 3 por ver tu informe de pronunciación · 5 por completar una lección.
        </Text>
        <Link href="/settings" asChild>
          <Pressable>
            <Text style={styles.link}>Cambiar mis metas</Text>
          </Pressable>
        </Link>
      </View>
    </ScrollView>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 20, gap: 14, paddingBottom: 40 },
  row: { flexDirection: "row", gap: 12 },
  stat: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    gap: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  big: { fontSize: 30, fontWeight: "800", color: colors.text },
  label: { color: colors.muted, fontSize: 13 },
  small: { color: colors.muted, fontSize: 13 },
  bar: { alignSelf: "stretch", height: 8, borderRadius: 4, backgroundColor: colors.border, marginTop: 6 },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontWeight: "700", fontSize: 16, color: colors.text },
  h2: { fontSize: 18, fontWeight: "700", color: colors.text, marginTop: 4 },
  week: { flexDirection: "row", justifyContent: "space-between" },
  dayCol: { alignItems: "center", gap: 4 },
  dot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  dotMet: { backgroundColor: colors.success },
  dotPartial: { backgroundColor: colors.warningSoft },
  dotToday: { borderWidth: 2, borderColor: colors.primary },
  dotFuture: { opacity: 0.4 },
  dotText: { color: "#fff", fontWeight: "800" },
  dayLabel: { color: colors.muted, fontSize: 12 },
  dayLabelToday: { color: colors.primary, fontWeight: "700" },
  line: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  lineLabel: { color: colors.muted, fontSize: 14 },
  lineValue: { color: colors.text, fontSize: 14, fontWeight: "600" },
  sparkline: { flexDirection: "row", alignItems: "flex-end", gap: 6, height: 48, marginTop: 4 },
  spark: { width: 14, borderRadius: 4, backgroundColor: colors.primary },
  link: { color: colors.primary, fontWeight: "600", marginTop: 4 },
});
