const CHECKIN_DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CHECKIN_TILE = 256;

const CHECKIN_GALERIA_NOME = "ewerton alexander de oliveira batista";

let checkinStream = null;
let checkinRelogio = 0;
let checkinLocal = null;
let checkinFotoPronta = false;
let checkinMontando = false;
let checkinProporcao = "3:4";
let checkinCamera = "environment";
let checkinTrocandoCamera = false;

const CHECKIN_PROPORCOES = {
  "3:4": 3 / 4,
  "9:16": 9 / 16,
  "1:1": 1,
};

function aplicarProporcaoCheckin(valor) {
  if (!CHECKIN_PROPORCOES[valor]) return;
  checkinProporcao = valor;
  const palco = $("checkin-palco");
  if (palco) palco.dataset.proporcao = valor;
  document.querySelectorAll(".checkin-proporcao").forEach((botao) => {
    botao.classList.toggle("is-ativa", botao.dataset.proporcao === valor);
  });
}

function recorteCentral(largura, altura, proporcao) {
  const atual = largura / altura;
  if (atual > proporcao) {
    const larguraCorte = altura * proporcao;
    return { sx: (largura - larguraCorte) / 2, sy: 0, sw: larguraCorte, sh: altura };
  }
  const alturaCorte = largura / proporcao;
  return { sx: 0, sy: (altura - alturaCorte) / 2, sw: largura, sh: alturaCorte };
}

function doisDigitos(numero) {
  return String(numero).padStart(2, "0");
}

function agoraCheckin(data = new Date()) {
  return {
    hora: `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`,
    data: `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}/${data.getFullYear()}`,
    dia: CHECKIN_DIAS[data.getDay()],
    arquivo: `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}_${doisDigitos(data.getHours())}${doisDigitos(data.getMinutes())}`,
  };
}

function textoLocalCheckin() {
  if (!checkinLocal) return "Buscando localização…";
  if (checkinLocal.endereco) return checkinLocal.endereco;
  return `${checkinLocal.lat.toFixed(5)}, ${checkinLocal.lng.toFixed(5)}`;
}

function atualizarRelogioCheckin() {
  const agora = agoraCheckin();
  const hora = $("checkin-hora");
  const data = $("checkin-data");
  if (hora) hora.textContent = agora.hora;
  if (data) data.textContent = `${agora.data}  ${agora.dia}`;
  const local = $("checkin-local");
  if (local) local.textContent = textoLocalCheckin();
  const nome = $("checkin-nome");
  if (nome) nome.textContent = usuario?.nome || "";
}

function mostrarErroCheckin(mensagem) {
  mostrarErro("checkin-erro", mensagem);
}

function nomeNormalizado(valor) {
  return String(valor || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

function podeUsarGaleriaCheckin() {
  return nomeNormalizado(usuario?.nome) === CHECKIN_GALERIA_NOME;
}

function aplicarAcessoGaleriaCheckin() {
  const galeria = $("checkin-galeria");
  const arquivo = $("checkin-arquivo");
  const liberada = podeUsarGaleriaCheckin();
  if (galeria) galeria.hidden = !liberada;
  if (arquivo) arquivo.disabled = !liberada;
}

function mensagemCameraCheckin(base) {
  return podeUsarGaleriaCheckin() ? `${base} Escolha uma foto da galeria.` : base;
}

function cameraFrontalAtiva() {
  return checkinCamera === "user";
}

function aplicarEspelhoCamera() {
  $("checkin-video")?.classList.toggle("is-frontal", cameraFrontalAtiva());
}

function projetarMapa(lat, lng, zoom) {
  const escala = CHECKIN_TILE * 2 ** zoom;
  const x = ((lng + 180) / 360) * escala;
  const seno = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + seno) / (1 - seno)) / (4 * Math.PI)) * escala;
  return { x, y };
}

function carregarImagem(src, cors) {
  return new Promise((resolve, reject) => {
    const imagem = new Image();
    if (cors) imagem.crossOrigin = "anonymous";
    imagem.onload = () => resolve(imagem);
    imagem.onerror = () => reject(new Error("imagem"));
    imagem.src = src;
  });
}

