const https = require('https');

function callAnthropic(body) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY environment variable is not set. Please add it in Netlify Site Settings → Environment Variables, then redeploy.');
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request({
      hostname: 'api.anthropic.com',
      path: '/v1/messages',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Length': Buffer.byteLength(data)
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(body) }); }
        catch(e) { reject(new Error('Failed to parse response')); }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const { brand, category } = JSON.parse(event.body);

    const response = await callAnthropic({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      messages: [{
        role: 'user',
        content: `Generate DPDP Act 2023 consent widget copy for ${brand.name}, an Indian ${category} brand.

Return ONLY valid JSON (no markdown):
{
  "en": {"title": "We value your privacy", "body": "We use cookies and process your personal data in compliance with India's Digital Personal Data Protection Act 2023 to give you the best experience.", "allowAll": "Accept All", "onlyNecessary": "Only Necessary", "customise": "Customise", "poweredBy": "Protected under DPDP Act 2023"},
  "hi": {"title": "...", "body": "...", "allowAll": "...", "onlyNecessary": "...", "customise": "...", "poweredBy": "..."},
}

Languages: en=English, hi=Hindi, bn=Bengali, te=Telugu, mr=Marathi, ta=Tamil, gu=Gujarati, kn=Kannada, ml=Malayalam, pa=Punjabi, or=Odia.
Make the body copy feel warm, trustworthy and specific to ${category}. Keep each body under 25 words in native script.`
      }]
    });

    if (response.status !== 200) {
      throw new Error(response.body?.error?.message || 'Claude API error');
    }

    const text = response.body.content?.[0]?.text || '';

console.log('GENERATE RAW RESPONSE START');
console.log(text);
console.log('GENERATE RAW RESPONSE END');

const clean = text
  .replace(/```json/g, '')
  .replace(/```/g, '')
  .trim();

let translations;

try {
translations = JSON.parse(clean);
} catch (e) {
console.error('Translation JSON Parse Error:', e);
console.error('Raw Claude Response:', text);
console.error('Cleaned Response:', clean);

translations = {
en: {
title: "We value your privacy",
body: `We use data to give you the best experience on ${brand.name}, in compliance with India's DPDP Act 2023.`,
allowAll: "Accept All",
onlyNecessary: "Only Necessary",
customise: "Customise",
poweredBy: "Protected under DPDP Act 2023"
}
};
}
return { statusCode: 200, headers, body: JSON.stringify({ translations }) };
} catch (e) {
  return {
    statusCode: 500,
    headers,
    body: JSON.stringify({
      error: e.message
    })
  };
}
};