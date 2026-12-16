import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SettingsProvider } from "../lib/SettingsContext";
import { colors } from "../lib/theme";

export default function RootLayout() {
  return (
    <SettingsProvider>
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
      </Stack>
    </SettingsProvider>
  );
}