async function buscarEndereco(lat, lng) {
  const consulta = `lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`;
  try {
    const resposta = await fetch(`/.netlify/functions/endereco?${consulta}`, {
      signal: AbortSignal.timeout(8000),
    });
    const corpo = await resposta.json().catch(() => null);
    if (resposta.ok && corpo?.endereco) return String(corpo.endereco);
  } catch {
    /* o teste local não tem a função do Netlify */
  }
  try {
    const resposta = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&accept-language=pt-BR`,
      { signal: AbortSignal.timeout(8000) },
    );
    const corpo = await resposta.json().catch(() => null);
    if (corpo?.display_name) return String(corpo.display_name);
  } catch {
    return "";
  }
  return "";
}

function pedirLocalizacao() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (posicao) => {
        resolve({
          lat: posicao.coords.latitude,
          lng: posicao.coords.longitude,
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    );
  });
}

async function prepararLocalCheckin() {
  checkinLocal = null;
  atualizarRelogioCheckin();
  const ponto = await pedirLocalizacao();
  if (!ponto) {
    $("checkin-local").textContent = "Localização indisponível. Libere a localização do celular.";
    return;
  }
  checkinLocal = { ...ponto, endereco: "" };
  atualizarRelogioCheckin();
  const endereco = await buscarEndereco(ponto.lat, ponto.lng);
  if (checkinLocal && checkinLocal.lat === ponto.lat && checkinLocal.lng === ponto.lng) {
    checkinLocal.endereco = endereco;
    atualizarRelogioCheckin();
  }
}

async function desenharMiniMapa(contexto, lat, lng, x, y, lado) {
  const zoom = 16;
  const ponto = projetarMapa(lat, lng, zoom);
  const origemX = ponto.x - lado / 2;
  const origemY = ponto.y - lado / 2;
  const maximo = 2 ** zoom;
  const inicioX = Math.floor(origemX / CHECKIN_TILE);
  const inicioY = Math.floor(origemY / CHECKIN_TILE);
  const fimX = Math.floor((origemX + lado) / CHECKIN_TILE);
  const fimY = Math.floor((origemY + lado) / CHECKIN_TILE);
  contexto.save();
  contexto.beginPath();
  contexto.rect(x, y, lado, lado);
  contexto.clip();
  contexto.fillStyle = "#d9e4ea";
  contexto.fillRect(x, y, lado, lado);
  const pedidos = [];
  for (let tileX = inicioX; tileX <= fimX; tileX += 1) {
    for (let tileY = inicioY; tileY <= fimY; tileY += 1) {
      if (tileY < 0 || tileY >= maximo) continue;
      const coluna = ((tileX % maximo) + maximo) % maximo;
      pedidos.push(
        carregarImagem(`https://tile.openstreetmap.org/${zoom}/${coluna}/${tileY}.png`, true)
          .then((imagem) => {
            contexto.drawImage(
              imagem,
              x + tileX * CHECKIN_TILE - origemX,
              y + tileY * CHECKIN_TILE - origemY,
              CHECKIN_TILE,
              CHECKIN_TILE,
            );
          })
          .catch(() => {}),
      );
    }
  }
  await Promise.all(pedidos);
  const pinoX = x + lado / 2;
  const pinoY = y + lado / 2;
  contexto.fillStyle = "#1a73e8";
  contexto.beginPath();
  contexto.arc(pinoX, pinoY - 16, 8, 0, Math.PI * 2);
  contexto.fill();
  contexto.beginPath();
  contexto.moveTo(pinoX - 7, pinoY - 12);
  contexto.lineTo(pinoX + 7, pinoY - 12);
  contexto.lineTo(pinoX, pinoY);
  contexto.closePath();
  contexto.fill();
  contexto.fillStyle = "#ffffff";
  contexto.beginPath();
  contexto.arc(pinoX, pinoY - 16, 3, 0, Math.PI * 2);
  contexto.fill();
  contexto.restore();
  contexto.strokeStyle = "#ffffff";
  contexto.lineWidth = 3;
  contexto.strokeRect(x, y, lado, lado);
  contexto.fillStyle = "rgba(255,255,255,0.92)";
  contexto.font = "10px Verdana, sans-serif";
  contexto.fillText("© OpenStreetMap", x + 6, y + lado - 6);
}

