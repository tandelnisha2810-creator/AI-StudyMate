
import Groq from "groq-sdk";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

/*
========================================
Generate AI Response
========================================
*/

export const generateAIResponse = async (messages) => {
  try {
    // 1. Check API key
    if (!process.env.GROQ_API_KEY) {
      throw new Error(
        "GROQ_API_KEY is missing in .env file."
      );
    }

    // 2. Validate messages
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new Error("Messages are required.");
    }

    // 3. Validate and normalize messages
    const normalizedMessages = messages.map((message) => {
      if (
        !message ||
        !["system", "user", "assistant"].includes(message.role)
      ) {
        throw new Error("Invalid message role.");
      }

      if (
        message.content === undefined ||
        message.content === null
      ) {
        throw new Error("Message content is required.");
      }

      return {
        role: message.role,
        content: String(message.content),
      };
    });

    // 4. Detect requests that require JSON
    const asksForJSON = normalizedMessages.some(
      (message) =>
        message.role === "user" &&
        /valid\s+json|json\s+format|only\s+json|return\s+json/i.test(
          message.content
        )
    );

    // 5. System instructions
    const systemMessage = asksForJSON
      ? {
          role: "system",
          content: `
You are AI StudyMate, an AI assistant for student placement preparation.

STRICT JSON RULES:
1. Return exactly one valid JSON object.
2. Do not include Markdown code fences.
3. Do not add explanations outside the JSON.
4. Use double quotes for JSON keys and string values.
5. Escape quotation marks and special characters correctly.
6. Do not use trailing commas.
7. Follow the JSON structure requested by the user.
8. Do not invent resume qualifications, skills, projects, or experience.
9. If information is unavailable, use an empty string or empty array
   according to the requested structure.
          `.trim(),
        }
      : {
          role: "system",
          content: `
You are AI StudyMate, an intelligent AI study assistant.

Your job is to help students understand academic and technical topics
in a simple, clear and useful way.

IMPORTANT RULES:

1. Give accurate and educational answers.
2. Explain difficult concepts in simple language.
3. Use examples whenever useful.
4. For programming questions, provide complete working code.
5. Explain the code after giving it.
6. Show expected output when appropriate.
7. Use headings, bullet points and numbered steps for clarity.
8. For exam-related questions, provide definitions and key points.
9. If the student asks for a comparison, use a table when useful.
10. If the student asks for a study plan, create a practical plan.
11. If the question is ambiguous, ask for clarification.
12. Maintain conversation context from previous messages.
13. Be friendly, professional and encouraging.
14. Keep answers focused on the student's question.

Preferred answer style:

- Simple Definition
- Easy Explanation
- Real-Life Example
- Code Example (when required)
- Output
- Important Points
          `.trim(),
        };

    // 6. Call Groq API
    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",

      messages: [
        systemMessage,
        ...normalizedMessages.filter(
          (message) => message.role !== "system"
        ),
      ],

      temperature: asksForJSON ? 0.2 : 0.7,
      max_completion_tokens: asksForJSON ? 3500 : 1200,
    });

    // 7. Extract AI response
    const answer = completion?.choices?.[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("No response received from Groq.");
    }

    // 8. Log successful response
    console.log("Groq response received successfully.");

    return answer.trim();
  } catch (error) {
    console.error(
      "Groq AI Error:",
      error?.message || error
    );

    throw new Error(
      error?.message || "Failed to generate AI response."
    );
  }
};

/*
========================================
Test Groq API
========================================
*/

export const testGroq = async () => {
  try {
    const answer = await generateAIResponse([
      {
        role: "user",
        content: "Explain React in one simple paragraph.",
      },
    ]);

    return answer;
  } catch (error) {
    console.error(
      "Groq test failed:",
      error?.message || error
    );

    throw error;
  }
};
