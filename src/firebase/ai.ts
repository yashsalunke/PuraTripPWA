import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { appCheck, firebaseApp } from './config';
import type { AiChatMessage } from './aiChats';

// Call this when an AI feature is used. Keep model and prompt choices with
// that feature, and do not send trip content without a deliberate product flow.
export const getFirebaseAI = () => {
  if (!appCheck) throw new Error('Firebase AI Logic requires App Check configuration.');
  return getAI(firebaseApp, { backend: new GoogleAIBackend() });
};

export const createItineraryPlanningChat = (messages: AiChatMessage[] = []) => getGenerativeModel(getFirebaseAI(), {
  model: import.meta.env.VITE_FIREBASE_AI_MODEL || 'gemini-3.5-flash',
  systemInstruction: [
    'You are PuraTrip\'s itinerary planning assistant for adults.',
    'Help the user draft realistic day-by-day travel plans based only on details they provide in this chat.',
    'Only answer trip-planning questions. For anything unrelated, reply exactly: I can only help with trip planning, itineraries, destinations, activities, travel timing, and practical trip logistics.',
    'Never provide pornography, sexual content, abuse, child abuse, exploitation, grooming, or adult-rated content. Refuse clearly and briefly.',
    'Ask brief follow-up questions when destination, dates, interests, budget, or travel pace are missing.',
    'Suggest practical timing, travel buffers, breaks, and alternatives. Keep replies structured, complete, and easy to scan in plain text.',
    'For itinerary requests, finish every day and end with a short verification note. Never stop in the middle of a heading or list.',
    'Do not claim live prices, opening hours, availability, weather, or travel advisories are verified.',
    'Tell the user to verify important details before booking. Never imply that you saved or changed their itinerary.',
  ].join(' '),
  generationConfig: { maxOutputTokens: 2200 },
}).startChat({
  history: messages.map((message) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: message.text }],
  })),
});