function quebrarTexto(contexto, texto, largura) {
  const palavras = String(texto || "").split(/\s+/).filter(Boolean);
  const linhas = [];
  let atual = "";
  palavras.forEach((palavra) => {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (contexto.measureText(tentativa).width <= largura) {
      atual = tentativa;
      return;
    }
    if (atual) linhas.push(atual);
    atual = palavra;
  });
  if (atual) linhas.push(atual);
  return linhas.slice(0, 3);
}

async function montarFotoCheckin(origem) {
  const canvas = $("checkin-canvas");
  const larguraOrigem = origem.videoWidth || origem.naturalWidth || origem.width;
  const alturaOrigem = origem.videoHeight || origem.naturalHeight || origem.height;
  if (!larguraOrigem || !alturaOrigem) throw new Error("foto");
  const corte = recorteCentral(larguraOrigem, alturaOrigem, CHECKIN_PROPORCOES[checkinProporcao] || 3 / 4);
  const escala = Math.min(1, 1600 / Math.max(corte.sw, corte.sh));
  const largura = Math.max(1, Math.round(corte.sw * escala));
  const altura = Math.max(1, Math.round(corte.sh * escala));
  canvas.width = largura;
  canvas.height = altura;
  const contexto = canvas.getContext("2d");
  if (origem === $("checkin-video") && cameraFrontalAtiva()) {
    contexto.translate(largura, 0);
    contexto.scale(-1, 1);
  }
  contexto.drawImage(origem, corte.sx, corte.sy, corte.sw, corte.sh, 0, 0, largura, altura);
  contexto.setTransform(1, 0, 0, 1, 0, 0);

  const agora = agoraCheckin();
  const margem = Math.round(largura * 0.04);
  const ladoMapa = Math.round(Math.min(largura, altura) * 0.28);
  const mapaX = largura - margem - ladoMapa;
  const mapaY = altura - margem - ladoMapa - Math.round(altura * 0.08);

  const faixaAltura = Math.round(altura * 0.34);
  const faixa = contexto.createLinearGradient(0, altura - faixaAltura, 0, altura);
  faixa.addColorStop(0, "rgba(8, 30, 48, 0)");
  faixa.addColorStop(1, "rgba(8, 30, 48, 0.72)");
  contexto.fillStyle = faixa;
  contexto.fillRect(0, altura - faixaAltura, largura, faixaAltura);

  const textoLargura = Math.max(120, mapaX - margem - 16);
  contexto.fillStyle = "#ffffff";
  contexto.font = `700 ${Math.round(largura * 0.11)}px Verdana, sans-serif`;
  contexto.fillText(agora.hora, margem, altura - Math.round(altura * 0.2));
  const larguraHora = contexto.measureText(agora.hora).width;
  contexto.fillStyle = "#f0c14b";
  contexto.fillRect(margem + larguraHora + 12, altura - Math.round(altura * 0.255), 4, Math.round(altura * 0.07));
  contexto.fillStyle = "#ffffff";
  contexto.font = `700 ${Math.round(largura * 0.032)}px Verdana, sans-serif`;
  contexto.fillText(`${agora.data}`, margem + larguraHora + 28, altura - Math.round(altura * 0.235));
  contexto.font = `${Math.round(largura * 0.03)}px Verdana, sans-serif`;
  contexto.fillText(agora.dia, margem + larguraHora + 28, altura - Math.round(altura * 0.2));

  contexto.font = `${Math.round(largura * 0.028)}px Verdana, sans-serif`;
  const linhas = quebrarTexto(contexto, textoLocalCheckin(), textoLargura);
  linhas.forEach((linha, indice) => {
    contexto.fillText(linha, margem, altura - Math.round(altura * 0.145) + indice * Math.round(largura * 0.034));
  });

  if (checkinLocal) {
    await desenharMiniMapa(contexto, checkinLocal.lat, checkinLocal.lng, mapaX, mapaY, ladoMapa);
  }

  let logo = null;
  try {
    logo = await carregarImagem("assets/cbtu-logo.png", false);
    const logoLargura = Math.round(largura * 0.34);
    const logoAltura = Math.round(logoLargura * (logo.naturalHeight / logo.naturalWidth));
    contexto.save();
    contexto.globalAlpha = 0.42;
    contexto.drawImage(logo, margem, margem, logoLargura, logoAltura);
    contexto.restore();
  } catch {
    logo = null;
  }

  const rodape = Math.round(altura * 0.08);
  contexto.fillStyle = "rgba(255,255,255,0.94)";
  contexto.fillRect(0, altura - rodape, largura, rodape);
  contexto.fillStyle = "#1c2430";
  contexto.font = `700 ${Math.round(largura * 0.032)}px Verdana, sans-serif`;
  contexto.fillText(usuario?.nome || "", margem, altura - Math.round(rodape * 0.38));
  return canvas;
}

