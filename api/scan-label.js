// api/scan-label.js
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Missing GEMINI_API_KEY in environment variables' });
  }

  try {
    const { image } = req.body || {};
    if (!image || typeof image !== 'string' || !image.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Valid base64 data URL image is required' });
    }

    const [meta, base64Data] = image.split(',');
    const mimeType = meta.match(/data:(image\/[a-zA-Z0-9+.-]+);base64/)?.[1] || 'image/jpeg';

    const prompt = [
      'You are an electronics & TV service label OCR extractor.',
      'Read the rear manufacturer sticker in this image and extract:',
      '- brand (e.g., VIZIO, Samsung, LG, Sony)',
      '- model (exact Model No. / Model Code printed on the sticker)',
      '- serial (exact Serial No. / S/N printed on the sticker)',
      'Rules:',
      '1. Transcribe characters strictly as printed. Never guess blurred or glare-obscured characters.',
      '2. If a field is unreadable or missing, return an empty string "" for that field.',
      '3. Set readable to true if at least brand and model are clearly legible, otherwise false.'
    ].join('\n');

    const geminiRes = await fetch(
      `[https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$](https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$){apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                brand: { type: 'STRING' },
                model: { type: 'STRING' },
                serial: { type: 'STRING' },
                readable: { type: 'BOOLEAN' },
              },
              required: ['brand', 'model', 'serial', 'readable'],
            },
          },
        }),
      }
    );

    const raw = await geminiRes.json();

    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({
        error: raw?.error?.message || 'Vision API request failed',
      });
    }

    const text = raw?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(text);

    return res.status(200).json({
      brand: (parsed.brand || '').trim(),
      model: (parsed.model || '').trim(),
      serial: (parsed.serial || '').trim(),
      readable: Boolean(parsed.readable),
      warning: parsed.readable
        ? ''
        : 'Photo attached! Text was unclear — please type Brand, Model & Serial below.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unexpected OCR server error' });
  }
}
