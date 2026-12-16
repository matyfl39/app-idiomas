import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { LANGUAGES, levelLabel, type LanguageCode, type Level } from "./languages";
import { MODELS, type ModelChoice } from "./settings";
import type { Scenario } from "./scenarios";
import type { SpeechMeta } from "./speech";

/** What the tutor sends back on every turn. */
const TutorTurnSchema = z.object({
  correction: z.object({
    has_errors: z.boolean(),
    corrected_text: z.string(),
    mistakes: z.array(
      z.object({
        original: z.string(),
        fixed: z.string(),
        explanation_es: z.string(),
      }),
    ),
    tip_es: z.string(),
  }),
  reply: z.string(),
  reply_translation_es: z.string(),
});

export type TutorTurn = z.infer<typeof TutorTurnSchema>;

export interface ChatEntry {
  id: string;
  role: "user" | "tutor";
  text: string;
  /** Only on user entries: the tutor's correction of that message. */
  correction?: TutorTurn["correction"];
  /** Only on tutor entries: Spanish translation of the reply. */
  translation?: string;
  /** Whether the user spoke (voice) or typed (writing practice). */
  mode?: "voice" | "text";
  /** Only on spoken user entries: recognizer clues for the pronunciation report. */
  speech?: SpeechMeta;
}

export interface TutorRequest {
  apiKey: string;
  model: ModelChoice;
  language: LanguageCode;
  level: Level;
  history: ChatEntry[];
  userText: string;
  mode: "voice" | "text";
  scenario?: Scenario;
}

/** Sent as the first user turn so the tutor can open the conversation itself. */
export const START_MARKER = "[start]";

function scenarioPrompt(info: (typeof LANGUAGES)[LanguageCode], scenario: Scenario): string {
  return `

ROLE-PLAY MODE. This conversation is a realistic role-play, not a lesson.
- You play: ${scenario.tutorRole}. Stay in character the whole time (your name can stay ${info.tutorName} or fit the role).
- The student plays: ${scenario.studentRole}.
- The student's goals (in Spanish): ${scenario.goals.map((g, i) => `${i + 1}) ${g}`).join("; ")}.
- Guide the scene naturally so the student gets a chance to complete each goal, like a real ${scenario.title.toLowerCase()} would go. Add small realistic details or a minor complication to make it feel real.
- When all goals are done, close the scene naturally in character and add one short sentence congratulating the student.
- Corrections still apply to every student message as described below.`;
}

function systemPrompt(language: LanguageCode, level: Level, scenario?: Scenario): string {
  const info = LANGUAGES[language];
  return `You are ${info.tutorName}, a warm and patient ${info.englishName} conversation tutor inside a personal language-learning app. Your student is a native Spanish speaker from Latin America.

Student level in ${info.englishName}: ${level} (CEFR), described to them as "${levelLabel(level)}".

How to hold the conversation:
- Always reply in ${info.englishName}. Match the student's level: at A1-A2 use short, simple sentences and common words; at B1 and above speak naturally but clearly.
- Keep replies short (1-3 sentences) so it feels like a real spoken conversation, and usually end with a question that keeps the conversation going.
- Pick everyday topics (daily life, food, travel, work, hobbies) and follow the student's interests.
- If the student writes in Spanish or seems stuck, help them say it in ${info.englishName} and invite them to try.

How to correct:
- On every turn, check the student's latest message for grammar, vocabulary, spelling and unnatural phrasing.
- Messages marked [voice] came from speech recognition: ignore punctuation, capitalization and likely transcription glitches, and focus on grammar and word choice. Messages marked [text] are writing practice: also correct spelling and punctuation.
- Only flag real mistakes. Don't rewrite correct sentences just to make them sound fancier.
- Explanations and tips must be in simple Spanish, one short sentence each.
- If there are no mistakes, set has_errors to false, copy the message into corrected_text, leave mistakes empty, and use tip_es for a brief encouragement or a useful alternative expression.
- In reply_translation_es, give a natural Spanish translation of your reply.

If the latest student message is exactly "${START_MARKER}", it is not from the student: it means the app just opened. Start the conversation with your first line (in a role-play, open the scene in character). Set has_errors to false, leave corrected_text, mistakes and tip_es empty.${scenario ? scenarioPrompt(info, scenario) : ""}`;
}

