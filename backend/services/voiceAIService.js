import Groq from "groq-sdk";
import fs from "fs";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});


// ============================================================
// TRANSCRIBE AUDIO
// ============================================================

export const transcribeAudio = async (
  filePath,
  language = null
) => {
  try {
    console.log("Starting audio transcription...");

    const request = {
      file: fs.createReadStream(filePath),

      model: "whisper-large-v3-turbo",

      response_format: "json",

      temperature: 0,
    };

    if (language) {
      request.language = language;
    }

    const transcription =
      await groq.audio.transcriptions.create(request);

    const text =
      transcription?.text?.trim() || "";

    if (!text) {
      throw new Error(
        "No speech could be detected in the recording."
      );
    }

    console.log(
      "Audio transcription completed."
    );

    console.log(
      "Transcript length:",
      text.length
    );

    return text;

  } catch (error) {

    console.error(
      "Audio Transcription Error:",
      error.message
    );

    throw new Error(
      error.message ||
      "Failed to transcribe audio."
    );
  }
};


// ============================================================
// GENERATE AI ANSWER
// ============================================================

export const generateVoiceAnswer = async (
  transcript
) => {

  try {

    if (!transcript?.trim()) {
      throw new Error(
        "Transcript is empty."
      );
    }

    console.log(
      "Generating AI answer for voice input..."
    );

    const prompt = `
You are AI StudyMate, an intelligent study assistant for MCA students.

The student has spoken the following message:

"${transcript.slice(0, 20000)}"

Understand what the student is asking or saying.

If it is a question:
- Answer the question clearly.
- Explain in simple student-friendly language.
- Give examples when useful.
- Use headings and bullet points where helpful.
- Focus on MCA/exam/coding usefulness.

If it is a study topic:
- Explain the topic.
- Give definition.
- Give important points.
- Give a simple real-life or programming example when appropriate.

If it is a coding question:
- Explain the concept.
- Give correct code if required.
- Explain the code simply.

Do not invent facts.
Keep the answer useful and reasonably concise.

Return ONLY valid JSON:

{
  "answer": "complete answer here",
  "keyPoints": [
    "important point 1",
    "important point 2",
    "important point 3"
  ]
}
`;

    const response =
      await groq.chat.completions.create({

        model: "openai/gpt-oss-120b",

        messages: [
          {
            role: "system",
            content:
              "You are AI StudyMate, a helpful MCA study assistant.",
          },

          {
            role: "user",
            content: prompt,
          },
        ],

        temperature: 0.3,

        max_completion_tokens: 2000,
      });


    let content =
      response?.choices?.[0]?.message?.content ||
      "";


    content = content
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();


    let result;

    try {

      result = JSON.parse(content);

    } catch {

      result = {
        answer: content,
        keyPoints: [],
      };
    }


    return {

      answer:
        result?.answer ||
        content ||
        "I could not generate an answer.",

      keyPoints:
        Array.isArray(result?.keyPoints)
          ? result.keyPoints
          : [],
    };


  } catch (error) {

    console.error(
      "Voice AI Answer Error:",
      error.message
    );

    throw new Error(
      error.message ||
      "Failed to generate AI answer."
    );
  }
};


// ============================================================
// GENERATE SUMMARY
// ============================================================

export const generateVoiceSummary = async (
  transcript
) => {

  try {

    if (!transcript?.trim()) {
      throw new Error(
        "Transcript is empty."
      );
    }

    const prompt = `
You are an AI study assistant for MCA students.

Analyze this voice-note transcript:

${transcript.slice(0, 50000)}

Create:
1. A simple student-friendly summary.
2. Important key points.

Do not invent information.

Return ONLY valid JSON:

{
  "summary": "short clear summary",
  "keyPoints": [
    "important point 1",
    "important point 2",
    "important point 3"
  ]
}
`;

    const response =
      await groq.chat.completions.create({

        model: "openai/gpt-oss-120b",

        messages: [
          {
            role: "system",
            content:
              "You are a helpful AI study assistant.",
          },

          {
            role: "user",
            content: prompt,
          },
        ],

        temperature: 0.3,

        max_completion_tokens: 1500,
      });


    let content =
      response?.choices?.[0]?.message?.content ||
      "";


    content = content
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();


    let result;

    try {

      result = JSON.parse(content);

    } catch {

      result = {
        summary: content,
        keyPoints: [],
      };
    }


    return {

      summary:
        result?.summary || "",

      keyPoints:
        Array.isArray(result?.keyPoints)
          ? result.keyPoints
          : [],
    };


  } catch (error) {

    console.error(
      "Voice Summary Error:",
      error.message
    );

    throw new Error(
      error.message ||
      "Failed to generate voice summary."
    );
  }
};