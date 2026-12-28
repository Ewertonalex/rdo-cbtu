const CHAVE_USUARIO = "cbtu-rdo-usuario";
const CHAVE_RASCUNHO = "cbtu-rdo-rascunho";

const $ = (id) => document.getElementById(id);

let usuario = null;
let assuntoTravado = false;
let gerado = false;
let silencioso = false;
let tituloOriginal = document.title;
let evidencias = [];
let textoIa = null;

const CAMPOS = [
  "cargo",
  "data",
  "protocolo",
  "setor",
  "unidade",
  "unidade-outra",
  "natureza",
  "natureza-outra",
  "local",
  "linha",
  "hora-inicio",
  "hora-fim",
  "prefixo",
  "relato",
  "atraso",
  "interrupcao",
  "providencias",
  "observacoes",
  "assunto",
];

function texto(id) {
  return $(id).value.trim();
}

function escapar(valor) {
  return String(valor).replace(/[&<>"']/g, (caractere) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[caractere]));
}

function maiusculas(valor) {
  return valor.toLocaleUpperCase("pt-BR");
}

function hojeISO() {
  const data = new Date();
  const dois = (numero) => String(numero).padStart(2, "0");
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
}

function dataValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
}

function formatarData(iso) {
  if (!dataValida(iso)) return "";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function valorUnidade() {
  const unidade = $("unidade").value;
  if (unidade === "outra") return texto("unidade-outra");
  return unidade;
}

function naturezaLivre() {
  const natureza = $("natureza").value;
  return natureza === "outra" || natureza === "outros";
}

function valorNatureza() {
  if (naturezaLivre()) return texto("natureza-outra");
  return $("natureza").value;
}

function sugerirAssunto() {
  const partes = [valorNatureza(), texto("local"), texto("data") && dataValida(texto("data")) ? formatarData(texto("data")) : ""]
    .map((parte) => parte.trim())
    .filter(Boolean);
  if (!partes.length) return "";
  return maiusculas(`Ocorrência — ${partes.join(" — ")}`);
}

function aplicarAssuntoAuto() {
  if (assuntoTravado) return;
  silencioso = true;
  $("assunto").value = sugerirAssunto();
  silencioso = false;
}

function mostrarErro(id, mensagem) {
  const caixa = $(id);
  if (!mensagem) {
    caixa.hidden = true;
    caixa.textContent = "";
    return;
  }
  caixa.hidden = false;
  caixa.textContent = mensagem;
}

function lerRascunho() {
  const dados = { assuntoTravado, gerado };
  CAMPOS.forEach((id) => {
    dados[id] = $(id).value;
  });
  return dados;
}

function salvarRascunho() {
  sessionStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(lerRascunho()));
}

function nomeArquivo() {
  const matricula = (usuario?.matricula || "sem-matricula").replace(/[^\w.-]+/g, "");
  const data = texto("data") || "sem-data";
  return `RDO_${matricula}_${data}.pdf`;
}

function horaTexto(hora) {
  if (!hora || !hora.includes(":")) return "";
  const [horas, minutos] = hora.split(":");
  return `${horas}h${minutos}`;
}

function naturezaFrase(valor) {
  if (!valor) return "";
  return valor.charAt(0).toLocaleLowerCase("pt-BR") + valor.slice(1);
}

function inicioMinusculo(frase) {
  const segunda = frase.charAt(1);
  if (segunda && segunda === segunda.toLocaleUpperCase("pt-BR") && /[A-Za-zÀ-ÿ]/.test(segunda)) return frase;
  return frase.charAt(0).toLocaleLowerCase("pt-BR") + frase.slice(1);
}

function localFrase(valor) {
  const textoLocal = valor.trim();
  if (/^esta[cç][aã]o\b/i.test(textoLocal)) return `na ${textoLocal}`;
  if (/^(terminal|p[aá]tio|trecho|km)\b/i.test(textoLocal)) return `no ${textoLocal}`;
  return `em ${textoLocal}`;
}

function linhaFrase(valor) {
  const textoLinha = valor.trim();
  if (/^linha\b/i.test(textoLinha)) return `na ${textoLinha}`;
  if (/^ramal\b/i.test(textoLinha)) return `no ${textoLinha}`;
  return `na linha ${textoLinha}`;
}

function unidadeFrase(valor) {
  if (!valor) return "";
  if (/^administra/i.test(valor)) return "na Administração Central";
  return `na unidade de ${valor}`;
}

function temVerbo(nota) {
  return /\b(foi|foram|era|havia|houve|tinha|tinham|estava|estavam|está|estão|parou|pararam|chegou|chegaram|isolou|isolaram|acionou|acionaram|orientou|orientaram|retirou|retiraram|informou|informaram|ocorreu|ocorreram|registrou|registraram|desceu|desceram|subiu|subiram|caiu|caíram|invadiu|invadiram|atropelou|evacuou|evacuaram|interrompeu|interromperam|normalizou|aguardou|removeu|removeram|sinalizou|comunicou|solicitou|encaminhou|encaminharam|verificou|constatou|observou|permaneceu|saiu|saíram|entrou|entraram|fechou|fecharam|abriu|abriram|apresentou|segurou|falhou|quebrou|prestou|atendeu|atenderam|levou|deixou|ficou|ficaram|voltou|voltaram|retomou|retomaram|seguiu|seguiram|liberou|liberaram|manteve|mantiveram|reiniciou)\b/i.test(nota);
}

function fatiarNotas(bruto) {
  return bruto
    .split(/\n+|\/|(?<=\s);(?=\s)|[•]/)
    .flatMap((bloco) => {
      const limpo = bloco.replace(/^[-*]\s*/, "").trim();
      if (!limpo) return [];
      const pedacos = limpo.split(/,(?=\s)/).map((parte) => parte.trim()).filter(Boolean);
      const todosCurtos = pedacos.length > 1 && pedacos.every((parte) => parte.split(/\s+/).length <= 8);
      return todosCurtos ? pedacos : [limpo];
    });
}

function pareceSolto(bruto) {
  const textoLimpo = bruto.trim();
  if (!textoLimpo) return false;
  const frasesLongas = textoLimpo.split(/[.!?]+/).map((parte) => parte.trim()).filter((parte) => parte.split(/\s+/).length >= 10);
  if (frasesLongas.length >= 1 && !textoLimpo.includes("\n")) return false;
  const notas = fatiarNotas(textoLimpo);
  if (notas.length >= 2) return notas.filter((nota) => nota.split(/\s+/).length <= 12).length >= notas.length - 1;
  const unica = notas[0];
  const palavras = unica.split(/\s+/).length;
  if (palavras > 12) return false;
  if (!temVerbo(unica)) return true;
  return palavras <= 8 && !/^(o|a|os|as|um|uma|houve|foi|não|nao)\b/i.test(unica);
}

function notaRepetida(nota) {
  const comparacao = semAcento(nota);
  const natureza = semAcento(valorNatureza());
  const local = semAcento(texto("local"));
  if (natureza && (comparacao === natureza || comparacao.includes(natureza) || natureza.includes(comparacao))) return true;
  if (/\b(pessoa|passageiro|usuario)s?\b/.test(comparacao) && /\bna via\b/.test(comparacao) && /\bna via\b/.test(natureza)) return true;
  if (local && comparacao === local) return true;
  return /^\d{1,2}\s*[:h]\s*\d{2}$/.test(nota.trim());
}

function comArtigo(nota) {
  const trocas = [
    [/^(trem|composi[cç][aã]o)\b/i, "A composição"],
    [/^equipe\b/i, "A equipe"],
    [/^passageiros\b/i, "Os passageiros"],
    [/^usu[aá]rios\b/i, "Os usuários"],
    [/^passageiro\b/i, "O passageiro"],
    [/^usu[aá]rio\b/i, "O usuário"],
    [/^manuten[cç][aã]o\b/i, "A manutenção"],
    [/^seguran[cç]a\b/i, "A segurança"],
    [/^cco\b/i, "O CCO"],
    [/^portas\b/i, "As portas"],
    [/^porta\b/i, "A porta"],
    [/^via\b/i, "A via"],
    [/^esta[cç][aã]o\b/i, "A estação"],
    [/^circula[cç][aã]o\b/i, "A circulação"],
  ];
  const encontrada = trocas.find(([regra]) => regra.test(nota));
  if (!encontrada) return nota.charAt(0).toLocaleUpperCase("pt-BR") + nota.slice(1);
  return nota.replace(encontrada[0], encontrada[1]);
}

function completarArtigos(frase) {
  return frase
    .replace(/\b(isolou|isolaram|interditou|liberou)\s+trecho\b/gi, "$1 o trecho")
    .replace(/\b(acionou|acionaram)\s+manuten/gi, "$1 a manuten")
    .replace(/\b(orientou|orientaram|retirou|retiraram)\s+passageiros\b/gi, "$1 os passageiros")
    .replace(/\b(na)\s+esta[cç][aã]o\b/gi, "na estação");
}

function elaborarNota(nota, modo) {
  const base = nota.replace(/\s+/g, " ").trim().replace(/[.!?…]+$/, "");
  if (!base) return "";
  if (/^sem\s+/i.test(base)) return `Não houve ${base.replace(/^sem\s+/i, "")}.`;
  if (/^(n[aã]o houve|nenhum|ningu[eé]m)\b/i.test(base)) {
    const frase = base.charAt(0).toLocaleUpperCase("pt-BR") + base.slice(1);
    return frase.endsWith(".") ? frase : `${frase}.`;
  }
  if (!temVerbo(base)) {
    let miudo = base.charAt(0).toLocaleLowerCase("pt-BR") + base.slice(1);
    if (!/^(um|uma|o|a|os|as)\b/i.test(miudo)) {
      miudo = miudo
        .replace(/^passageiro\b/i, "um passageiro")
        .replace(/^pessoa\b/i, "uma pessoa")
        .replace(/^objeto\b/i, "um objeto")
        .replace(/^animal\b/i, "um animal")
        .replace(/^usu[aá]rio\b/i, "um usuário");
    }
    if (/\bna via\b/i.test(base)) return `Foi constatada a presença de ${miudo}.`;
    return `Registrou-se ${miudo}.`;
  }
  let frase = base;
  if (modo === "providencias" && /^(isol|acion|orient|retir|inform|sinaliz|comunic|solicit|encaminh|verific|remov|fech|abr|evacu)/i.test(base)) {
    frase = `A equipe ${base.charAt(0).toLocaleLowerCase("pt-BR")}${base.slice(1)}`;
  } else {
    frase = comArtigo(base);
  }
  frase = completarArtigos(frase);
  frase = frase.charAt(0).toLocaleUpperCase("pt-BR") + frase.slice(1);
  return frase.endsWith(".") ? frase : `${frase}.`;
}

function juntarNarrativa(frases) {
  const ligacoes = ["Em seguida", "Na sequência", "Diante disso"];
  const frasesValidas = frases.filter(Boolean);
  return frasesValidas.map((frase, indice) => {
    if (indice === 0) return frase;
    const ligacao = indice === frasesValidas.length - 1 && frasesValidas.length > 2
      ? "Por fim"
      : ligacoes[Math.min(indice - 1, ligacoes.length - 1)];
    return `${ligacao}, ${inicioMinusculo(frase.replace(/\.$/, ""))}.`;
  }).join(" ");
}

function redigirCampo(bruto, modo) {
  const limpo = bruto.replace(/\r\n/g, "\n").trim();
  if (!limpo) return [];
  if (!pareceSolto(limpo)) {
    const textoPronto = limpo.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
    const frase = textoPronto.charAt(0).toLocaleUpperCase("pt-BR") + textoPronto.slice(1);
    return [/[.!?…]$/.test(frase) ? frase : `${frase}.`];
  }
  const notas = fatiarNotas(limpo).filter((nota) => modo !== "relato" || !notaRepetida(nota));
  const frases = notas.map((nota) => elaborarNota(nota, modo)).filter(Boolean);
  if (!frases.length) return [];
  if (modo === "providencias" && frases.length > 1) {
    const acoes = frases.map((frase, indice) => {
      let miuda = inicioMinusculo(frase.replace(/\.$/, ""));
      if (indice > 0) miuda = miuda.replace(/^a equipe\s+/i, "");
      return miuda;
    });
    const ultima = acoes.pop();
    const lista = acoes.length ? `${acoes.join(", ")} e ${ultima}` : ultima;
    return [`${lista.charAt(0).toLocaleUpperCase("pt-BR")}${lista.slice(1)}.`];
  }
  return [juntarNarrativa(frases)];
}

function montarAbertura() {
  const quando = [];
  const data = texto("data");
  if (data && dataValida(data)) quando.push(`no dia ${formatarData(data)}`);
  const hora = horaTexto(texto("hora-inicio"));
  if (hora) quando.push(`às ${hora}`);

  const onde = [];
  const unidade = unidadeFrase(valorUnidade());
  if (unidade) onde.push(unidade);
  if (texto("local")) onde.push(localFrase(texto("local")));
  if (texto("linha")) onde.push(linhaFrase(texto("linha")));

  const prefixo = texto("prefixo");
  const natureza = valorNatureza();
  let fato = "houve a situação descrita a seguir";
  if (prefixo && natureza) fato = `a composição ${prefixo} registrou ocorrência de ${naturezaFrase(natureza)}`;
  else if (prefixo) fato = `a composição ${prefixo} apresentou a situação descrita a seguir`;
  else if (natureza) fato = `houve ocorrência de ${naturezaFrase(natureza)}`;

  const contexto = [...quando, ...onde];
  if (!contexto.length && !prefixo && !natureza) return "";
  if (!contexto.length) return `Comunico que ${fato}.`;
  return `Comunico que, ${contexto.join(", ")}, ${fato}.`;
}

function montarRepercussao() {
  const frases = [];
  const atraso = texto("atraso").replace(/\D/g, "");
  const interrupcao = texto("interrupcao");
  const minutos = atraso === "1" ? "minuto" : "minutos";

  if (interrupcao === "Sim" && atraso) frases.push(`Houve interrupção da circulação, com atraso de ${atraso} ${minutos}.`);
  else if (interrupcao === "Sim") frases.push("Houve interrupção da circulação.");
  else if (interrupcao === "Não" && atraso) frases.push(`Não houve interrupção da circulação. O atraso registrado foi de ${atraso} ${minutos}.`);
  else if (interrupcao === "Não") frases.push("Não houve interrupção da circulação.");
  else if (atraso) frases.push(`O atraso registrado foi de ${atraso} ${minutos}.`);

  const horaFim = horaTexto(texto("hora-fim"));
  if (horaFim) frases.push(`A operação foi normalizada às ${horaFim}.`);
  return frases.join(" ");
}

function montarTextoRelatorio() {
  if (textoIa?.length) {
    const paragrafos = [...textoIa];
    const junto = paragrafos.join(" ").toLocaleLowerCase("pt-BR");
    if (evidencias.length && !junto.includes("anexo")) {
      paragrafos.push(evidencias.length === 1 ? "A evidência segue em anexo." : "As evidências seguem em anexo.");
    }
    return paragrafos;
  }

  const paragrafos = [];
  const abertura = montarAbertura();
  if (abertura) paragrafos.push(abertura);
  paragrafos.push(...redigirCampo(texto("relato"), "relato"));

  const repercussao = montarRepercussao();
  if (repercussao) paragrafos.push(repercussao);

  const providencias = redigirCampo(texto("providencias"), "providencias");
  if (providencias.length) {
    const [primeira, ...resto] = providencias;
    paragrafos.push(`Foram adotadas as seguintes providências: ${inicioMinusculo(primeira)}`);
    paragrafos.push(...resto);
  }

  const observacoes = redigirCampo(texto("observacoes"), "observacoes");
  if (observacoes.length) {
    const [primeira, ...resto] = observacoes;
    paragrafos.push(`Cabe registrar que ${inicioMinusculo(primeira)}`);
    paragrafos.push(...resto);
  }

  if (evidencias.length === 1) paragrafos.push("A evidência segue em anexo.");
  else if (evidencias.length > 1) paragrafos.push("As evidências seguem em anexo.");

  return paragrafos;
}

function renderizarFolha() {
  const unidade = valorUnidade();
  const protocolo = texto("protocolo");
  const assunto = maiusculas(texto("assunto"));

  const textoRelatorio = montarTextoRelatorio()
    .map((paragrafo) => `<p class="avoid-break">${escapar(paragrafo)}</p>`)
    .join("");

  const unidadeHtml = unidade
    ? `<div class="cheio"><span class="k">Unidade</span><span class="v">${escapar(unidade)}</span></div>`
    : "";

  const cargo = texto("cargo");
  const metaAssinatura = cargo
    ? `Matrícula ${escapar(usuario.matricula)} · ${escapar(cargo)}`
    : `Matrícula ${escapar(usuario.matricula)}`;

  const anexosHtml = evidencias.length
    ? `<section class="anexos">
      <h2 class="anexos-titulo">Anexo — Evidências</h2>
      ${evidencias.map((item, indice) => `
        <figure class="anexo-foto avoid-break">
          <img src="${item.url}" alt="Evidência ${indice + 1}">
          <figcaption>Evidência ${indice + 1}${item.nome ? ` — ${escapar(item.nome)}` : ""}</figcaption>
        </figure>`).join("")}
    </section>`
    : "";

  $("folha").innerHTML = `
    <div class="folha-corpo">
    <header class="folha-topo">
      <div class="marca">
        <img src="assets/cbtu-logo.png" alt="Companhia Brasileira de Trens Urbanos — CBTU">
        <div class="marca-area">Operação</div>
      </div>
      <div class="protocolo">
        <div class="protocolo-rotulo">Nº de protocolo</div>
        ${protocolo
          ? `<div class="protocolo-num">${escapar(protocolo)}</div>`
          : `<div class="protocolo-branco"></div>`}
      </div>
    </header>
    <h1 class="doc-titulo">RELATÓRIO DE OCORRÊNCIAS (RDO)</h1>
    <div class="meta avoid-break">
      <div><span class="k">Nome</span><span class="v">${escapar(usuario.nome)}</span></div>
      <div><span class="k">Matrícula</span><span class="v">${escapar(usuario.matricula)}</span></div>
      <div><span class="k">Cargo / Função</span><span class="v">${escapar(texto("cargo"))}</span></div>
      <div><span class="k">Data</span><span class="v">${escapar(formatarData(texto("data")))}</span></div>
      ${unidadeHtml}
      <div class="cheio"><span class="k">Setor destinatário</span><span class="v">${escapar(texto("setor"))}</span></div>
    </div>
    <div class="assunto-bloco avoid-break">
      <div class="k">Assunto</div>
      <p class="assunto">${escapar(assunto)}</p>
    </div>
    <div class="texto-relatorio">
      ${textoRelatorio}
    </div>
    <div class="assinatura">
      <div class="assinatura-linha"></div>
      <div class="assinatura-legenda">Assinatura do relator</div>
      <div class="assinatura-nome">${escapar(usuario.nome)}</div>
      <div class="assinatura-meta">${metaAssinatura}</div>
    </div>
    <footer class="folha-rodape">
      <p>Companhia Brasileira de Trens Urbanos · Operação</p>
    </footer>
    </div>
    ${anexosHtml}
  `;
}

const CATEGORIAS_REVISAO = new Set([
  "TYPOS",
  "GRAMMAR",
  "PUNCTUATION",
  "CASING",
  "CONFUSED_WORDS",
  "TYPOGRAPHY",
]);

function semAcento(valor) {
  return valor.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
}

function pareceSigla(original, troca) {
  const limpo = original.trim();
  if (!/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9]{2,8}$/.test(limpo)) return false;
  return semAcento(limpo) !== semAcento(troca.trim());
}

