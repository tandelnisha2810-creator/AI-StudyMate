import Groq from "groq-sdk";

// ==========================================
// GROQ CLIENT
// ==========================================

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

// ==========================================
// GENERATE AI NOTES
// ==========================================

export const generateAINote = async ({
  category,
  language,
  topic,
}) => {
  // ========================================
  // VALIDATION
  // ========================================

  if (!category) {
    throw new Error(
      "Category is required."
    );
  }

  if (!language) {
    throw new Error(
      "Language is required."
    );
  }

  if (!topic) {
    throw new Error(
      "Topic is required."
    );
  }

  // ========================================
  // AI PROMPT
  // ========================================

  const prompt = `
You are an expert academic notes generator
for MCA and undergraduate students.

Generate complete, accurate and
easy-to-understand study notes.

Student Input:

Category: ${category}
Language: ${language}
Topic: ${topic}

IMPORTANT INSTRUCTIONS:

1. Generate notes only about the requested topic.
2. Do not invent facts.
3. Keep the explanation student-friendly.
4. Explain difficult concepts in simple language.
5. If the topic is programming related, include:
   - Definition
   - Why it is used
   - Syntax
   - Code examples
   - Code explanation
   - Output where applicable
   - Real-life example
6. If the topic is theoretical, include:
   - Definition
   - Explanation
   - Types
   - Features
   - Advantages
   - Disadvantages
   - Examples
7. Include important exam points.
8. Include interview points where useful.
9. Include a short revision section.
10. Use the requested language: ${language}.
11. Do not discuss unrelated topics.
12. Make the notes detailed enough for study.

Return ONLY valid JSON.

Required JSON format:

{
  "title": "Short topic title",
  "content": "Markdown formatted complete notes",
  "tags": [
    "tag1",
    "tag2",
    "tag3"
  ]
}

The content should contain headings,
bullet points, tables where useful,
examples and code blocks where required.
`;

  // ========================================
  // GROQ REQUEST
  // ========================================

  const completion =
    await groq.chat.completions.create({
      model:
        "openai/gpt-oss-120b",

      temperature: 0.4,

      max_completion_tokens: 3000,

      messages: [
        {
          role: "system",
          content:
            "You are an expert academic notes generator. Always return valid JSON.",
        },

        {
          role: "user",
          content: prompt,
        },
      ],
    });

  // ========================================
  // GET RESPONSE
  // ========================================

  const rawContent =
    completion?.choices?.[0]?.message
      ?.content?.trim();

  if (!rawContent) {
    throw new Error(
      "AI returned an empty response."
    );
  }

  // ========================================
  // REMOVE CODE FENCE
  // ========================================

  const cleanedContent =
    rawContent
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

  // ========================================
  // PARSE JSON
  // ========================================

  let parsed;

  try {
    parsed = JSON.parse(cleanedContent);
  } catch (error) {
    console.error(
      "AI JSON Parse Error:",
      error.message
    );

    console.error(
      "AI Raw Response:",
      rawContent
    );

    throw new Error(
      "AI returned an invalid notes format."
    );
  }

  // ========================================
  // VALIDATE RESPONSE
  // ========================================

  if (!parsed.title) {
    throw new Error(
      "AI did not return a note title."
    );
  }

  if (!parsed.content) {
    throw new Error(
      "AI did not return note content."
    );
  }

  // ========================================
  // TAGS
  // ========================================

  const tags = Array.isArray(parsed.tags)
    ? parsed.tags
        .filter(
          (tag) =>
            typeof tag === "string" &&
            tag.trim()
        )
        .slice(0, 10)
        .map((tag) => tag.trim())
    : [];

  // ========================================
  // RETURN
  // ========================================

  return {
    title: parsed.title.trim(),

    content: parsed.content.trim(),

    tags,
  };
};