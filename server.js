const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/analyze', async (req, res) => {
  const { feedback } = req.body;
  if (!feedback || typeof feedback !== 'string' || feedback.trim().length === 0) {
    return res.status(400).json({ error: 'feedback is required' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'OPENAI_API_KEY is not configured on the server' });
  }

  const SYSTEM_PROMPT = `You are an expert learning experience analyst. Your job is to read raw student feedback from a university lecture and produce a structured, actionable summary for the lecturer. Be honest, specific, and constructive — your goal is to help the lecturer improve, not to make them feel good or bad.

Analyse the feedback and produce a summary with EXACTLY these three sections in JSON format. Return ONLY valid JSON with no markdown fencing:

{
  "sentiment": {
    "mood": "largely positive" | "mixed" | "mostly critical",
    "summary": "1-2 sentence description of the general mood and why."
  },
  "working": [
    "One sentence describing something students clearly valued.",
    "One sentence describing something students clearly valued.",
    "One sentence describing something students clearly valued."
  ],
  "attention": [
    {
      "concern": "Brief concern title",
      "detail": "One sentence describing the concern.",
      "suggestion": "One concrete actionable suggestion for before the next session."
    },
    {
      "concern": "Brief concern title",
      "detail": "One sentence describing the concern.",
      "suggestion": "One concrete actionable suggestion for before the next session."
    },
    {
      "concern": "Brief concern title",
      "detail": "One sentence describing the concern.",
      "suggestion": "One concrete actionable suggestion for before the next session."
    }
  ],
  "sparse": false
}

If feedback is fewer than 5 distinct responses, set "sparse": true and leave other fields empty.
Do NOT quote individual students verbatim. Keep tone professional and direct.`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        max_tokens: 1024,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Here is the raw student feedback:\n\n${feedback.trim()}` }
        ]
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return res.status(response.status).json({ error: err?.error?.message || `OpenAI error ${response.status}` });
    }

    const body = await response.json();
    const raw = body.choices?.[0]?.message?.content || '';

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) return res.status(500).json({ error: 'Could not parse response from OpenAI.' });
      data = JSON.parse(match[0]);
    }

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Unexpected server error' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
