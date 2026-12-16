export interface Scenario {
  id: string;
  emoji: string;
  /** Shown in the app (Spanish). */
  title: string;
  description: string;
  /** What the student should try to achieve, in Spanish. */
  goals: string[];
  /** Instructions for the tutor (English), used in the system prompt. */
  tutorRole: string;
  studentRole: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "job-interview",
    emoji: "💼",
    title: "Entrevista de trabajo",
    description: "Te entrevistan para un puesto que te interesa.",
    goals: ["Presentarte y hablar de tu experiencia", "Explicar por qué quieres el puesto", "Hacer una pregunta sobre la empresa"],
    tutorRole: "a friendly but professional hiring manager interviewing the student for a job in their field",
    studentRole: "a candidate applying for the job",
  },
  {
    id: "restaurant",
    emoji: "🍽️",
    title: "Pedir en un restaurante",
    description: "Llegas a un restaurante, pides la comida y pagas.",
    goals: ["Pedir una mesa", "Preguntar por un plato y pedir", "Pedir la cuenta"],
    tutorRole: "a waiter or waitress at a busy local restaurant",
    studentRole: "a customer having dinner",
  },
  {
    id: "airport",
    emoji: "✈️",
    title: "En el aeropuerto",
    description: "Haces el check-in y resuelves un problema con tu equipaje.",
    goals: ["Hacer el check-in de tu vuelo", "Preguntar por tu puerta de embarque", "Resolver que tu maleta pesa de más"],
    tutorRole: "an airline check-in agent at the airport counter",
    studentRole: "a traveler checking in for an international flight",
  },
  {
    id: "work-call",
    emoji: "📞",
    title: "Llamada de trabajo",
    description: "Una reunión corta con un colega para organizar un proyecto.",
    goals: ["Saludar y empezar la reunión", "Explicar en qué estás trabajando", "Acordar una fecha de entrega"],
    tutorRole: "a colleague from another country on a short video call to plan a shared project",
    studentRole: "a team member on the project",
  },
  {
    id: "hotel",
    emoji: "🏨",
    title: "Llegar al hotel",
    description: "Haces el check-in y pides información de la zona.",
    goals: ["Confirmar tu reserva", "Preguntar por el desayuno y el wifi", "Pedir una recomendación cerca"],
    tutorRole: "a hotel receptionist",
    studentRole: "a guest arriving at the hotel",
  },
  {
    id: "doctor",
    emoji: "🩺",
    title: "En la farmacia o el médico",
    description: "Explicas cómo te sientes y entiendes las indicaciones.",
    goals: ["Describir tus síntomas", "Decir desde cuándo te sientes así", "Entender cómo tomar el medicamento"],
    tutorRole: "a kind pharmacist or doctor at a walk-in clinic",
    studentRole: "a patient who feels a bit sick",
  },
  {
    id: "directions",
    emoji: "🗺️",
    title: "Pedir direcciones",
    description: "Estás perdido en la ciudad y necesitas llegar a un lugar.",
    goals: ["Pedir ayuda con cortesía", "Entender las indicaciones", "Preguntar cuánto tiempo toma llegar"],
    tutorRole: "a helpful local person on the street",
    studentRole: "a tourist who is lost",
  },
  {
    id: "shopping",
    emoji: "🛍️",
    title: "Comprar ropa",
    description: "Buscas una prenda, preguntas tallas y precios.",
    goals: ["Decir qué buscas", "Pedir otra talla o color", "Preguntar el precio y pagar"],
    tutorRole: "a shop assistant in a clothing store",
    studentRole: "a customer shopping for clothes",
  },
  {
    id: "small-talk",
    emoji: "🎉",
    title: "Conocer a alguien",
    description: "Charla casual con alguien nuevo en una reunión.",
    goals: ["Presentarte", "Hablar de tus gustos o tu trabajo", "Proponer volver a verse"],
    tutorRole: "a friendly person the student just met at a party",
    studentRole: "a guest at the party",
  },
  {
    id: "apartment",
    emoji: "🏠",
    title: "Alquilar un departamento",
    description: "Llamas para preguntar por un departamento en alquiler.",
    goals: ["Preguntar si sigue disponible", "Preguntar precio y qué incluye", "Pedir una visita"],
    tutorRole: "a landlord answering a call about an apartment for rent",
    studentRole: "someone looking for an apartment",
  },
];

export function findScenario(id: string | undefined): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}