function escolherTroca(original, replacements) {
  const primeira = original.trim().split(/\s+/)[0]?.toLocaleLowerCase("pt-BR") || "";
  const determinantes = new Set(["o", "a", "os", "as", "um", "uma", "uns", "umas"]);
  if (determinantes.has(primeira)) {
    const mesma = replacements.find((item) => {
      const inicio = item.value.trim().toLocaleLowerCase("pt-BR");
      return inicio === primeira || inicio.startsWith(`${primeira} `);
    });
    if (mesma && !pareceSigla(original, mesma.value)) return mesma.value;
  }
  const segura = replacements.find((item) => !pareceSigla(original, item.value));
  return (segura || replacements[0]).value;
}

function aplicarCorrecoes(texto, matches) {
  const uteis = (matches || [])
    .filter((item) => item.replacements?.length && CATEGORIAS_REVISAO.has(item.rule?.category?.id))
    .sort((a, b) => b.offset - a.offset);
  let resultado = texto;
  uteis.forEach((item) => {
    const trecho = texto.slice(item.offset, item.offset + item.length);
    const troca = escolherTroca(trecho, item.replacements);
    if (pareceSigla(trecho, troca)) return;
    resultado = resultado.slice(0, item.offset) + troca + resultado.slice(item.offset + item.length);
  });
  return resultado;
}

