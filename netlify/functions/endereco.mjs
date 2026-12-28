function resposta(status, corpo) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function coordenada(valor, limite) {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || Math.abs(numero) > limite) return null;
  return numero;
}

export default async (pedido) => {
  const url = new URL(pedido.url);
  const lat = coordenada(url.searchParams.get("lat"), 90);
  const lng = coordenada(url.searchParams.get("lng"), 180);
  if (lat === null || lng === null) return resposta(400, { ok: false });

  const destino = new URL("https://nominatim.openstreetmap.org/reverse");
  destino.searchParams.set("format", "jsonv2");
  destino.searchParams.set("lat", String(lat));
  destino.searchParams.set("lon", String(lng));
  destino.searchParams.set("accept-language", "pt-BR");

  try {
    const busca = await fetch(destino, {
      headers: {
        "User-Agent": "RDO-CBTU/1.0 (https://rdoaso.netlify.app)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });
    const corpo = await busca.json().catch(() => null);
    const endereco = String(corpo?.display_name || "").trim();
    if (!busca.ok || !endereco) return resposta(502, { ok: false });
    return resposta(200, { ok: true, endereco });
  } catch {
    return resposta(502, { ok: false });
  }
};
