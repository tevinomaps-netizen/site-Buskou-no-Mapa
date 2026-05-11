// ═══════════════════════════════════════════════════════════════
//  Buskou Pro — Netlify Function: claude-proxy.js  (v2)
//
//  Proxy universal para a API da Anthropic.
//  Suporta dois modos:
//
//  MODO A — Chamada direta (Instagram, dicas, ataque, etc.)
//    Body: { model, max_tokens, messages, stream? }
//
//  MODO B — Gerador de Anúncios
//    Body: { objetivo, orcamento, segmento, regiao, ... }
//
//  A chave ANTHROPIC_API_KEY fica 100% no servidor.
// ═══════════════════════════════════════════════════════════════

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL  = 'claude-sonnet-4-20250514';

exports.handler = async function (event, context) {

  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders(), body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return respond(405, { error: 'Method Not Allowed' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || !apiKey.startsWith('sk-')) {
    return respond(500, {
      error: 'ANTHROPIC_API_KEY nao configurada nas variaveis de ambiente do Netlify.',
    });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return respond(400, { error: 'Body invalido (JSON esperado).' });
  }

  let anthropicBody;

  if (body.messages) {
    // MODO A: passa o payload como veio
    anthropicBody = {
      model:      body.model      || DEFAULT_MODEL,
      max_tokens: body.max_tokens || 1024,
      messages:   body.messages,
    };
    if (body.system) anthropicBody.system = body.system;
    if (body.tools)  anthropicBody.tools  = body.tools;
    // Note: streaming disabled in Netlify Functions, fallback gracefully
  } else {
    // MODO B: gerador de anuncios
    const {
      objetivo = 'Gerar vendas diretas',
      orcamento = '200',
      segmento = 'Negocio local',
      regiao = 'Natal, RN',
      informacoesAdicionais = 'Nenhuma',
      imageBase64,
      imageMime,
    } = body;

    const promptText = `Voce e um especialista em marketing digital para PMEs do Brasil, com profundo conhecimento do mercado de ${regiao}.

Gere uma estrategia completa de anuncios para:
- Segmento: ${segmento}
- Objetivo: ${objetivo}
- Orcamento mensal: R$ ${orcamento}
- Regiao: ${regiao}
- Informacoes adicionais: ${informacoesAdicionais}

Responda APENAS com JSON valido, sem texto extra, sem markdown:
{
  "score": <0-100>,
  "classificacao": "<Alto Potencial|Bom Potencial|Potencial Moderado>",
  "taxaAceitacao": "<ex: 72%>",
  "roi": "<ex: 4.1x>",
  "cpc": "<ex: R$0,65>",
  "estrategia": "<3-4 paragrafos>",
  "plataformas": [
    {"plataforma":"Instagram Ads","valor":<n>,"pct":<0-100>},
    {"plataforma":"Google Ads","valor":<n>,"pct":<0-100>},
    {"plataforma":"WhatsApp/Meta","valor":<n>,"pct":<0-100>},
    {"plataforma":"TikTok Ads","valor":<n>,"pct":<0-100>},
    {"plataforma":"Reserva/Teste A/B","valor":<n>,"pct":<0-100>}
  ],
  "alertas":[{"tipo":"good|warn|bad","icone":"<emoji>","texto":"..."}],
  "dicas":[
    {"icone":"<emoji>","titulo":"...","texto":"..."},
    {"icone":"<emoji>","titulo":"...","texto":"..."},
    {"icone":"<emoji>","titulo":"...","texto":"..."},
    {"icone":"<emoji>","titulo":"...","texto":"..."}
  ]
}`;

    const userContent = (imageBase64 && imageMime)
      ? [
          { type: 'image', source: { type: 'base64', media_type: imageMime, data: imageBase64 } },
          { type: 'text', text: promptText },
        ]
      : promptText;

    anthropicBody = {
      model:      DEFAULT_MODEL,
      max_tokens: 2800,
      messages:   [{ role: 'user', content: userContent }],
    };
  }

  let anthropicResp;
  try {
    anthropicResp = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'Content-Type':      'application/json',
        'anthropic-version': '2023-06-01',
        'x-api-key':         apiKey,
      },
      body: JSON.stringify(anthropicBody),
    });
  } catch (networkErr) {
    return respond(502, { error: 'Erro de rede: ' + networkErr.message });
  }

  const responseBody = await anthropicResp.text();
  return {
    statusCode: anthropicResp.status,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
    body: responseBody,
  };
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin':  '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function respond(statusCode, obj) {
  return {
    statusCode,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(obj),
  };
}