function ajustarConcordancia(texto) {
  let atual = texto;
  const paraPlural = {
    foi: "foram",
    está: "estão",
    estava: "estavam",
    chegou: "chegaram",
    parou: "pararam",
    ficou: "ficaram",
    orientou: "orientaram",
    saiu: "saíram",
    entrou: "entraram",
    relatou: "relataram",
    informou: "informaram",
    permaneceu: "permaneceram",
    ocorreu: "ocorreram",
  };
  Object.entries(paraPlural).forEach(([singular, plural]) => {
    const regra = new RegExp(`(\\b(?:os|as)\\s+\\p{L}+s\\b(?:\\s+\\p{L}+){0,3}\\s+)${singular}\\b`, "giu");
    atual = atual.replace(regra, (_, antes) => antes + plural);
  });
  const masculinos = {
    orientado: "orientados",
    ferido: "feridos",
    encaminhado: "encaminhados",
    retirado: "retirados",
    isolado: "isolados",
    aberto: "abertos",
    fechado: "fechados",
    informado: "informados",
    atendido: "atendidos",
    evacuado: "evacuados",
    registrado: "registrados",
  };
  Object.entries(masculinos).forEach(([singular, plural]) => {
    const regra = new RegExp(`(\\bos\\s+\\p{L}+s\\b[^.!?;\\n]{0,70}\\s)${singular}\\b`, "giu");
    atual = atual.replace(regra, (_, antes) => antes + plural);
  });
  const femininos = {
    orientada: "orientadas",
    ferida: "feridas",
    encaminhada: "encaminhadas",
    retirada: "retiradas",
    isolada: "isoladas",
    aberta: "abertas",
    fechada: "fechadas",
    informada: "informadas",
    atendida: "atendidas",
    evacuada: "evacuadas",
    registrada: "registradas",
  };
  Object.entries(femininos).forEach(([singular, plural]) => {
    const regra = new RegExp(`(\\bas\\s+\\p{L}+s\\b[^.!?;\\n]{0,70}\\s)${singular}\\b`, "giu");
    atual = atual.replace(regra, (_, antes) => antes + plural);
  });
  const coletivos = "equipe|composição|segurança|manutenção|operação|circulação|companhia";
  const paraSingular = {
    chegaram: "chegou",
    foram: "foi",
    estão: "está",
    estavam: "estava",
    pararam: "parou",
    ficaram: "ficou",
    saíram: "saiu",
    entraram: "entrou",
    relataram: "relatou",
    informaram: "informou",
    ocorreram: "ocorreu",
    permaneceram: "permaneceu",
  };
  Object.entries(paraSingular).forEach(([plural, singular]) => {
    const regra = new RegExp(`(\\b[ao]\\s+(?:${coletivos})\\s+)${plural}\\b`, "giu");
    atual = atual.replace(regra, (_, antes) => antes + singular);
  });
  return atual;
}

