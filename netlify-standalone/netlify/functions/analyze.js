const https = require('https');

const CATEGORIES = [
  'fashion','skincare_beauty','food_beverage','electronics','kids_toys',
  'health_wellness','finance','general_ecommerce','travel','home_furniture',
  'lifestyle_gifting','pets','sports_fitness'
];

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

async function fetchWebsite(url) {
  return new Promise((resolve) => {
    const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`;
    https.get(proxyUrl, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed.contents || '');
        } catch(e) { resolve(''); }
      });
    }).on('error', () => resolve(''));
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
    const { url } = JSON.parse(event.body);
    if (!url) throw new Error('URL is required');

    // Fetch website HTML
    const html = await fetchWebsite(url);

    // Clean HTML
    const snippet = html
      .slice(0, 10000)
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 5000);

    const domain = new URL(url.startsWith('http') ? url : 'https://' + url).hostname.replace('www.', '');

    const response = await callAnthropic({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `You are a brand analyst for Indian D2C websites. Analyze this website and return ONLY valid JSON.

URL: ${url}
Domain: ${domain}
Page content: ${snippet}

Classify into ONE of: ${CATEGORIES.join(', ')}

Return ONLY this JSON structure (no markdown, no explanation):
{
  "brand": {
    "name": "Brand display name",
    "domain": "${domain}",
    "colors": {
      "primary": "#hexcolor (dominant brand color from CSS/design)",
      "secondary": "#hexcolor",
      "text": "#111111"
    },
    "logo": "absolute logo image URL if found, else empty string",
    "tagline": "brand tagline or short description"
  },
  "category": "one_of_the_13_categories",
  "confidence": 85,
  "websiteDescription": "1-2 sentence description of what this brand sells"
}`
      }]
    });

   if (response.status !== 200) {
console.error('Anthropic Error:', JSON.stringify(response.body, null, 2));

throw new Error(
response.body?.error?.message ||
JSON.stringify(response.body) ||
'Claude API error'
);
}

const text = response.body.content?.[0]?.text || '';

console.log('Claude Raw Response:', text);

const clean = text
.replace(/`json/g, '')
  .replace(/`/g, '')
.trim();

let result;

try {
console.log('========================');
console.log('RAW TEXT FROM CLAUDE');
console.log(text);
console.log('========================');

console.log('========================');
console.log('CLEAN TEXT');
console.log(clean);
console.log('========================');

result = JSON.parse(clean);
} catch (e) {
console.error('JSON Parse Error:', e);
console.error('Raw Claude Response:', text);

result = {
brand: {
name: domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1),
domain,
colors: {
primary: '#6c63ff',
secondary: '#ffffff',
text: '#111111'
},
logo: '',
tagline: ''
},
category: 'general_ecommerce',
confidence: 50,
websiteDescription: 'Indian e-commerce website'
};
}

return {
statusCode: 200,
headers,
body: JSON.stringify(result)
};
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