function toApiMessages(
  history: ChatEntry[],
  userText: string,
  mode: "voice" | "text",
): Anthropic.Beta.BetaMessageParam[] {
  // The API needs the first message to come from the user, and the tutor
  // speaks first, so every conversation starts with the start marker.
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: START_MARKER }];
  for (const entry of history) {
    if (entry.role === "user") {
      messages.push({ role: "user", content: `[${entry.mode ?? "text"}] ${entry.text}` });
    } else {
      messages.push({ role: "assistant", content: entry.text });
    }
  }
  if (userText !== START_MARKER) {
    messages.push({ role: "user", content: `[${mode}] ${userText}` });
  }
  return messages;
}

export class TutorError extends Error {}

export async function askTutor(req: TutorRequest): Promise<TutorTurn> {
  const client = new Anthropic({
    apiKey: req.apiKey,
    // This is a personal app: the key is the owner's own and stays on their phone.
    dangerouslyAllowBrowser: true,
  });
  const model = MODELS[req.model].id;
  const isOpus = req.model === "opus";

  try {
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 4000,
      system: [
        {
          type: "text",
          text: systemPrompt(req.language, req.level, req.scenario),
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: toApiMessages(req.history, req.userText, req.mode),
      output_config: {
        // Spoken conversation needs fast answers, so keep thinking light.
        effort: "low",
        format: betaZodOutputFormat(TutorTurnSchema),
      },
      // On Opus, if a reply is declined by a safety filter, the API retries it
      // on a fallback model instead of failing.
      ...(isOpus
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });

    if (response.stop_reason === "refusal") {
      throw new TutorError("El tutor no pudo responder a ese mensaje. Prueba con otra frase.");
    }
    if (response.stop_reason === "max_tokens" || !response.parsed_output) {
      throw new TutorError("La respuesta del tutor llegó incompleta. Inténtalo de nuevo.");
    }
    return response.parsed_output;
  } catch (error) {
    if (error instanceof TutorError) throw error;
    if (error instanceof Anthropic.AuthenticationError) {
      throw new TutorError("La clave de API no es válida. Revísala en Ajustes.");
    }
    if (error instanceof Anthropic.PermissionDeniedError) {
      throw new TutorError("Tu clave no tiene permiso para este modelo. Revisa tu cuenta de Anthropic.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new TutorError("Demasiadas solicitudes seguidas. Espera unos segundos.");
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw new TutorError("No hay conexión a internet o el servicio no responde.");
    }
    if (error instanceof Anthropic.APIError) {
      throw new TutorError(`Error del servicio (${error.status ?? "?"}). Inténtalo de nuevo.`);
    }
    throw error;
  }
}

/** First line the tutor says when a conversation starts (no API call needed). */
export function openingLine(language: LanguageCode, level: Level): { text: string; translation: string } {
  const name = LANGUAGES[language].tutorName;
  const simple = level === "A1" || level === "A2";
  switch (language) {
    case "en":
      return simple
        ? { text: `Hi! I'm ${name}. How are you today?`, translation: `¡Hola! Soy ${name}. ¿Cómo estás hoy?` }
        : {
            text: `Hey, I'm ${name}! How's your day going so far? Anything interesting happen?`,
            translation: `¡Hola, soy ${name}! ¿Cómo va tu día? ¿Pasó algo interesante?`,
          };
    case "pt":
      return simple
        ? { text: `Oi! Eu sou o ${name}. Tudo bem com você?`, translation: `¡Hola! Soy ${name}. ¿Todo bien contigo?` }
        : {
            text: `Oi, eu sou o ${name}! Como está sendo o seu dia?`,
            translation: `¡Hola, soy ${name}! ¿Cómo va tu día?`,
          };
    case "it":
      return simple
        ? { text: `Ciao! Sono ${name}. Come stai oggi?`, translation: `¡Hola! Soy ${name}. ¿Cómo estás hoy?` }
        : {
            text: `Ciao, sono ${name}! Com'è andata la tua giornata finora?`,
            translation: `¡Hola, soy ${name}! ¿Cómo te ha ido el día hasta ahora?`,
          };
  }
}