async function corrigirTexto(texto) {
  let atual = texto;
  for (let passo = 0; passo < 2; passo += 1) {
    const resposta = await fetch("https://api.languagetool.org/v2/check", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ text: atual, language: "pt-BR" }),
      signal: AbortSignal.timeout(12000),
    });
    if (!resposta.ok) throw new Error("corretor");
    const dados = await resposta.json();
    const proximo = aplicarCorrecoes(atual, dados.matches);
    if (proximo === atual) break;
    atual = proximo;
  }
  return ajustarConcordancia(atual);
}

async function revisarCampos() {
  const ids = ["relato", "providencias", "observacoes", "local", "linha", "setor", "cargo"];
  if (naturezaLivre()) ids.push("natureza-outra");
  const resultados = await Promise.all(ids.map(async (id) => {
    const atual = $(id).value;
    if (atual.trim().length < 3) return false;
    try {
      const corrigido = await corrigirTexto(atual);
      if (corrigido !== atual) {
        silencioso = true;
        $(id).value = corrigido;
        silencioso = false;
      }
      return false;
    } catch {
      return true;
    }
  }));
  return resultados.some(Boolean);
}

function mostrarRelatorio() {
  gerado = true;
  renderizarFolha();
  $("folha").hidden = false;
  $("preview-vazio").hidden = true;
  $("acoes").hidden = false;
  document.body.classList.add("pronto");
  salvarRascunho();
  if (window.innerWidth < 981) {
    $("folha").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function validarRelatorio() {
  aplicarAssuntoAuto();
  if (texto("data") && !dataValida(texto("data"))) {
    mostrarErro("form-erro", "A data informada não é válida.");
    $("data").focus();
    return false;
  }
  mostrarErro("form-erro", "");
  return true;
}

function aoEditar() {
  $("natureza-outra-wrap").hidden = !naturezaLivre();
  if ($("unidade").value === "outra") $("unidade-outra-wrap").hidden = false;
  else $("unidade-outra-wrap").hidden = true;

  if (["natureza", "natureza-outra", "local", "data"].includes(document.activeElement?.id)) {
    aplicarAssuntoAuto();
  }
  if (gerado) renderizarFolha();
  salvarRascunho();
}

function validarSilencioso() {
  return !texto("data") || dataValida(texto("data"));
}

function telaAtual() {
  return history.state?.telaRdo || "";
}

function marcarTela(tela, modo) {
  const estado = { telaRdo: tela };
  if (modo === "push" && telaAtual() !== tela) history.pushState(estado, "");
  else history.replaceState(estado, "");
}

function mostrarMenu(opcoes = {}) {
  encerrarCheckin();
  $("menu").hidden = false;
  $("relatorio").hidden = true;
  $("checkin").hidden = true;
  $("btn-voltar-menu").hidden = true;
  $("topo-titulo").textContent = "Operação";
  document.body.classList.remove("pronto");
  if (opcoes.historico !== false) marcarTela("menu", "replace");
}

function abrirRelatorio(opcoes = {}) {
  encerrarCheckin();
  $("menu").hidden = true;
  $("checkin").hidden = true;
  $("relatorio").hidden = false;
  $("btn-voltar-menu").hidden = false;
  $("topo-titulo").textContent = "Relatório de Ocorrências";
  if (!$("data").value) $("data").value = hojeISO();
  if (opcoes.historico !== false) marcarTela("relatorio", "push");
}

function abrirCheckin(opcoes = {}) {
  $("menu").hidden = true;
  $("relatorio").hidden = true;
  $("checkin").hidden = false;
  $("btn-voltar-menu").hidden = false;
  $("topo-titulo").textContent = "Foto check-in";
  document.body.classList.remove("pronto");
  iniciarCheckin();
  if (opcoes.historico !== false) marcarTela("checkin", "push");
}

function voltarAoMenu() {
  if (telaAtual() === "relatorio" || telaAtual() === "checkin") {
    history.back();
    return;
  }
  mostrarMenu();
}

function aplicarTelaSalva() {
  const tela = telaAtual();
  if (tela === "relatorio") abrirRelatorio({ historico: false });
  else if (tela === "checkin") abrirCheckin({ historico: false });
  else {
    mostrarMenu({ historico: false });
    marcarTela("menu", "replace");
  }
}

function entrar(nome, matricula) {
  usuario = { nome, matricula };
  sessionStorage.setItem(CHAVE_USUARIO, JSON.stringify(usuario));
  $("usuario-nome").textContent = nome;
  $("usuario-matricula").textContent = `Matrícula ${matricula}`;
  $("acesso").hidden = true;
  $("app").hidden = false;
  aplicarTelaSalva();
}

function sair() {
  usuario = null;
  gerado = false;
  assuntoTravado = false;
  evidencias = [];
  textoIa = null;
  encerrarCheckin();
  renderizarListaEvidencias();
  sessionStorage.removeItem(CHAVE_USUARIO);
  sessionStorage.removeItem(CHAVE_RASCUNHO);
  $("form-acesso").reset();
  $("form-rdo").reset();
  $("data").value = hojeISO();
  $("folha").hidden = true;
  $("folha").innerHTML = "";
  $("acoes").hidden = true;
  $("preview-vazio").hidden = false;
  document.body.classList.remove("pronto");
  mostrarErro("acesso-erro", "");
  mostrarErro("form-erro", "");
  $("acesso").hidden = false;
  $("app").hidden = true;
  marcarTela("acesso", "replace");
  $("nome").focus();
}

function restaurar() {
  const brutoUsuario = sessionStorage.getItem(CHAVE_USUARIO);
  if (!brutoUsuario) {
    $("data").value = hojeISO();
    return;
  }
  try {
    const salvo = JSON.parse(brutoUsuario);
    if (!salvo?.nome || !salvo?.matricula) return;
    entrar(salvo.nome, salvo.matricula);
  } catch {
    return;
  }

  const bruto = sessionStorage.getItem(CHAVE_RASCUNHO);
  if (!bruto) {
    $("data").value = hojeISO();
    return;
  }
  try {
    const rascunho = JSON.parse(bruto);
    CAMPOS.forEach((id) => {
      if (typeof rascunho[id] === "string") $(id).value = rascunho[id];
    });
    assuntoTravado = Boolean(rascunho.assuntoTravado);
    if (!$("data").value) $("data").value = hojeISO();
    $("natureza-outra-wrap").hidden = !naturezaLivre();
    $("unidade-outra-wrap").hidden = $("unidade").value !== "outra";
    if (!assuntoTravado) aplicarAssuntoAuto();
    if (rascunho.gerado && validarSilencioso()) mostrarRelatorio();
  } catch {
    $("data").value = hojeISO();
  }
}

function opcoesCapturaPdf() {
  return {
    margin: 0,
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: {
      scale: window.innerWidth < 800 ? 1.5 : 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      scrollX: 0,
      scrollY: 0,
      windowWidth: Math.max(window.innerWidth, 794),
    },
    jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    pagebreak: { mode: [] },
  };
}

function prepararClonePdf(origem) {
  const clone = origem.cloneNode(true);
  clone.hidden = false;
  clone.classList.add("folha-pdf");
  clone.querySelectorAll(".selo-produto").forEach((selo) => selo.remove());
  clone.style.width = "794px";
  clone.style.maxWidth = "794px";
  clone.style.margin = "0";
  return clone;
}

async function decodificarImagens(raiz) {
  await Promise.all([...raiz.querySelectorAll("img")].map((item) => item.decode().catch(() => {})));
}

function criarPaginaAnexo(comTitulo) {
  const pagina = document.createElement("article");
  pagina.className = "folha folha-pdf folha-anexo-pdf";
  pagina.innerHTML = `<section class="anexos">${comTitulo ? '<h2 class="anexos-titulo">Anexo — Evidências</h2>' : ""}</section>`;
  return pagina;
}

function fotoCabeNaPagina(pagina, foto) {
  const limite = pagina.getBoundingClientRect().bottom - 4;
  return foto.getBoundingClientRect().bottom <= limite && pagina.scrollHeight <= pagina.clientHeight + 1;
}

async function montarPaginasAnexo(host, anexos) {
  const fotos = [...anexos.querySelectorAll(".anexo-foto")].map((foto) => foto.cloneNode(true));
  const paginas = [];
  let pagina = criarPaginaAnexo(true);
  host.appendChild(pagina);
  await decodificarImagens(pagina);

  for (const foto of fotos) {
    pagina.querySelector(".anexos").appendChild(foto);
    await decodificarImagens(foto);
    if (!fotoCabeNaPagina(pagina, foto) && pagina.querySelectorAll(".anexo-foto").length > 1) {
      foto.remove();
      paginas.push(pagina);
      pagina = criarPaginaAnexo(false);
      host.appendChild(pagina);
      pagina.querySelector(".anexos").appendChild(foto);
      await decodificarImagens(foto);
    }
  }

  paginas.push(pagina);
  return paginas;
}

async function gerarPdf() {
  if (!validarRelatorio()) return;
  renderizarFolha();
  const botao = $("btn-pdf");
  const host = $("pdf-host");
  botao.disabled = true;
  botao.textContent = "Gerando PDF…";
  host.replaceChildren();
  const clone = prepararClonePdf($("folha"));
  const anexos = clone.querySelector(".anexos");
  anexos?.remove();
  host.appendChild(clone);
  const rolagemX = window.scrollX;
  const rolagemY = window.scrollY;
  window.scrollTo(0, 0);
  try {
    await decodificarImagens(clone);
    const pdf = await html2pdf()
      .set({ ...opcoesCapturaPdf(), filename: nomeArquivo() })
      .from(clone)
      .toPdf()
      .get("pdf");
    if (anexos) {
      const paginas = await montarPaginasAnexo(host, anexos);
      for (const pagina of paginas) {
        const canvas = await html2pdf()
          .set(opcoesCapturaPdf())
          .from(pagina)
          .toCanvas()
          .get("canvas");
        pdf.addPage();
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.98), "JPEG", 0, 0, 210, 297);
      }
    }
    pdf.save(nomeArquivo());
  } catch {
    mostrarErro("form-erro", "Não foi possível baixar o PDF. A impressão foi aberta para você salvar como PDF.");
    window.print();
  } finally {
    window.scrollTo(rolagemX, rolagemY);
    host.replaceChildren();
    botao.disabled = false;
    botao.textContent = "Gerar PDF";
  }
}

