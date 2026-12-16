# Idiomas · tu tutor personal de inglés, portugués e italiano

App móvil (Android e iPhone) para practicar idiomas **hablando** con una IA.
Eliges el idioma, le hablas al tutor con el micrófono (o le escribes), y en cada
turno te responde en ese idioma y te corrige la frase con explicaciones en español.

## Qué hace este MVP

- **3 idiomas, 3 tutores**: Emma (inglés 🇺🇸), Lucas (portugués de Brasil 🇧🇷) y Giulia (italiano 🇮🇹).
- **Nivel ajustable** por idioma (A1 a C1). Empieza en inglés B1 (intermedio) y portugués/italiano A1 (principiante).
- **Conversación por voz**: hablas (con el micrófono de la app, o con el dictado del teclado en Expo Go) y el tutor
  te responde en voz alta.
- **Práctica escrita**: también puedes escribir. En modo escrito te corrige además la ortografía y la puntuación.
- **Corrección en cada frase**: ves la versión correcta, qué cambió y por qué (en español), y un consejo. Puedes
  escuchar la frase corregida.
- **Traducción**: cada respuesta del tutor tiene un botón para verla en español.
- **Ejercicios**: rondas de 8 ejercicios por tema (opción múltiple, completar, ordenar palabras, traducir y
  pronunciar en voz alta), creados por Claude para tu nivel, con explicación de cada respuesta.
- **Aprender desde cero**: 14 lecciones en español (saludos, sonidos, números, ser/estar, familia, comida…), cada
  una con vocabulario para escuchar, pronunciación aproximada, mini test y ejercicios solo con lo aprendido. Claude
  escribe cada lección la primera vez y queda guardada en el teléfono.
- **Situaciones de la vida real**: 10 role-plays (entrevista, restaurante, aeropuerto, llamada de trabajo…) con
  objetivos; el tutor actúa su papel y te sigue corrigiendo.
- **Informe de pronunciación**: al tocar *Terminar*, un puntaje de claridad y las palabras a practicar, estimado a
  partir de lo que entendió el reconocimiento de voz (la app no analiza el audio).
- **Progreso**: puntos por practicar, racha diaria 🔥, meta semanal y estadísticas por idioma.
- **Voz natural**: cada tutor usa la mejor voz instalada en el teléfono; en Ajustes puedes escuchar y elegir otra.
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

### 2. Abre la app en tu teléfono con Expo Go

Necesitas una computadora (Windows, Mac o Linux) y tu teléfono.

1. En la computadora instala [Node.js](https://nodejs.org) (versión LTS) y [Git](https://git-scm.com).
2. En el teléfono instala **Expo Go** desde Play Store o App Store.
3. En la computadora abre una terminal y ejecuta:

   ```bash
   git clone https://github.com/matyfl39/app-idiomas.git
   cd app-idiomas
   npm install
   npx expo start
   ```

4. Aparece un código QR en la terminal. En Android, ábrelo desde Expo Go (*Scan QR code*); en iPhone, con la cámara.
5. La app se abre dentro de Expo Go. La próxima vez solo repites `npx expo start` y escaneas.

Si el teléfono no conecta, revisa que ambos estén en la misma red Wi‑Fi, o usa `npx expo start --tunnel`.
La computadora tiene que quedar encendida con `npx expo start` mientras usas la app.

**Cómo hablar en Expo Go:** Expo Go no incluye el micrófono propio de la app, así que la conversación se dicta con el
**micrófono del teclado** (Gboard en Android, dictado en iPhone). En la conversación deja activado
"🎙️ Hablando (dictado del teclado)", toca el 🎙️ del teclado, habla y envía. El tutor te responde en voz alta igual.
Pon el idioma del teclado en el que practicas (inglés, portugués o italiano) para que entienda bien lo que dices.

#### Opcional: app instalada con micrófono propio (APK)

Si más adelante quieres la app instalada sin depender de la computadora, con el botón de micrófono de la propia app,
compílala gratis en la nube con EAS:

```bash
npx eas-cli@latest login          # cuenta gratis en expo.dev
npx eas-cli@latest build --profile preview --platform android
```

EAS te da un enlace para descargar el `.apk` e instalarlo en Android. En iPhone se necesita una cuenta de Apple
Developer (de pago): `npx eas-cli@latest build --profile preview --platform ios`.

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
  exercises/[lang].tsx      ejercicios por tema
  settings.tsx              clave, modelo, nivel y voz
src/components/MessageBubble.tsx   burbujas de chat y tarjeta de corrección
src/lib/tutor.ts            llamada a Claude y prompt del tutor
src/lib/exercises.ts        generación y corrección de ejercicios
src/lib/voices.ts           elige la voz más natural del teléfono
src/lib/speech.ts           micrófono y voz
src/lib/languages.ts        idiomas, tutores y niveles
src/lib/settings.ts         ajustes y clave guardada
```

## Próximas ideas

- Guardar el historial de conversaciones y repasar los errores frecuentes.
- Ejercicios con las palabras y errores de tus conversaciones.
- Temas o situaciones guiadas (pedir en un restaurante, entrevista de trabajo…).
- Conversación voz a voz en tiempo real (sin turnos) con un proveedor de audio en vivo.