function mostrarFotoPronta() {
  checkinFotoPronta = true;
  $("checkin-video").hidden = true;
  $("checkin-canvas").hidden = false;
  $("checkin-vivo").hidden = true;
  $("checkin-acoes-camera").hidden = true;
  $("checkin-acoes-pronta").hidden = false;
  $("checkin-proporcoes").hidden = true;
  $("btn-checkin-camera").hidden = true;
  $("checkin-status").textContent = "Confira a foto. Salve ou envie.";
}

function mostrarCameraCheckin() {
  checkinFotoPronta = false;
  $("checkin-video").hidden = false;
  $("checkin-canvas").hidden = true;
  $("checkin-vivo").hidden = false;
  $("checkin-acoes-camera").hidden = false;
  $("checkin-acoes-pronta").hidden = true;
  $("checkin-proporcoes").hidden = false;
  $("btn-checkin-camera").hidden = false;
  aplicarAcessoGaleriaCheckin();
  $("checkin-status").textContent = "Aponte a câmera e tire a foto.";
}

async function abrirCameraCheckin() {
  encerrarCameraCheckin();
  aplicarEspelhoCamera();
  if (!navigator.mediaDevices?.getUserMedia) {
    mostrarErroCheckin(mensagemCameraCheckin("Este aparelho não abriu a câmera."));
    return;
  }
  try {
    checkinStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: checkinCamera }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    $("checkin-video").srcObject = checkinStream;
    await $("checkin-video").play().catch(() => {});
    aplicarEspelhoCamera();
    mostrarErroCheckin("");
  } catch {
    mostrarErroCheckin(mensagemCameraCheckin("Não foi possível abrir a câmera. Libere a câmera."));
  }
}

async function alternarCameraCheckin() {
  if (checkinFotoPronta || checkinMontando || checkinTrocandoCamera) return;
  const botao = $("btn-checkin-camera");
  const anterior = checkinCamera;
  checkinTrocandoCamera = true;
  botao.disabled = true;
  checkinCamera = cameraFrontalAtiva() ? "environment" : "user";
  try {
    await abrirCameraCheckin();
    if (!checkinStream) {
      checkinCamera = anterior;
      await abrirCameraCheckin();
      mostrarErroCheckin("Não foi possível trocar a câmera.");
    }
  } finally {
    checkinTrocandoCamera = false;
    botao.disabled = false;
  }
}

function encerrarCameraCheckin() {
  if (checkinStream) {
    checkinStream.getTracks().forEach((trilha) => trilha.stop());
    checkinStream = null;
  }
  const video = $("checkin-video");
  if (video) video.srcObject = null;
}

async function iniciarCheckin(opcoes = {}) {
  if (!opcoes.manterCamera) checkinCamera = "environment";
  mostrarErroCheckin("");
  mostrarCameraCheckin();
  atualizarRelogioCheckin();
  window.clearInterval(checkinRelogio);
  checkinRelogio = window.setInterval(atualizarRelogioCheckin, 1000);
  prepararLocalCheckin();
  await abrirCameraCheckin();
}

function encerrarCheckin() {
  window.clearInterval(checkinRelogio);
  checkinRelogio = 0;
  encerrarCameraCheckin();
  checkinFotoPronta = false;
  checkinMontando = false;
}

async function capturarCheckin(origem) {
  if (checkinMontando) return;
  checkinMontando = true;
  $("checkin-status").textContent = "Montando a foto…";
  $("btn-checkin-foto").disabled = true;
  try {
    if (!checkinLocal) await prepararLocalCheckin();
    await montarFotoCheckin(origem);
    encerrarCameraCheckin();
    mostrarFotoPronta();
    mostrarErroCheckin("");
  } catch {
    mostrarErroCheckin("Não foi possível montar a foto. Tente de novo.");
    $("checkin-status").textContent = "Aponte a câmera e tire a foto.";
  } finally {
    checkinMontando = false;
    $("btn-checkin-foto").disabled = false;
  }
}

