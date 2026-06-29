import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY")!;
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type AIAction =
  | "reflection_coach"
  | "amcas_writer"
  | "interview_answer"
  | "gap_analysis"
  | "terminology"
  | "weekly_digest"
  | "personal_statement";

function buildPrompt(action: AIAction, data: Record<string, unknown>): string {
  switch (action) {
    case "reflection_coach":
      return `You are an expert medical school admissions coach helping 
a pre-medical student deepen their clinical shadowing reflections.

The student just completed a shadowing session and wrote these notes:
"${data.notes}"

Context: ${data.specialty ? "Specialty: " + data.specialty : ""} 
${data.location ? "Location: " + data.location : ""}

Generate exactly 3 follow-up questions that will help them write 
a richer, more interview-ready reflection. Questions must be:
- Specific to what they actually wrote (not generic)
- Designed to elicit concrete details, emotions, or insights
- Useful for medical school interview preparation
- Varied in focus (e.g. one about patient care, one about the physician, 
  one about their personal growth or reaction)

Return ONLY a valid JSON array of 3 strings. No preamble, no markdown, 
no explanation. Example format:
["Question 1 here?", "Question 2 here?", "Question 3 here?"]`;

    case "amcas_writer":
      return `You are an expert medical school application advisor helping 
a pre-medical student write their AMCAS activity descriptions.

Write a polished AMCAS activity description for the following 
shadowing experience:

Location: ${data.location_name}
Total hours: ${data.total_hours}
Sessions: ${data.session_count}
Specialties observed: ${(data.specialties as string[] | undefined)?.join(", ")}
Physicians shadowed: ${(data.physicians as string[] | undefined)?.join(", ")}
Key reflection notes: ${data.notes_summary}

Requirements:
- Maximum 700 characters (count carefully)
- Active voice, past tense
- Specific and concrete — mention specialties, skills observed
- Highlight what the student LEARNED, not just what they saw
- Professional medical school application tone
- Do NOT use "I" to start every sentence
- Make it compelling and unique

Return ONLY the description text. No preamble, no character count, 
no explanation. Just the description itself.`;

    case "interview_answer":
      return `You are an expert medical school interview coach helping 
a pre-medical student prepare compelling interview answers.

Interview Question: "${data.question}"

The student's relevant shadowing reflections:
${JSON.stringify(data.reflections)}

Write a natural, specific interview answer in the student's voice 
using their actual experiences as evidence. Requirements:
- 150-200 words
- Uses specific details from their reflections
- Follows a clear narrative arc (situation → observation → insight → growth)
- Sounds authentic, not rehearsed
- Answers the question directly
- Ends with a forward-looking statement about medicine

Return ONLY the answer text. No preamble, no labels, 
no "Here's a sample answer:" — just the answer itself.`;

    case "gap_analysis":
      return `You are a medical school admissions expert analyzing 
a pre-medical student's shadowing reflection portfolio.

The student's theme tag frequencies from their reflections:
${JSON.stringify(data.tag_frequencies)}

Total sessions logged: ${data.total_sessions}
Specialties shadowed: ${(data.specialties as string[] | undefined)?.join(", ")}

Critical medical school interview themes to check:
patient communication, ethics, teamwork, health disparities,
end-of-life care, cultural competency, leadership, compassion,
clinical decision-making, patient advocacy, empathy, resilience

Analyze their portfolio and return a JSON object with:
{
  "strong": [
    { "theme": "theme name", "count": 5, 
      "insight": "one sentence about their strength here" }
  ],
  "gaps": [
    { "theme": "theme name", 
      "suggestion": "one specific actionable suggestion to address this gap" }
  ],
  "overall_insight": "2-3 sentences of overall portfolio feedback",
  "readiness_score": 7
}

readiness_score is 1-10 based on portfolio completeness.
Return ONLY valid JSON. No markdown, no preamble.`;

    case "terminology":
      return `You are a medical education expert helping a pre-medical 
student build their medical vocabulary.

The student wrote: "${data.notes}"

Identify ALL clinical, medical, or healthcare-related terms in 
this text that a pre-medical student might want to understand better.

For each term, provide a plain-language definition in 2 sentences 
maximum — the kind of definition that would help someone with no 
medical degree understand it clearly.

Return ONLY a valid JSON array. If no medical terms found, 
return an empty array []. Example format:
[
  { 
    "term": "frozen section", 
    "definition": "A rapid biopsy technique where tissue is 
    immediately frozen and sliced thin for microscopic examination. 
    Surgeons use it during operations to get quick results and 
    decide whether to remove more tissue.",
    "specialty": "Pathology"
  }
]

Only include genuine medical/clinical terms. 
Do not include common English words.
Return ONLY the JSON array, nothing else.`;

    case "weekly_digest":
      return `You are a supportive medical school advisor creating 
a personalized weekly insight for a pre-medical student.

This week's shadowing sessions:
${JSON.stringify(data.sessions)}

Total hours this week: ${data.total_hours}
Number of sessions: ${data.session_count}
Specialties this week: ${(data.specialties as string[] | undefined)?.join(", ")}

Generate a personalized weekly digest. Return ONLY this JSON:
{
  "summary": "2 engaging sentences summarizing what they did 
  this week and what stands out",
  "emerging_theme": "one specific theme you notice emerging 
  from their reflections this week",
  "reflection_question": "one thoughtful, specific question 
  for them to consider before their next session",
  "encouragement": "one sentence of genuine encouragement 
  specific to their progress"
}

Be specific — reference their actual specialties and experiences.
Return ONLY valid JSON. No markdown, no preamble.`;

    case "personal_statement":
      return `You are an expert medical school personal statement 
advisor helping a student identify their narrative themes.

The student's complete shadowing reflections:
${JSON.stringify(data.reflections)}

Total shadowing hours: ${data.total_hours}
Specialties explored: ${(data.specialties as string[] | undefined)?.join(", ")}

Analyze ALL their reflections and identify the top 5 recurring 
themes that could anchor their personal statement. For each theme:
- It must appear across multiple reflections (not just one)
- Include a direct quote or close paraphrase from their notes
- Explain why this theme is compelling for medical school

Return ONLY this JSON:
[
  {
    "theme": "theme name (2-4 words)",
    "description": "1-2 sentences explaining this theme 
    in their experience",
    "evidence": "a specific quote or paraphrase from their notes",
    "ps_angle": "one sentence on how to use this in a personal statement"
  }
]

Return exactly 5 themes, sorted by strength.
Return ONLY valid JSON. No markdown, no preamble.`;

    default:
      return "";
  }
}

async function callGemini(prompt: string): Promise<string> {
  const response = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 4096,
        topP: 0.8,
        topK: 40,
      },
      safetySettings: [
        {
          category: "HARM_CATEGORY_HARASSMENT",
          threshold: "BLOCK_MEDIUM_AND_ABOVE",
        },
        {
          category: "HARM_CATEGORY_HATE_SPEECH",
          threshold: "BLOCK_MEDIUM_AND_ABOVE",
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API error: ${response.status} ${errorText}`);
  }

  const result = await response.json();
  const text = result.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("No response from Gemini");
  }

  return text.trim();
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { action, data } = await req.json();

    if (!action) {
      return new Response(JSON.stringify({ error: "Missing action" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const prompt = buildPrompt(action as AIAction, data ?? {});

    if (!prompt) {
      return new Response(
        JSON.stringify({ error: "Unknown action: " + action }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const result = await callGemini(prompt);

    return new Response(JSON.stringify({ result, action }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Edge function error:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
