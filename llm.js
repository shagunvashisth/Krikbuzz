// LLM ko ek call. Key na ho ya error aaye to null, taaki app kabhi na ruke.
export async function askLLM(system, user, timeoutMs = 4000) {
  const { LLM_API_KEY, LLM_MODEL, LLM_URL = "https://api.groq.com/openai/v1/chat/completions" } = process.env;
  if (!LLM_API_KEY || !LLM_MODEL) return null;
  try {
    const r = await fetch(LLM_URL, {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Authorization: `Bearer ${LLM_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: LLM_MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!r.ok) {
      console.error("LLM error:", r.status);
      return null;
    }
    const data = await r.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch (e) {
    console.error("LLM failed:", e.message);
    return null;
  }
}