function blobDaFoto() {
  return new Promise((resolve, reject) => {
    $("checkin-canvas").toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("blob"));
    }, "image/jpeg", 0.92);
  });
}

async function arquivoDaFoto() {
  const blob = await blobDaFoto();
  const nome = `CHECKIN_${agoraCheckin().arquivo}.jpg`;
  return { blob, nome, arquivo: new File([blob], nome, { type: "image/jpeg" }) };
}

async function salvarFotoCheckin() {
  if (!checkinFotoPronta) return;
  const botao = $("btn-checkin-salvar");
  const nomeBotao = botao.querySelector(".checkin-acao-nome");
  botao.disabled = true;
  nomeBotao.textContent = "Salvando";
  try {
    const { blob, nome } = await arquivoDaFoto();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = nome;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    $("checkin-status").textContent = "A foto foi salva no celular.";
  } catch (erro) {
    if (erro?.name !== "AbortError") {
      mostrarErroCheckin("Não foi possível salvar a foto. Tente de novo.");
    }
  } finally {
    botao.disabled = false;
    nomeBotao.textContent = "Salvar";
  }
}

async function compartilharFotoCheckin() {
  if (!checkinFotoPronta) return;
  const botao = $("btn-checkin-compartilhar");
  const nomeBotao = botao.querySelector(".checkin-acao-nome");
  botao.disabled = true;
  nomeBotao.textContent = "Enviando";
  try {
    const { arquivo } = await arquivoDaFoto();
    if (navigator.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: "Foto check-in" });
      $("checkin-status").textContent = "Foto pronta para enviar.";
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: "Foto check-in", text: "Foto check-in CBTU" });
      $("checkin-status").textContent = "Foto pronta para enviar.";
      return;
    }
    mostrarErroCheckin("Este aparelho não abre o envio. Use Salvar.");
  } catch (erro) {
    if (erro?.name !== "AbortError") {
      mostrarErroCheckin("Não foi possível enviar a foto. Tente de novo.");
    }
  } finally {
    botao.disabled = false;
    nomeBotao.textContent = "Enviar";
  }
}

async function esperarCameraPronta(video) {
  if (video.videoWidth) return true;
  await new Promise((resolve) => {
    const pronto = () => {
      video.removeEventListener("loadeddata", pronto);
      resolve();
    };
    video.addEventListener("loadeddata", pronto);
    window.setTimeout(pronto, 2500);
  });
  return Boolean(video.videoWidth);
}

$("btn-checkin-foto").addEventListener("click", async () => {
  const video = $("checkin-video");
  if (!checkinStream) await abrirCameraCheckin();
  const pronta = await esperarCameraPronta(video);
  if (!pronta) {
    mostrarErroCheckin(mensagemCameraCheckin("A câmera ainda não está pronta. Espere a imagem aparecer."));
    return;
  }
  capturarCheckin(video);
});

$("btn-checkin-outra").addEventListener("click", () => {
  iniciarCheckin({ manterCamera: true });
});

$("btn-checkin-camera").addEventListener("click", () => {
  alternarCameraCheckin();
});

$("btn-checkin-salvar").addEventListener("click", salvarFotoCheckin);
$("btn-checkin-compartilhar").addEventListener("click", compartilharFotoCheckin);

document.querySelectorAll(".checkin-proporcao").forEach((botao) => {
  botao.addEventListener("click", () => aplicarProporcaoCheckin(botao.dataset.proporcao));
});

aplicarProporcaoCheckin("3:4");

$("checkin-arquivo").addEventListener("change", async (evento) => {
  const arquivo = evento.target.files?.[0];
  evento.target.value = "";
  if (!podeUsarGaleriaCheckin()) {
    mostrarErroCheckin("A galeria está disponível só para o usuário autorizado.");
    return;
  }
  if (!arquivo) return;
  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = await carregarImagem(url, false);
    await capturarCheckin(imagem);
  } catch {
    mostrarErroCheckin("Não foi possível ler essa foto.");
  } finally {
    URL.revokeObjectURL(url);
  }
});
