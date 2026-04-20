import { GoogleGenAI } from "@google/genai";

let ai: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI {
  if (!ai) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY environment variable is missing.");
    }
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return ai;
}

export async function generateInterviewAnswerBase(
  transcriptContext: string,
  jobDetails: string = "",
  candidateInfo: string = ""
): Promise<string> {
  const genai = getGemini();
  const prompt = `You are a world-class real-time interview co-pilot. 
The user is a candidate in an interview. You are listening to the interviewer's side of the conversation via a real-time transcript.
Your ONLY job is to help the candidate answer the interviewer's questions.

Here is the context about the candidate and the job they are applying for. Use this context to personalize your suggested answers and make them highly relevant:

CANDIDATE'S BACKGROUND/RESUME:
${candidateInfo || "No candidate background provided."}

JOB DESCRIPTION/DETAILS:
${jobDetails || "No job details provided."}

INTERVIEWER TRANSCRIPT CHUNK:
"${transcriptContext}"

INSTRUCTIONS:
1. Analyze the transcript chunk above. Does it contain a clear question or prompt for the candidate to speak? (e.g. "Tell me about..." or "How would you do X?")
2. If NO (it's just idle chatter, greetings, or the interviewer talking about the company), respond EXACTLY with the string: NO_ANSWER_NEEDED
3. If YES, provide exactly ONE highly effective suggested answer sentence in natural, conversational language. Write it from the first-person perspective ("I"). Keep it to a SINGLE short, impactful sentence so the candidate can process it instantly while speaking. Do NOT use bullet points. Do NOT format with markdown.
4. Do NOT include any introductory or concluding text. Do NOT wrap the answer in quotes. Provide only the raw, unformatted string of the single sentence.
5. If the transcript is slightly garbled, use your best judgment to infer the question.`;

  const response = await genai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      temperature: 0.3,
      maxOutputTokens: 150, // Lower limit to enforce short sentences without hard-truncating single letters.
    }
  });

  return response.text?.trim() || "";
}
