const MODELOS = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];

function resposta(status, corpo) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function textoCampo(valor, limite) {
  return String(valor || "").replace(/\s+/g, " ").trim().slice(0, limite);
}

function montarPedido(dados) {
  const linhas = [
    ["Relator", dados.nome],
    ["Matrícula", dados.matricula],
    ["Cargo", dados.cargo],
    ["Data", dados.data],
    ["Protocolo", dados.protocolo],
    ["Setor destinatário", dados.setor],
    ["Unidade", dados.unidade],
    ["Natureza", dados.natureza],
    ["Local", dados.local],
    ["Linha", dados.linha],
    ["Horário da ocorrência", dados.horaInicio],
    ["Horário da normalização", dados.horaFim],
    ["Prefixo", dados.prefixo],
    ["Descrição", dados.relato],
    ["Atraso em minutos", dados.atraso],
    ["Interrupção da circulação", dados.interrupcao],
    ["Providências", dados.providencias],
    ["Observações", dados.observacoes],
    ["Assunto informado", dados.assunto],
    ["Imagens anexadas", Array.isArray(dados.evidencias) ? dados.evidencias.filter(Boolean).join(", ") : ""],
  ];
  return linhas
    .map(([rotulo, valor]) => [rotulo, textoCampo(valor, 4000)])
    .filter(([, valor]) => valor)
    .map(([rotulo, valor]) => `${rotulo}: ${valor}`)
    .join("\n");
}

function extrairJson(bruto) {
  const limpo = String(bruto || "").trim().replace(/^```json\s*|```$/g, "").trim();
  const inicio = limpo.indexOf("{");
  const fim = limpo.lastIndexOf("}");
  if (inicio < 0 || fim <= inicio) return null;
  try {
    return JSON.parse(limpo.slice(inicio, fim + 1));
  } catch {
    return null;
  }
}

function normalizar(resultado) {
  if (!resultado || typeof resultado !== "object") return null;
  const paragrafos = (Array.isArray(resultado.paragrafos) ? resultado.paragrafos : [])
    .map((item) => textoCampo(item, 2000))
    .filter((item) => item.length >= 12);
  if (!paragrafos.length) return null;
  return {
    assunto: textoCampo(resultado.assunto, 240),
    paragrafos,
  };
}

async function chamarModelo(modelo, pedido, chave) {
  const respostaModelo = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": chave,
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [{
            text: `Escreva o corpo de um Relatório de Ocorrências da CBTU, Segurança Operacional, em português formal.
Use somente os fatos abaixo. Não invente nome, horário, local, providência ou consequência.
Corrija a redação e transforme anotações soltas em parágrafos corridos.
Se houver imagens anexadas, termine dizendo que as evidências seguem em anexo.
Responda apenas com JSON neste formato: {"assunto":"","paragrafos":["..."]}
O assunto deve ser curto e em maiúsculas.

${pedido}`,
          }],
        }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    },
  );
  if (!respostaModelo.ok) return { erro: respostaModelo.status };
  const dados = await respostaModelo.json();
  const texto = dados?.candidates?.[0]?.content?.parts?.map((parte) => parte.text || "").join("\n") || "";
  return { texto };
}

export default async (request) => {
  if (request.method !== "POST") return resposta(405, { ok: false });
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) return resposta(503, { ok: false });

  let dados;
  try {
    dados = await request.json();
  } catch {
    return resposta(400, { ok: false });
  }

  const pedido = montarPedido(dados);
  if (pedido.length < 8) return resposta(422, { ok: false, motivo: "vazio" });

  for (const modelo of MODELOS) {
    try {
      const resultado = await chamarModelo(modelo, pedido, chave);
      if (resultado.erro === 404) continue;
      if (resultado.erro) return resposta(503, { ok: false });
      const relatorio = normalizar(extrairJson(resultado.texto));
      if (!relatorio) return resposta(503, { ok: false });
      return resposta(200, { ok: true, ...relatorio });
    } catch {
      return resposta(503, { ok: false });
    }
  }

  return resposta(503, { ok: false });
};