function renderizarListaEvidencias() {
  const lista = $("evidencias-lista");
  if (!lista) return;
  lista.innerHTML = evidencias.map((item) => `
    <figure class="evidencia-item">
      <img src="${item.url}" alt="">
      <figcaption>${escapar(item.nome)}</figcaption>
      <button type="button" data-id="${escapar(item.id)}">Remover</button>
    </figure>
  `).join("");
}

function lerImagem(arquivo) {
  return new Promise((resolve, reject) => {
    if (arquivo.type && !arquivo.type.startsWith("image/")) {
      reject(arquivo.name);
      return;
    }
    const leitor = new FileReader();
    leitor.onerror = () => reject(arquivo.name);
    leitor.onload = () => {
      const imagem = new Image();
      imagem.onload = () => {
        const limite = 1600;
        const escala = Math.min(1, limite / Math.max(imagem.width, imagem.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(imagem.width * escala));
        canvas.height = Math.max(1, Math.round(imagem.height * escala));
        const contexto = canvas.getContext("2d");
        contexto.fillStyle = "#ffffff";
        contexto.fillRect(0, 0, canvas.width, canvas.height);
        contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
        resolve({
          id: crypto.randomUUID(),
          nome: arquivo.name,
          url: canvas.toDataURL("image/jpeg", 0.86),
        });
      };
      imagem.onerror = () => reject(arquivo.name);
      imagem.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

$("form-acesso").addEventListener("submit", (evento) => {
  evento.preventDefault();
  const nome = texto("nome");
  const matricula = texto("matricula");
  if (!nome || !matricula) {
    mostrarErro("acesso-erro", "Informe nome completo e matrícula.");
    $(!nome ? "nome" : "matricula").focus();
    return;
  }
  mostrarErro("acesso-erro", "");
  entrar(nome, matricula);
  if (!$("data").value) $("data").value = hojeISO();
  $("cargo").focus();
});

$("btn-trocar").addEventListener("click", sair);
$("btn-voltar-menu").addEventListener("click", voltarAoMenu);
$("btn-voltar-relatorio").addEventListener("click", voltarAoMenu);
$("btn-voltar-checkin").addEventListener("click", voltarAoMenu);
$("btn-abrir-relatorio").addEventListener("click", () => abrirRelatorio());
$("btn-abrir-checkin").addEventListener("click", () => abrirCheckin());

window.addEventListener("popstate", (evento) => {
  if (!usuario || $("app").hidden) return;
  const tela = evento.state?.telaRdo || "menu";
  if (tela === "relatorio") abrirRelatorio({ historico: false });
  else if (tela === "checkin") abrirCheckin({ historico: false });
  else mostrarMenu({ historico: false });
});

let pedidoInstalar = null;

function appInstalado() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function ehCelular() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia("(max-width: 900px)").matches;
}

function ehIphone() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function textoInstalar() {
  if (ehIphone()) {
    return "No iPhone, toque em Compartilhar, no Safari, e depois em Adicionar à Tela de Início.";
  }
  if (pedidoInstalar) {
    return "Toque em Instalar para colocar o aplicativo na tela inicial do celular.";
  }
  return "No Android, abra o menu do Chrome e toque em Instalar aplicativo ou Adicionar à tela inicial.";
}

function mostrarAvisoInstalar() {
  if (appInstalado() || !ehCelular()) return;
  if (sessionStorage.getItem("cbtu-rdo-ignorar-instalar") === "1") return;
  $("aviso-instalar-texto").textContent = textoInstalar();
  $("aviso-instalar").hidden = false;
}

window.addEventListener("beforeinstallprompt", (evento) => {
  evento.preventDefault();
  pedidoInstalar = evento;
  if (!$("aviso-instalar").hidden) $("aviso-instalar-texto").textContent = textoInstalar();
});

window.addEventListener("appinstalled", () => {
  pedidoInstalar = null;
  $("aviso-instalar").hidden = true;
});

$("btn-ignorar-instalar").addEventListener("click", () => {
  sessionStorage.setItem("cbtu-rdo-ignorar-instalar", "1");
  $("aviso-instalar").hidden = true;
});

$("btn-instalar").addEventListener("click", async () => {
  if (pedidoInstalar) {
    pedidoInstalar.prompt();
    await pedidoInstalar.userChoice.catch(() => null);
    pedidoInstalar = null;
    $("aviso-instalar").hidden = true;
    return;
  }
  $("aviso-instalar-texto").textContent = textoInstalar();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

mostrarAvisoInstalar();

function abrirModalIa() {
  $("modal-ia").hidden = false;
  $("modal-ia-fechar").focus();
}

function fecharModalIa() {
  $("modal-ia").hidden = true;
  $("btn-montar").focus();
}

function dadosParaIa() {
  return {
    nome: usuario?.nome || "",
    matricula: usuario?.matricula || "",
    cargo: texto("cargo"),
    data: formatarData(texto("data")),
    protocolo: texto("protocolo"),
    setor: texto("setor"),
    unidade: valorUnidade(),
    natureza: valorNatureza(),
    local: texto("local"),
    linha: texto("linha"),
    horaInicio: horaTexto(texto("hora-inicio")),
    horaFim: horaTexto(texto("hora-fim")),
    prefixo: texto("prefixo"),
    relato: texto("relato"),
    atraso: texto("atraso"),
    interrupcao: texto("interrupcao"),
    providencias: texto("providencias"),
    observacoes: texto("observacoes"),
    assunto: texto("assunto"),
    evidencias: evidencias.map((item) => item.nome),
  };
}

function temFatoParaIa(dados) {
  return ["natureza", "local", "relato", "providencias", "observacoes", "prefixo"].some((campo) => dados[campo]);
}

$("form-rdo").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  textoIa = null;
  if (!validarRelatorio()) return;
  const botao = $("btn-montar");
  botao.disabled = true;
  botao.textContent = "Revisando o português…";
  let falhou = false;
  try {
    falhou = await revisarCampos();
  } catch {
    falhou = true;
  }
  if (!assuntoTravado) aplicarAssuntoAuto();
  botao.disabled = false;
  botao.textContent = "Montar relatório";
  if (!validarRelatorio()) return;
  mostrarRelatorio();
  if (falhou) {
    mostrarErro("form-erro", "A revisão do português não respondeu. O relatório foi montado com o texto digitado.");
  }
});

$("form-rdo").addEventListener("input", (evento) => {
  if (evento.target.id === "assunto" && !silencioso) assuntoTravado = true;
  aoEditar();
});

$("form-rdo").addEventListener("change", aoEditar);

$("evidencias").addEventListener("change", async () => {
  const arquivos = [...$("evidencias").files];
  $("evidencias").value = "";
  if (!arquivos.length) return;
  const limite = 12;
  const espaco = limite - evidencias.length;
  if (espaco <= 0) {
    mostrarErro("form-erro", "O relatório aceita até 12 imagens.");
    return;
  }
  const falhas = [];
  for (const arquivo of arquivos.slice(0, espaco)) {
    try {
      evidencias.push(await lerImagem(arquivo));
    } catch (nome) {
      falhas.push(nome);
    }
  }
  renderizarListaEvidencias();
  if (gerado) renderizarFolha();
  if (arquivos.length > espaco) {
    mostrarErro("form-erro", "O relatório aceita até 12 imagens. As primeiras foram anexadas.");
  } else if (falhas.length) {
    mostrarErro("form-erro", `Não foi possível abrir: ${falhas.join(", ")}.`);
  } else {
    mostrarErro("form-erro", "");
  }
});

$("evidencias-lista").addEventListener("click", (evento) => {
  const botao = evento.target.closest("button[data-id]");
  if (!botao) return;
  evidencias = evidencias.filter((item) => item.id !== botao.dataset.id);
  renderizarListaEvidencias();
  if (gerado) renderizarFolha();
});

$("btn-assunto-auto").addEventListener("click", () => {
  assuntoTravado = false;
  aplicarAssuntoAuto();
  if (gerado) renderizarFolha();
  salvarRascunho();
  $("assunto").focus();
});

$("btn-imprimir").addEventListener("click", () => {
  if (!validarRelatorio()) return;
  renderizarFolha();
  const titulo = document.title;
  document.title = " ";
  const restaurar = () => {
    document.title = titulo;
    window.removeEventListener("afterprint", restaurar);
  };
  window.addEventListener("afterprint", restaurar);
  window.print();
});

$("btn-ia").addEventListener("click", async () => {
  if (!validarRelatorio()) return;
  const dados = dadosParaIa();
  if (!temFatoParaIa(dados)) {
    mostrarErro("form-erro", "Descreva a ocorrência antes de usar a inteligência artificial.");
    $("relato").focus();
    return;
  }
  mostrarErro("form-erro", "");
  const botao = $("btn-ia");
  botao.disabled = true;
  $("btn-montar").disabled = true;
  botao.textContent = "Gerando com IA…";
  try {
    const resposta = await fetch("/.netlify/functions/gerar-ia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
      signal: AbortSignal.timeout(25000),
    });
    const corpo = await resposta.json().catch(() => null);
    if (!resposta.ok || !corpo?.ok || !Array.isArray(corpo.paragrafos) || !corpo.paragrafos.length) {
      if (corpo?.motivo === "vazio") {
        mostrarErro("form-erro", "Descreva a ocorrência antes de usar a inteligência artificial.");
      } else {
        abrirModalIa();
      }
      return;
    }
    textoIa = corpo.paragrafos.filter((item) => String(item).trim());
    if (corpo.assunto && !assuntoTravado) {
      silencioso = true;
      $("assunto").value = maiusculas(corpo.assunto);
      silencioso = false;
    }
    mostrarRelatorio();
  } catch {
    abrirModalIa();
  } finally {
    botao.disabled = false;
    $("btn-montar").disabled = false;
    botao.textContent = "Gerar relatório com IA";
  }
});

$("modal-ia-fechar").addEventListener("click", fecharModalIa);
$("modal-ia").addEventListener("click", (evento) => {
  if (evento.target === $("modal-ia")) fecharModalIa();
});
document.addEventListener("keydown", (evento) => {
  if (evento.key === "Escape" && !$("modal-ia").hidden) fecharModalIa();
});

$("btn-pdf").addEventListener("click", gerarPdf);

window.addEventListener("afterprint", () => {
  document.title = tituloOriginal;
});

restaurar();
if (!usuario) marcarTela("acesso", "replace");
window.addEventListener("pageshow", () => {
  if (!usuario) {
    marcarTela("acesso", "replace");
    return;
  }
  if (!telaAtual()) aplicarTelaSalva();
});
