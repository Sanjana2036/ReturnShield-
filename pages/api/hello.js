import Anthropic from '@anthropic-ai/sdk';
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { productName, batchNo, mrp, returnReason, checkSummary, photoBase64 } = req.body;
  const prompt = `You are a pharmacy return inspector AI for an Indian OTC pharmacy. Classify this returned product.
Product: ${productName}
Batch: ${batchNo || 'not provided'}
MRP: ₹${mrp || 'not specified'}
Inspection: ${checkSummary}
Customer reason: ${returnReason || 'not provided'}
Rules: Resellable = all checks pass. Quarantine = mixed/uncertain. Discard = seal broken OR expired OR severely damaged.
Respond ONLY with valid JSON, no markdown: {"status":"Resellable"|"Quarantine"|"Discard","reason":"one sentence","loss":number_or_null}
loss = INR loss if Discard, null otherwise.`;
  try {
    let messages;
    if (photoBase64) {
      const base64Data = photoBase64.split(',')[1];
      const mediaType = photoBase64.split(';')[0].split(':')[1];
      messages = [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mediaType, data: base64Data } }, { type: 'text', text: prompt + '\n\nAlso examine the image for damage, seal condition, tampering.' }] }];
    } else {
      messages = [{ role: 'user', content: prompt }];
    }
    const response = await client.messages.create({ model: 'claude-sonnet-4-20250514', max_tokens: 300, messages });
    const text = response.content.map(b => b.text || '').join('');
    const clean = text.replace(/```json|```/g, '').trim();
    return res.status(200).json(JSON.parse(clean));
  } catch (err) {
    console.error(err);
    return res.status(200).json({ status: 'Quarantine', reason: 'AI unavailable. Manual pharmacist review required.', loss: null });
  }
}