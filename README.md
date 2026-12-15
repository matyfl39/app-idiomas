# Idiomas · tu tutor personal de inglés, portugués e italiano

App móvil (Android e iPhone) para practicar idiomas **hablando** con una IA.
Eliges el idioma, le hablas al tutor con el micrófono (o le escribes), y en cada
turno te responde en ese idioma y te corrige la frase con explicaciones en español.

## Qué hace este MVP

- **3 idiomas, 3 tutores**: Emma (inglés 🇺🇸), Lucas (portugués de Brasil 🇧🇷) y Giulia (italiano 🇮🇹).
- **Nivel ajustable** por idioma (A1 a C1). Empieza en inglés B1 (intermedio) y portugués/italiano A1 (principiante).
- **Conversación por voz**: tocas el micrófono, hablas, tocas de nuevo para enviar. El teléfono convierte tu voz en texto
  y lee en voz alta la respuesta del tutor.
- **Práctica escrita**: también puedes escribir. En modo escrito te corrige además la ortografía y la puntuación.
- **Corrección en cada frase**: ves la versión correcta, qué cambió y por qué (en español), y un consejo. Puedes
  escuchar la frase corregida.
- **Traducción**: cada respuesta del tutor tiene un botón para verla en español.
- **Dos modelos de Claude** para elegir en Ajustes:
  - *Claude Haiku 5.5* (por defecto): rápido y muy barato.
  - *Claude Opus 5.5*: explicaciones de máxima calidad, más caro y algo más lento.

## Cómo funciona por dentro

| Parte | Tecnología | Costo |
|---|---|---|
| Escuchar tu voz | Reconocimiento de voz del teléfono (`expo-speech-recognition`) | Gratis |
| Hablar | Voz del teléfono (`expo-speech`) | Gratis |
| Tutor y correcciones | Claude, vía la API de Anthropic | Pagas por uso con tu clave |

La clave de API se guarda cifrada solo en tu teléfono (`expo-secure-store`). Es una app personal: no hay servidor
propio, el teléfono habla directo con Anthropic.

## Primeros pasos

### 1. Consigue tu clave de Anthropic

1. Entra a [console.anthropic.com](https://console.anthropic.com) y crea una cuenta.
2. Agrega un poco de saldo en *Billing* (con 5 USD tienes para muchísimas conversaciones con Haiku).
3. Ve a *API Keys* → *Create Key* y copia la clave (empieza con `sk-ant-`).
4. En la app: **Ajustes → Clave de Anthropic** → pega y guarda.

### 2. Instala la app en tu teléfono

El micrófono usa un módulo nativo que **no viene en Expo Go**, así que para hablar necesitas instalar tu propia
versión de la app. Se compila gratis en la nube con EAS (no necesitas Android Studio ni Xcode).

**Android (lo más fácil):**

```bash
npm install
npx eas-cli@latest login          # crea una cuenta gratis en expo.dev si no tienes
npx eas-cli@latest build --profile preview --platform android
```

Al terminar, EAS te da un enlace/QR para descargar el `.apk`. Ábrelo en tu Android e instálalo.

**iPhone:** necesitas una cuenta de Apple Developer (de pago) para instalar en un dispositivo:
`npx eas-cli@latest build --profile preview --platform ios`.

**Solo para probar escribiendo (sin micrófono):** `npx expo start` y escanea el QR con Expo Go. La app detecta que
no hay micrófono y te deja practicar por escrito.

### 3. Si el micrófono no reconoce un idioma

El reconocimiento usa los idiomas instalados en tu teléfono. En Android: *Ajustes → Sistema → Idiomas → Voz /
Reconocimiento de voz* (o en la app de Google) y descarga inglés, portugués (Brasil) e italiano. Lo mismo para la
voz del tutor en *Texto a voz*.

## Para desarrollar

```bash
npm install
npm run typecheck      # revisa tipos
npx expo start         # servidor de desarrollo
```

Estructura:

```
src/app/                    pantallas (Expo Router)
  index.tsx                 elegir idioma
  conversation/[lang].tsx   conversación por voz y texto
  settings.tsx              clave, modelo, nivel y voz
src/components/MessageBubble.tsx   burbujas de chat y tarjeta de corrección
src/lib/tutor.ts            llamada a Claude y prompt del tutor
src/lib/speech.ts           micrófono y voz
src/lib/languages.ts        idiomas, tutores y niveles
src/lib/settings.ts         ajustes y clave guardada
```

## Próximas ideas

- Guardar el historial de conversaciones y repasar los errores frecuentes.
- Ejercicios de vocabulario con las palabras que fallaste.
- Temas o situaciones guiadas (pedir en un restaurante, entrevista de trabajo…).
- Conversación voz a voz en tiempo real (sin turnos) con un proveedor de audio en vivo.
