import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ProgressProvider } from "../lib/ProgressContext";
import { SettingsProvider } from "../lib/SettingsContext";
import { colors } from "../lib/theme";

export default function RootLayout() {
  return (
    <SettingsProvider>
      <ProgressProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="index" options={{ title: "Mis idiomas" }} />
          <Stack.Screen name="settings" options={{ title: "Ajustes" }} />
          <Stack.Screen name="conversation/[lang]" options={{ title: "Conversación" }} />
          <Stack.Screen name="exercises/[lang]" options={{ title: "Ejercicios" }} />
          <Stack.Screen name="scenarios/[lang]" options={{ title: "Situaciones" }} />
          <Stack.Screen name="report/[lang]" options={{ title: "Tu pronunciación" }} />
          <Stack.Screen name="progress" options={{ title: "Mi progreso" }} />
          <Stack.Screen name="lessons/[lang]" options={{ title: "Aprender" }} />
          <Stack.Screen name="lesson/[lang]" options={{ title: "Lección" }} />
        </Stack>
      </ProgressProvider>
    </SettingsProvider>
  );
}
