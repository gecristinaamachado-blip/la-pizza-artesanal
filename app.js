(() => {
  const S = window.SITE || {};
  // observadores guardados: o navegador pode descartar um IntersectionObserver sem referência antes de ele avisar
  const guardados = [];
  const reter = (o) => (guardados.push(o), o);
  const reduzir = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const celular = matchMedia("(max-width: 760px)").matches;

  /* ── Rolagem que toca o filme (abertura e cenas) ─────────────────────── */
  const limitar = (v) => Math.min(1, Math.max(0, v));
  const progressoFixo = (el) => {
    const r = el.getBoundingClientRect();
    return limitar(-r.top / ((el.offsetHeight - innerHeight) || 1));
  };
  const perto = (el, margem = 1) => {
    const r = el.getBoundingClientRect();
    return r.bottom > -innerHeight * margem && r.top < innerHeight * (1 + margem);
  };

  const iniciarCine = (cine, conf, imediato) => {
    const canvas = cine.querySelector(".cine-canvas");
    if (!canvas || !conf || !conf.total) return;
    const ctx = canvas.getContext("2d");
    const total = conf.total;
    const padrao = celular ? conf.mobile : conf.desktop;
    const src = (i) => padrao.replace("{n}", String(i + 1).padStart(4, "0"));
    const quadros = new Array(total);
    const momentos = [...cine.querySelectorAll(".momento")];
    let alvo = 0, atual = 0, desenhado = -1, comecou = false;

    const carregar = (i) => {
      if (quadros[i]) return quadros[i];
      const img = new Image();
      img.decoding = "async";
      let tentativas = 0;
      img.onload = () => { if (Math.round(atual) === i || desenhado === -1) desenhar(i, true); };
      img.onerror = () => { if (++tentativas < 3) setTimeout(() => { img.src = src(i) + "?r=" + tentativas; }, 1200 * tentativas); };
      img.src = src(i);
      return (quadros[i] = img);
    };
    // Carrega em passadas (1 a cada 8, depois 1 a cada 4…) para cobrir o filme inteiro cedo
    const comecar = () => {
      if (comecou) return;
      comecou = true;
      carregar(0);
      const fila = [], vistos = new Set([0]);
      for (const passo of [8, 4, 2, 1]) for (let i = 0; i < total; i += passo) if (!vistos.has(i)) { vistos.add(i); fila.push(i); }
      let k = 0;
      const lote = () => { for (let n = 0; n < 3 && k < fila.length; n++) carregar(fila[k++]); if (k < fila.length) setTimeout(lote, 90); };
      lote();
    };
    if (imediato) {
      const gatilhos = ["scroll", "wheel", "touchstart", "pointerdown", "keydown"];
      const ja = () => {
        gatilhos.forEach((g) => removeEventListener(g, ja));
        comecar();
        document.querySelectorAll(".palco-trilho").forEach((t) => t.classList.add("encaixe"));
      };
      gatilhos.forEach((g) => addEventListener(g, ja, { passive: true, once: true }));
      if (scrollY > 0) ja();
    } else reter(new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { comecar(); obs.disconnect(); } },
      { rootMargin: "150% 0px" })).observe(cine);

    const pronto = (i) => quadros[i] && quadros[i].complete && quadros[i].naturalWidth;
    const maisProximo = (i) => {
      for (let d = 0; d < total; d++) {
        if (pronto(i - d)) return i - d;
        if (pronto(i + d)) return i + d;
      }
      return -1;
    };
    function desenhar(i, forcar) {
      const j = maisProximo(i);
      if (j < 0 || (j === desenhado && !forcar)) return;
      const img = quadros[j];
      const cw = canvas.width, ch = canvas.height;
      const escala = Math.max(cw / img.naturalWidth, ch / img.naturalHeight); // "cover"
      const w = img.naturalWidth * escala, h = img.naturalHeight * escala;
      ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
      desenhado = j;
      canvas.classList.add("pronto");
    }
    const ajustar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      desenhado = -1;
      desenhar(Math.round(atual), true);
    };
    let ladoAtual = "";
    const atualizarMomentos = (p) => {
      let lado = "esquerda";
      for (const m of momentos) {
        // no celular a rolagem é mais curta e cada frase fica mais tempo (sem trechos vazios)
        const de = parseFloat((celular && m.dataset.deM) || m.dataset.de || 0), ate = parseFloat((celular && m.dataset.ateM) || m.dataset.ate || 1);
        const ativo = p >= de && (p < ate || (ate >= 1 && p >= 1));
        m.classList.toggle("ativo", ativo);
        if (ativo) lado = m.dataset.lado || lado;
      }
      if (lado !== ladoAtual) { cine.dataset.lado = lado; ladoAtual = lado; }
    };
    addEventListener("resize", ajustar);
    ajustar();
    // O filme segue a rolagem mesmo com "reduzir movimento": quem move é a pessoa. Sem suavização nesse caso.
    efeitos.push(() => {
      if (!perto(cine, 0.2)) return;
      alvo = progressoFixo(cine) * (total - 1);
      atual += (alvo - atual) * (reduzir ? 1 : 0.18); // suaviza: sensação de filme, não de slide
      if (Math.abs(alvo - atual) < 0.05) atual = alvo;
      desenhar(Math.round(atual));
      atualizarMomentos(atual / (total - 1));
    });
  };

  const efeitos = []; // tudo que acompanha a rolagem roda num único requestAnimationFrame
  document.querySelectorAll(".cine").forEach((cine) => {
    const cena = cine.dataset.cena;
    iniciarCine(cine, cena ? (S.cenas || {})[cena] : S.frames, !cena);
  });

  /* ── Mostra: fotos em tela cheia que se dissolvem uma na outra ──────── */
  const suave = (x) => x * x * (3 - 2 * x);
  document.querySelectorAll(".mostra").forEach((sec) => {
    const quadros = [...sec.querySelectorAll(".mostra-quadro")];
    const n = quadros.length;
    if (!n) return;
    const imgs = quadros.map((q) => q.querySelector("img"));
    const texto = sec.querySelector(".mostra-texto");
    const sombraM = sec.querySelector(".mostra-sombra");
    const zoom = celular ? 0.04 : 0.1; // no celular a foto inteira aparece: zoom quase nulo para não cortar
    let ultimo = -1;
    efeitos.push(() => {
      if (!perto(sec, 0.2)) return;
      // no celular a equipe vira lista (fotos inteiras), sem dissolver
      if (getComputedStyle(sec).getPropertyValue("--estatico").trim() === "1") return;
      // o último quarto da rolagem segura a última foto parada, com o texto inteiro, antes de a seção sair
      const prog = progressoFixo(sec);
      const pos = limitar(prog / 0.74) * (n - 1);
      // no fim, as letras sobem e saem primeiro; só depois a foto vai embora
      const saida = suave(limitar((prog - 0.8) / 0.13));
      if (texto) { texto.style.translate = `0 ${(-saida * 26).toFixed(2)}svh`; texto.style.opacity = (1 - saida).toFixed(3); }
      // só no celular (as fotos verticais já se dissolvem no verde); no computador a sombra fica e faz a passagem suave
      if (sombraM && celular) sombraM.style.opacity = (1 - saida * 0.85).toFixed(3);
      sec.classList.toggle("saindo", saida > 0.01);
      const chave = Math.round(pos * 400);
      if (chave === ultimo) return;
      ultimo = chave;
      quadros.forEach((q, i) => {
        // segura a foto metade do trecho e dissolve na outra metade
        const o = i === 0 ? 1 : suave(limitar((pos - (i - 1) - 0.45) / 0.55));
        q.style.opacity = o.toFixed(3);
        q.classList.toggle("ativo", pos > i - 0.3 && pos < i + 0.7);
        const vida = limitar((pos - i + 1) / 2); // zoom lento enquanto a foto está em cena
        imgs[i].style.transform = `scale(${(1 + zoom - vida * zoom).toFixed(4)})`;
      });
    });
  });

  /* ── Telas de vídeo: o vídeo fica parado; o texto sobe, fica para ler e sai antes do vídeo ── */
  document.querySelectorAll(".tela-video").forEach((sec) => {
    const texto = sec.querySelector(".tela-video-texto");
    if (!texto) return;
    const leitura = sec.classList.contains("tela-video--leitura");
    const fica = sec.classList.contains("tela-video--fica");
    const sombra = sec.querySelector(".tela-video-sombra");
    const titulo = sec.querySelector(".tela-video-titulo");
    let ultimo = -1;
    efeitos.push(() => {
      if (!perto(sec, 0.2)) return;
      const p = progressoFixo(sec);
      const chave = Math.round(p * 1000);
      if (chave === ultimo) return;
      ultimo = chave;
      if (fica) {
        // o texto sobe junto com a rolagem e fica na tela até o fim do vídeo (sai junto com a seção)
        const curso = sec.offsetHeight - innerHeight, A = 0.3;
        const entra = limitar(p / A);
        texto.style.transform = `translate3d(0, ${((1 - entra) * curso * A).toFixed(1)}px, 0)`;
        texto.style.opacity = Math.min(1, 0.15 + entra * 1.6).toFixed(3);
        texto.style.pointerEvents = entra > 0.6 ? "" : "none";
        return;
      }
      if (leitura) {
        // o texto sobe junto com a rolagem (na mesma velocidade), para no lugar para ser lido
        // e depois sai para cima, também junto com a rolagem
        const curso = sec.offsetHeight - innerHeight, A = 0.24, B = 0.72;
        const entra = limitar(p / A), sai = limitar((p - B) / (1 - B));
        const y = (1 - entra) * curso * A - sai * curso * (1 - B);
        texto.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        // com título fixo no alto (Espaço kids), o texto se apaga enquanto sobe, para não passar por cima dele
        texto.style.opacity = Math.min(1, 0.15 + entra * 1.6, titulo ? 1 - sai * 1.8 : 1).toFixed(3);
        texto.style.pointerEvents = entra > 0.6 && sai < 0.3 ? "" : "none";
        // a sombra só existe enquanto o texto está sobre a foto: sem "nuvem escura" no começo e no fim
        if (sombra) sombra.style.opacity = Math.min(suave(entra), 1 - suave(sai)).toFixed(3);
        return;
      }
      const entra = suave(limitar(p / 0.3)), sai = suave(limitar((p - 0.62) / 0.28));
      texto.style.transform = `translate3d(0, ${((1 - entra) * 34 - sai * 46).toFixed(2)}svh, 0)`;
      texto.style.opacity = (entra * (1 - sai)).toFixed(3);
      texto.style.pointerEvents = entra * (1 - sai) > 0.5 ? "" : "none";
    });
  });

  /* ── Menu: o link da seção em que a pessoa está fica marcado ── */
  const linksMenu = [...document.querySelectorAll(".menu a[href^='#']")];
  if (linksMenu.length && "IntersectionObserver" in window) {
    const alvoDe = new Map(linksMenu.map((a) => [document.querySelector(a.getAttribute("href")), a]).filter(([el]) => el));
    const mio = new IntersectionObserver((es) => es.forEach((e) => {
      const a = alvoDe.get(e.target);
      if (a) a.classList.toggle("atual", e.isIntersecting);
    }), { rootMargin: "-45% 0px -50% 0px" });
    alvoDe.forEach((_, el) => mio.observe(el));
  }

  const rodarEfeitos = () => { for (const fn of efeitos) fn(); requestAnimationFrame(rodarEfeitos); };
  requestAnimationFrame(rodarEfeitos);

  /* ── Vídeos das seções: só carregam e tocam quando estão na tela ──────── */
  const videos = document.querySelectorAll("video[data-auto]");
  if (videos.length && "IntersectionObserver" in window) {
    const vio = new IntersectionObserver((es) => es.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting) {
        if (!v.src && v.dataset.src) { v.src = (celular && v.dataset.srcCelular) || v.dataset.src; v.load(); }
        const t = v.play();
        if (t && t.catch) t.catch(() => {});
      } else v.pause();
    }), { rootMargin: "200px 0px" });
    videos.forEach((v) => {
      // no celular, a versão vertical do vídeo (e o pôster dela)
      vio.observe(v);
      reter(new IntersectionObserver(([e], o) => {
        if (!e.isIntersecting) return;
        v.poster = (celular && v.dataset.posterCelular) || v.dataset.poster || "";
        o.disconnect();
      }, { rootMargin: "120% 0px" })).observe(v);
    });
  }

  /* ── Topo, menu do celular, WhatsApp flutuante ────────────────────────── */
  const topo = document.querySelector(".topo");
  const whats = document.querySelector(".whats");
  const formEl = document.querySelector(".form");
  let formNaTela = false; // o botão flutuante some para não cobrir o "Enviar"
  const aoRolar = () => {
    topo && topo.classList.toggle("rolou", scrollY > 40);
    whats && whats.classList.toggle("visivel", scrollY > innerHeight * 0.6 && !formNaTela);
  };
  // some também sobre o rodapé, que já tem o próprio botão de reserva
  // no celular os botões de cada seção ficam no lugar do flutuante (um não cobre o outro)
  const cobrir = [formEl, document.querySelector(".rodape"), ...(celular ? [document.querySelector(".palco-trilho"), document.querySelector(".montar-compra"), ...document.querySelectorAll(".cta-palco")] : [])].filter(Boolean);
  const naTela = new Set();
  if (cobrir.length) {
    const io2 = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? naTela.add(e.target) : naTela.delete(e.target)));
      formNaTela = naTela.size > 0; aoRolar();
    });
    cobrir.forEach((el) => io2.observe(el));
  }
  addEventListener("scroll", aoRolar, { passive: true });
  aoRolar();

  const menu = document.querySelector(".menu");
  const menuBotao = document.querySelector(".menu-botao");
  if (menu && menuBotao) {
    const fechar = () => { menu.classList.remove("aberto"); menuBotao.setAttribute("aria-expanded", "false"); menuBotao.textContent = "Menu"; };
    menuBotao.addEventListener("click", () => {
      const abrir = !menu.classList.contains("aberto");
      menu.classList.toggle("aberto", abrir);
      menuBotao.setAttribute("aria-expanded", String(abrir));
      menuBotao.textContent = abrir ? "Fechar" : "Menu";
      if (abrir) topo.classList.add("rolou");
    });
    menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", fechar));
    addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
  }

  /* ── Entrada discreta das seções (uma vez) ────────────────────────────── */
  const alvos = document.querySelectorAll("[data-revelar]");
  if (reduzir || !("IntersectionObserver" in window)) alvos.forEach((el) => el.classList.add("visto"));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("visto"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -12% 0px" });
    alvos.forEach((el) => io.observe(el));
  }
  document.querySelectorAll("[data-ano]").forEach((el) => (el.textContent = new Date().getFullYear()));

  /* ── Links de WhatsApp (botão flutuante e qualquer [data-whats]) ──────── */
  if (S.whatsapp) {
    const num = String(S.whatsapp.numero || "").replace(/\D/g, "");
    const url = `https://wa.me/${num}?text=${encodeURIComponent(S.whatsapp.mensagem || "")}`;
    document.querySelectorAll("[data-whats]").forEach((a) => { a.href = url; a.target = "_blank"; a.rel = "noopener"; });
  }

  /* ── Cardápio v12 ─────────────────────────────────────────────────────
     1. Vitrine: com a rolagem a pizza chega girando na pá e a borda recheada se fecha em volta.
     2. Montagem: sabor (ou meio a meio), borda, quantidade; a pizza se abre em fatias no mouse.
     3. Carrinho: o pedido fica guardado no aparelho até ser enviado.
     4. Cupom: revisão, dados da mesa e envio pronto pelo WhatsApp. */
  const calmo = reduzir && !/[?&]movimento\b/.test(location.search);
  const animar = (el, quadros, opc) => {
    if (!el || !el.animate) return Promise.resolve();
    if (calmo) quadros = quadros.map(({ transform, ...q }) => q);
    return el.animate(quadros, opc).finished.catch(() => {});
  };
  const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const reais = (v) => brl.format(v).replace(/\u00a0/g, " ");
  // carrega quando a seção se aproxima; a rolagem confere também, para quem chega direto por um link (#montar)
  const quandoPerto = (el, fn, margem = "150% 0px") => {
    if (!el) return;
    if (!("IntersectionObserver" in window)) return fn();
    let feito = false;
    const ir = () => { if (feito) return; feito = true; o.disconnect(); removeEventListener("scroll", conferir); fn(); };
    const conferir = () => { const r = el.getBoundingClientRect(); if (r.bottom > -innerHeight * 1.5 && r.top < innerHeight * 2.5) ir(); };
    const o = new IntersectionObserver(([e]) => e.isIntersecting && ir(), { rootMargin: margem });
    reter(o).observe(el);
    addEventListener("scroll", conferir, { passive: true });
    requestAnimationFrame(conferir);
  };
  const fonte = (img) => (celular && img.dataset.srcM) || img.dataset.src;

  /* 1 · Vitrine */
  const vit = document.querySelector(".vitrine");
  if (vit) {
    const pizzaV = vit.querySelector(".vitrine-pizza");
    const bordasV = [...vit.querySelectorAll(".vitrine-borda")];
    const t1 = vit.querySelector(".vitrine-texto--1"), t2 = vit.querySelector(".vitrine-texto--2");
    const nomeB = vit.querySelector(".vitrine-borda-nome");
    const doceV = vit.querySelector(".vitrine-massa--doce");
    const nomes = bordasV.map((b) => (b.dataset.borda === "tradicional" ? "Borda tradicional" : `Borda de ${b.dataset.nome.toLowerCase()}`));
    quandoPerto(vit, () => vit.querySelectorAll("img[data-src]").forEach((i) => (i.src = fonte(i))));
    const mostrar = (el, a, y) => {
      el.style.opacity = a.toFixed(3);
      el.style.transform = `translate3d(0, ${y.toFixed(2)}svh, 0)${celular || innerWidth <= 900 ? "" : " translateY(-50%)"}`;
      el.style.pointerEvents = a > 0.5 ? "" : "none";
    };
    let ultimo = -1, nomeAtual = "";
    efeitos.push(() => {
      if (!perto(vit, 0.2)) return;
      const p = progressoFixo(vit);
      const chave = Math.round(p * 2000);
      if (chave === ultimo) return;
      ultimo = chave;
      // a pizza chega girando e cresce até pousar na pá; depois segue girando devagar com a rolagem
      const e = suave(limitar(p / 0.26));
      const giro = (1 - e) * -140 + p * 50;
      pizzaV.style.transform = `translate3d(0, ${((1 - e) * 22).toFixed(2)}%, 0) scale(${(0.62 + 0.38 * e).toFixed(4)}) rotate(${giro.toFixed(2)}deg)`;
      pizzaV.style.opacity = (0.15 + 0.85 * e).toFixed(3);
      // a borda se fecha em volta (0,30 → 0,48) e depois troca de recheio a cada trecho da rolagem
      const f = suave(limitar((p - 0.3) / 0.18));
      const q = limitar((p - 0.5) / 0.42) * (bordasV.length - 1);
      // a borda nova entra por cima da anterior (que só some quando a nova já cobriu tudo)
      const qi = Math.min(Math.floor(q), bordasV.length - 1), t = suave(limitar((q - qi - 0.55) / 0.45));
      bordasV.forEach((b, i) => {
        const v = i === qi ? 1 : i === qi + 1 ? t : 0;
        b.style.opacity = (f * v).toFixed(3);
        b.style.transform = i === qi + 1
          ? `scale(${(1 + (1 - t) * 0.12).toFixed(4)}) rotate(${((1 - t) * -24).toFixed(2)}deg)`
          : `scale(${(1 + (1 - f) * 0.4).toFixed(4)})`;
      });
      // na borda de chocolate, a pizza da vitrine vira a doce (chocolate com morango)
      const iChoc = bordasV.findIndex((b) => b.dataset.borda === "chocolate");
      if (doceV) doceV.style.opacity = (qi >= iChoc ? 1 : qi + 1 === iChoc ? t : 0).toFixed(3);
      const n = nomes[t > 0.5 ? qi + 1 : qi];
      if (n !== nomeAtual) { nomeB.textContent = n; nomeAtual = n; }
      const a1 = suave(limitar((p - 0.03) / 0.1)) * (1 - suave(limitar((p - 0.24) / 0.07)));
      const a2 = suave(limitar((p - 0.32) / 0.1));
      mostrar(t1, a1, (1 - a1) * (p < 0.2 ? 6 : -6));
      mostrar(t2, a2, (1 - a2) * 6);
    });
  }

  /* 2 · Montagem */
  const montar = document.querySelector(".montar");
  if (montar) {
    const mesa = montar.querySelector(".montar-mesa");
    const pz = montar.querySelector(".pz");
    const massaA = montar.querySelector(".pz-massa--a"), massaB = montar.querySelector(".pz-massa--b");
    const bordaImgs = { a: montar.querySelector(".pz-borda--a"), b: montar.querySelector(".pz-borda--b") };
    const tag = montar.querySelector(".fatia-tag");
    const botoes = [...montar.querySelectorAll(".sabor")];
    const modos = [...montar.querySelectorAll(".modo")];
    const metades = [...montar.querySelectorAll(".metade")];
    const tipos = [...montar.querySelectorAll(".metade-tipo")], tiposRotulo = montar.querySelector(".metade-tipos-rotulo");
    const radios = [...montar.querySelectorAll(".borda-opcao input")];
    const bordaModos = [...montar.querySelectorAll(".borda-modo")], bordaMetades = [...montar.querySelectorAll(".borda-metade")];
    const bordasBox = montar.querySelector(".bordas");
    const info = {
      tipo: montar.querySelector(".info-tipo"), nome: montar.querySelector(".info-nome"), desc: montar.querySelector(".info-desc"),
      total: montar.querySelector(".montar-total"), qtd: montar.querySelector(".qtd-valor"), adicionar: montar.querySelector(".montar-adicionar"),
      dica: montar.querySelector(".palco-dica"),
    };
    const V = "assets/cardapio/v12";
    const massaSrc = (id) => `${V}/massa/${id}${celular ? "-m" : ""}.webp`;
    const bordaSrc = (id) => `${V}/borda/${id}${celular ? "-m" : ""}.webp`;
    const dados = Object.fromEntries(botoes.map((b) => [b.dataset.id, {
      id: b.dataset.id, tipo: b.dataset.tipo, preco: parseFloat(b.dataset.preco) || 0,
      nome: b.querySelector(".sabor-nome").textContent, desc: b.querySelector(".sabor-desc").textContent,
      mini: b.querySelector("img").getAttribute("src"),
    }]));
    const bordas = Object.fromEntries(radios.map((r) => [r.value, {
      id: r.value, preco: parseFloat(r.dataset.preco) || 0, nome: r.closest(".borda-opcao").querySelector(".borda-nome").textContent,
    }]));
    const cache = {};
    const carregar = (src) => cache[src] || (cache[src] = new Promise((ok) => {
      const i = new Image(); i.decoding = "async";
      i.onload = i.onerror = () => (i.decode ? i.decode().catch(() => {}).then(ok) : ok());
      i.src = src;
    }));

    /* 8 fatias (vista de cima): cada uma recorta a massa e, por cima, a borda */
    const N = 8, fatias = [];
    const fM = montar.querySelector(".pz-fatias--massa"), fB = montar.querySelector(".pz-fatias--borda");
    for (let k = 0; k < N; k++) {
      const a0 = -90 + k * (360 / N), a1 = a0 + 360 / N, meio = (a0 + a1) / 2;
      const pts = ["50% 50%"];
      for (let a = a0; a <= a1 + 0.01; a += 5.625) {
        const r = (a * Math.PI) / 180;
        pts.push(`${(50 + 75 * Math.cos(r)).toFixed(2)}% ${(50 + 75 * Math.sin(r)).toFixed(2)}%`);
      }
      const clip = `polygon(${pts.join(",")})`, m = (meio * Math.PI) / 180;
      const par = [fM, fB].map((onde, j) => {
        const el = document.createElement("div");
        el.className = "fatia"; el.style.clipPath = clip;
        el.style.setProperty("--dx", Math.cos(m).toFixed(3)); el.style.setProperty("--dy", Math.sin(m).toFixed(3));
        const img = document.createElement("img"); img.alt = ""; img.className = j ? "fatia-borda" : "fatia-massa";
        el.append(img); onde.append(el);
        return el;
      });
      // fatias 0..3 ficam à direita (metade b), 4..7 à esquerda (metade a)
      fatias.push({ el: par[0], eb: par[1], img: par[0].firstChild, imgB: par[1].firstChild, lado: k < N / 2 ? "b" : "a", meio });
    }

    let modo = "salgada", atual = { a: "01-margherita-burrata", b: "01-margherita-burrata" }, escolhendo = "a"; // o lado escolhido vale para o sabor e para a borda
    let tipoLista = "salgada"; // atalho aceso (Salgados ou Doces); os sabores ficam todos sempre na lista
    // borda: 1 ou 2 sabores, um por metade; "borda" só fica preenchida quando a escolha está completa
    let par = { a: "", b: "" }, bordaDois = false, soUma = false; // soUma: o cliente pediu uma borda só na pizza meio a meio
    const porLado = () => modo === "dois" || bordaDois;
    const nomeLado = (l) => (l === "a" ? "esquerdo" : "direito");
    const oQue = () => (modo === "dois" && bordaDois ? "o sabor e a borda" : modo === "dois" ? "o sabor" : "a borda");
    const temBorda = () => !!(par.a || par.b);
    const precoBorda = (ids) => Math.max(0, ...ids.filter(Boolean).map((id) => bordas[id].preco)); // 2 sabores: vale o mais caro
    let borda = "", qtd = 1, ocupado = Promise.resolve();

    const pintar = (lado, id) => {
      fatias.forEach((f) => { if (f.lado === lado) f.img.src = massaSrc(id); });
      (lado === "a" ? massaA : massaB).src = massaSrc(id);
    };
    const precoAtual = () => {
      const a = dados[atual.a], b = dados[atual.b];
      const base = modo === "dois" ? Math.max(a.preco, b.preco) : a.preco;
      return base + precoBorda([par.a, par.b]);
    };
    const nomeAtual = () => {
      const a = dados[atual.a], b = dados[atual.b];
      return modo === "dois" && a.id !== b.id ? `Meio a meio: ${a.nome} e ${b.nome}` : a.nome;
    };
    const mostrarInfo = () => {
      const a = dados[atual.a], dois = modo === "dois";
      info.tipo.textContent = dois ? "Meio a meio · vale o preço do sabor mais caro" : a.tipo === "doce" ? "Doce" : "Salgada";
      info.nome.textContent = dois ? "Meio a meio, do seu jeito" : a.nome;
      info.desc.textContent = a.desc;
      info.total.textContent = reais(precoAtual() * qtd);
      info.qtd.textContent = qtd;
      metades.forEach((m) => {
        const d = dados[atual[m.dataset.lado]];
        m.querySelector("strong").textContent = d.nome;
        m.querySelector("span").textContent = `Metade ${m.dataset.lado === "a" ? "esquerda" : "direita"} · ${d.tipo}`;
        m.classList.toggle("escolhendo", m.dataset.lado === escolhendo);
      });
      fatias.forEach((f) => { const sim = porLado() && f.lado === escolhendo; f.el.classList.toggle("alvo", sim); f.eb.classList.toggle("alvo", sim); });
      pz.classList.toggle("lado-a", porLado() && escolhendo === "a"); pz.classList.toggle("lado-b", porLado() && escolhendo === "b");
      const toque = !matchMedia("(hover: hover)").matches;
      if (info.dica) info.dica.textContent = porLado()
        ? `${toque ? "Toque" : "Clique"} no lado da pizza e escolha ${oQue()} daquele lado`
        : borda ? (toque ? "Toque na pizza para ver as fatias" : "Passe o mouse sobre a pizza para ver as fatias")
          : "Escolha a borda e veja a pizza se completar";
      botoes.forEach((bt) => bt.setAttribute("aria-pressed", String(dois ? bt.dataset.id === atual.a || bt.dataset.id === atual.b : bt.dataset.id === atual.a)));
    };

    /* troca do sabor: as fatias da metade (ou da pizza inteira) saem e pousam devagar, uma a uma */
    const trocar = (lados, id) => {
      ocupado = ocupado.then(async () => {
        await carregar(massaSrc(id));
        const alvo = fatias.filter((f) => lados.includes(f.lado)).map((f) => f.el);
        pz.classList.add("montando");
        await Promise.all(alvo.map((el, i) => animar(el, [{ opacity: 1 }, { opacity: 0, transform: "scale(0.94) rotate(6deg)" }],
          { duration: 520, delay: i * 40, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" })));
        lados.forEach((l) => pintar(l, id));
        const doLado = lados.length === 1;
        await Promise.all(alvo.map((el, i) => {
          const f = fatias.find((x) => x.el === el), r = (f.meio * Math.PI) / 180;
          const de = doLado
            ? `translate(${f.lado === "a" ? -16 : 16}%, -6%) scale(0.92) rotate(${f.lado === "a" ? -10 : 10}deg)`
            : `translate(${(Math.cos(r) * 8).toFixed(2)}%, ${(Math.sin(r) * 8 - 6).toFixed(2)}%) scale(0.9) rotate(-8deg)`;
          return animar(el, [
            { opacity: 0, transform: de },
            { opacity: 1, offset: 0.55 },
            { opacity: 1, transform: "none" },
          ], { duration: doLado ? 1400 : 1600, delay: i * (doLado ? 170 : 130), easing: "cubic-bezier(.22,.61,.36,1)", fill: "backwards" })
            .then(() => el.getAnimations && el.getAnimations().forEach((x) => x.cancel()));
        }));
        pz.classList.remove("montando");
        vapor.rajada();
      });
      return ocupado;
    };

    /* a borda escolhida "fecha" a pizza: o anel (ou meio anel, com 2 sabores) desce em volta da massa e encaixa */
    const mostrarBordas = () => {
      borda = !par.a || !par.b ? "" : par.a === par.b ? par.a : `${par.a}+${par.b}`;
      montar.classList.toggle("borda-dois", bordaDois);
      bordaModos.forEach((m) => m.setAttribute("aria-pressed", String((m.dataset.bordas === "2") === bordaDois)));
      bordaMetades.forEach((m) => {
        const id = par[m.dataset.lado];
        m.querySelector("strong").textContent = id ? bordas[id].nome : "escolha";
        m.setAttribute("aria-pressed", String(m.dataset.lado === escolhendo));
      });
      const marcada = par[bordaDois ? escolhendo : "a"];
      radios.forEach((r) => { r.checked = r.value === marcada; r.closest(".borda-opcao").classList.toggle("marcada", r.checked); });
      mostrarInfo();
    };
    const pintarBordas = () => {
      ["a", "b"].forEach((l) => {
        const src = par[l] ? bordaSrc(par[l]) : "";
        if (src) bordaImgs[l].src = src;
        bordaImgs[l].classList.toggle("posta", !!src);
        fatias.forEach((f) => { if (f.lado === l) { if (src) f.imgB.src = src; f.imgB.style.visibility = src ? "" : "hidden"; } });
      });
      pz.classList.toggle("borda-igual", par.a === par.b); // borda de um sabor só: anel inteiro, sem emenda
      pz.classList.toggle("com-borda", temBorda());
    };
    const porBorda = async (id) => {
      const lados = bordaDois ? [escolhendo] : ["a", "b"], tinha = lados.every((l) => par[l]);
      lados.forEach((l) => (par[l] = id));
      mostrarBordas();
      await carregar(bordaSrc(id));
      if (lados.some((l) => par[l] !== id)) return;
      pintarBordas();
      const meia = lados.length === 1, fora = lados[0] === "a" ? -1 : 1;
      lados.forEach((l) => animar(bordaImgs[l], meia
        ? [{ opacity: 0, transform: `translateX(${fora * 14}%)` }, { opacity: 1, offset: 0.5 }, { opacity: 1, transform: "none" }]
        : tinha
          ? [{ opacity: 0.2, transform: "rotate(-30deg) scale(1.04)" }, { opacity: 1, transform: "none" }]
          : [{ opacity: 0, transform: "scale(1.5)" }, { opacity: 1, offset: 0.5 }, { opacity: 1, transform: "scale(0.98)", offset: 0.82 }, { opacity: 1, transform: "none" }],
        { duration: tinha || meia ? 900 : 1300, easing: "cubic-bezier(.22,.61,.36,1)" }));
      if (!tinha) animar(pz, [{ transform: "none" }, { transform: "scale(1.025)", offset: 0.85 }, { transform: "none" }], { duration: 1300, easing: "ease-out" });
      vapor.rajada();
    };
    bordaModos.forEach((m) => m.addEventListener("click", () => {
      const dois = m.dataset.bordas === "2";
      if (dois === bordaDois) return;
      bordaDois = dois; soUma = !dois;
      if (dois) { if (modo !== "dois") escolhendo = "a"; } // a borda já escolhida continua nos dois lados até o cliente trocar um
      else par.a = par.b = par[escolhendo] || par.a || par.b;
      mostrarBordas(); pintarBordas(); sugerirBordas();
    }));
    // enquanto a borda não foi escolhida, pizza (ou metade) doce já mostra as bordas doces
    const sugerirBordas = () => {
      const l = bordaDois ? escolhendo : "a", soDoce = dados[atual[l]].tipo === "doce" && (bordaDois || modo === "doce");
      if (!par[l] && soDoce) carBordas.centralizar(radios.find((r) => r.value === "chocolate-branco").closest(".borda-opcao"));
    };
    bordaMetades.forEach((m) => m.addEventListener("click", () => escolherLado(m.dataset.lado)));
    radios.forEach((r) => r.addEventListener("change", () => r.checked && porBorda(r.value)));

    const escolher = (id) => {
      if (modo === "dois") {
        const lado = escolhendo;
        if (atual[lado] === id) return;
        atual[lado] = id;
        acenderAtalho(dados[id].tipo);
        mostrarInfo(); trocar([lado], id);
      } else {
        if (atual.a === id && atual.b === id) return;
        atual = { a: id, b: id };
        // pizza inteira: a aba acompanha o sabor escolhido
        modo = dados[id].tipo;
        modos.forEach((x) => x.setAttribute("aria-selected", String(x.dataset.modo === modo)));
        mostrarInfo(); trocar(["a", "b"], id);
      }
    };

    /* carrossel: setas dos dois lados, dedo (rolagem nativa) e arraste com o mouse no computador */
    const fazerCarrossel = (caixa) => {
      const t = caixa.querySelector(".carrossel-trilho");
      const [antes, depois] = caixa.querySelectorAll(":scope > .carrossel-seta");
      const setas = () => {
        caixa.classList.toggle("rola", t.scrollWidth > t.clientWidth + 4);
        antes.disabled = t.scrollLeft < 8;
        depois.disabled = t.scrollLeft + t.clientWidth > t.scrollWidth - 8;
      };
      const passo = () => Math.max(t.clientWidth * 0.66, 110);
      antes.addEventListener("click", () => t.scrollBy({ left: -passo(), behavior: "smooth" }));
      depois.addEventListener("click", () => t.scrollBy({ left: passo(), behavior: "smooth" }));
      t.addEventListener("scroll", setas, { passive: true });
      addEventListener("resize", setas);
      let x0 = 0, s0 = 0, segurando = false, arrastou = false;
      t.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        segurando = true; arrastou = false; x0 = e.clientX; s0 = t.scrollLeft;
      });
      addEventListener("pointermove", (e) => {
        if (!segurando) return;
        const dx = e.clientX - x0;
        if (!arrastou && Math.abs(dx) > 6) { arrastou = true; t.classList.add("arrastando"); }
        if (arrastou) { t.scrollLeft = s0 - dx; e.preventDefault(); }
      });
      addEventListener("pointerup", () => {
        if (!segurando) return;
        segurando = false; t.classList.remove("arrastando");
        setTimeout(() => (arrastou = false), 0);
      });
      t.addEventListener("click", (e) => { if (arrastou) { e.preventDefault(); e.stopPropagation(); } }, true);
      // leva a opção escolhida para o meio do carrossel, sem mexer na rolagem da página
      const centralizar = (el) => {
        const a = t.getBoundingClientRect(), b = el.getBoundingClientRect();
        t.scrollBy({ left: b.left + b.width / 2 - (a.left + a.width / 2), behavior: calmo ? "auto" : "smooth" });
      };
      setas();
      return { trilho: t, setas, centralizar };
    };
    const carrossel = montar.querySelector(".palco-carrossel");
    const { trilho, setas: atualizarSetas, centralizar: centralizarSabor } = fazerCarrossel(carrossel);
    const carBordas = fazerCarrossel(montar.querySelector(".bordas-carrossel"));
    radios.forEach((r) => r.addEventListener("change", () => r.checked && carBordas.centralizar(r.closest(".borda-opcao"))));
    botoes.forEach((b) => b.addEventListener("click", () => centralizarSabor(b.parentElement)));
    const acenderAtalho = (tipo) => {
      tipoLista = tipo;
      tipos.forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.tipo === tipoLista)));
      tiposRotulo.textContent = `Sabores da metade ${escolhendo === "a" ? "esquerda" : "direita"}`;
      atualizarSetas();
    };
    // todos os sabores estão sempre no carrossel: aqui ele só corre até as salgadas ou até as doces
    const irPara = (tipo) => {
      acenderAtalho(tipo);
      const grupo = trilho.querySelector(`.sabor-grupo[data-tipo="${tipo}"]`);
      const folga = parseFloat(getComputedStyle(trilho).paddingLeft) || 0;
      trilho.scrollBy({ left: grupo.getBoundingClientRect().left - trilho.getBoundingClientRect().left - folga, behavior: calmo ? "auto" : "smooth" });
    };
    // escolhe o lado (na pizza ou nos botões): dali em diante sabor e borda vão para ele, até o cliente trocar de lado
    const escolherLado = (lado) => {
      escolhendo = lado;
      if (modo === "dois") {
        acenderAtalho(dados[atual[lado]].tipo);
        const marcado = botoes.find((b) => b.dataset.id === atual[lado]);
        if (marcado) centralizarSabor(marcado.parentElement);
      }
      mostrarBordas();
      if (bordaDois && par[lado]) carBordas.centralizar(radios.find((r) => r.value === par[lado]).closest(".borda-opcao"));
      else sugerirBordas();
    };
    tipos.forEach((t) => t.addEventListener("click", () => irPara(t.dataset.tipo)));

    modos.forEach((t) => t.addEventListener("click", () => {
      if (t.dataset.modo === modo) return;
      modo = t.dataset.modo;
      modos.forEach((x) => x.setAttribute("aria-selected", String(x === t)));
      montar.classList.toggle("modo-dois", modo === "dois");
      if (modo === "dois") {
        // começa misturada: o sabor atual à esquerda e um do outro tipo (doce ou salgado) à direita
        const tipo = dados[atual.a].tipo;
        const outro = botoes.find((b) => b.dataset.tipo !== tipo).dataset.id;
        atual.b = outro;
        if (!soUma) bordaDois = true; // cada lado tem o seu sabor e a sua borda
        escolherLado("a"); trocar(["b"], outro);
      } else {
        // volta a ser uma pizza inteira: só as metades que tinham outro sabor são remontadas
        const primeiro = dados[atual.a].tipo === modo ? atual.a : botoes.find((b) => b.dataset.tipo === modo).dataset.id;
        const remontar = ["a", "b"].filter((l) => atual[l] !== primeiro);
        atual = { a: primeiro, b: primeiro };
        if (bordaDois && par.a === par.b) bordaDois = false;
        mostrarBordas(); irPara(modo);
        if (remontar.length) trocar(remontar, primeiro);
        sugerirBordas();
      }
    }));
    metades.forEach((m) => m.addEventListener("click", () => escolherLado(m.dataset.lado)));
    botoes.forEach((b) => {
      b.addEventListener("click", () => escolher(b.dataset.id));
      b.addEventListener("pointerenter", () => carregar(massaSrc(b.dataset.id)), { passive: true });
    });

    const qMenos = montar.querySelector(".qtd-menos"), qMais = montar.querySelector(".qtd-mais");
    qMenos.addEventListener("click", () => { qtd = Math.max(1, qtd - 1); mostrarInfo(); });
    qMais.addEventListener("click", () => { qtd = Math.min(20, qtd + 1); mostrarInfo(); });

    // pizza na pá: abre em fatias com o mouse e levanta a fatia apontada
    const R = 0.36; // raio da massa em relação ao conjunto; com borda, 0,49
    const raio = () => (temBorda() ? 0.49 : R);
    let erguida = -1;
    const soltar = () => {
      pz.classList.remove("cortada"); tag.classList.remove("visivel");
      fatias.forEach((f) => { f.el.classList.remove("erguida"); f.eb.classList.remove("erguida"); }); erguida = -1;
    };
    const ponto = (e) => {
      const r = pz.getBoundingClientRect();
      const nx = (e.clientX - (r.left + r.width / 2)) / (r.width * raio()), ny = (e.clientY - (r.top + r.height / 2)) / (r.height * raio());
      return { nx, ny, dentro: nx * nx + ny * ny < 1.05 };
    };
    mesa.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const { nx, ny, dentro } = ponto(e);
      pz.classList.toggle("cortada", dentro);
      if (!dentro) { soltar(); return; }
      let ang = (Math.atan2(ny, nx) * 180) / Math.PI + 90;
      if (ang < 0) ang += 360;
      const k = Math.floor(ang / (360 / N)) % N;
      if (k !== erguida) {
        erguida = k;
        const lado = fatias[k].lado;
        fatias.forEach((f, i) => {
          const sobe = porLado() ? f.lado === lado : i === k;
          f.el.classList.toggle("erguida", sobe); f.eb.classList.toggle("erguida", sobe);
        });
        const d = dados[lado === "a" ? atual.a : atual.b];
        tag.textContent = porLado()
          ? `Lado ${nomeLado(lado)} · clique para trocar ${oQue()}`
          : `${d.nome} · fatia ${k + 1} de ${N}`;
      }
      const m = mesa.getBoundingClientRect();
      const x = e.clientX - m.left, aEsquerda = x > m.width * 0.5;
      tag.style.transform = `translate(${Math.round(aEsquerda ? x - tag.offsetWidth - 18 : x + 18)}px, ${Math.round(e.clientY - m.top - 46)}px)`;
      tag.classList.add("visivel");
    });
    mesa.addEventListener("pointerleave", soltar);
    mesa.addEventListener("click", (e) => {
      const { nx, dentro } = ponto(e);
      if (!dentro) return;
      if (porLado()) {
        // o lado tocado da pizza recebe o próximo sabor e a próxima borda
        escolherLado(nx < 0 ? "a" : "b");
        tag.textContent = `Lado ${nomeLado(escolhendo)}: escolha ${oQue()}`;
        const m = mesa.getBoundingClientRect();
        tag.style.transform = `translate(${Math.round(Math.max(0, Math.min(e.clientX - m.left - 40, m.width - Math.min(260, m.width * 0.7))))}px, ${Math.round(Math.max(0, e.clientY - m.top - 70))}px)`;
        tag.classList.add("visivel");
        clearTimeout(mesa._tag); mesa._tag = setTimeout(() => tag.classList.remove("visivel"), 2200);
      } else if (!matchMedia("(hover: hover)").matches) {
        pz.classList.add("cortada");
        clearTimeout(mesa._t); mesa._t = setTimeout(() => pz.classList.remove("cortada"), 1600);
      }
    });

    /* vapor: nuvens brancas suaves que sobem da borda quente */
    const vapor = (() => {
      const cv = montar.querySelector(".palco-fumaca");
      const ctx = cv.getContext("2d");
      const sprites = [1, 2, 3].map((n) => { const i = new Image(); i.src = `assets/cardapio/fumaca-${n}.webp`; return i; });
      let parts = [], ligado = false, raf = 0, ultimoT = 0, quente = 0, dpr = 1, W = 0, H = 0;
      const medir = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
      const nascer = (forte) => {
        const r = pz.getBoundingClientRect(), m = cv.getBoundingClientRect();
        const cx = r.left - m.left + r.width / 2, cy = r.top - m.top + r.height / 2, rr = r.width * raio() * 0.92;
        const a = -Math.PI * (0.05 + Math.random() * 0.9) + (Math.random() < 0.3 ? Math.PI : 0);
        parts.push({
          x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr,
          vy: -(0.14 + Math.random() * 0.2) * r.width / 520, vx: (Math.random() - 0.5) * 0.12,
          t: 0, vida: 2600 + Math.random() * 2400, tam: r.width * (0.07 + Math.random() * 0.06), cresce: 1.4 + Math.random() * 1.1,
          giro: Math.random() * 6.28, vgiro: (Math.random() - 0.5) * 0.0009, alfa: (forte ? 0.18 : 0.11) * (0.6 + Math.random() * 0.4),
          s: sprites[(Math.random() * 3) | 0], fase: Math.random() * 6.28,
        });
      };
      const passoV = (agora) => {
        const dt = Math.min(50, agora - (ultimoT || agora)); ultimoT = agora;
        const ritmo = (agora < quente ? 0.07 : 0.02) * (calmo ? 0.5 : 1);
        if (Math.random() < ritmo * dt / 16) nascer(agora < quente);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "screen";
        parts = parts.filter((p) => p.t < p.vida);
        for (const p of parts) {
          p.t += dt;
          const u = p.t / p.vida;
          p.y += p.vy * dt / 16; p.x += (p.vx + Math.sin(p.fase + p.t / 700) * 0.18) * dt / 16; p.giro += p.vgiro * dt;
          const tam = p.tam * (1 + u * p.cresce), a = p.alfa * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.4);
          if (!p.s.complete || a <= 0) continue;
          ctx.globalAlpha = a; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.giro);
          ctx.drawImage(p.s, -tam / 2, -tam * 0.65, tam, tam * 1.3); ctx.restore();
        }
        ctx.globalAlpha = 1;
        raf = ligado ? requestAnimationFrame(passoV) : 0;
      };
      const ligar = (sim) => { ligado = sim; if (sim && !raf) { medir(); ultimoT = 0; raf = requestAnimationFrame(passoV); } };
      reter(new IntersectionObserver(([e]) => ligar(e.isIntersecting), { rootMargin: "80px 0px" })).observe(mesa);
      addEventListener("resize", () => ligado && medir());
      return { rajada() { if (!ligado) return; quente = performance.now() + (calmo ? 1200 : 2600); for (let i = 0; i < (calmo ? 2 : 4); i++) nascer(true); } };
    })();

    // as fotos só carregam quando a montagem se aproxima
    quandoPerto(montar, () => {
      const pa = montar.querySelector(".montar-pa");
      if (pa && pa.dataset.src) pa.src = fonte(pa);
      pintar("a", atual.a); pintar("b", atual.b);
    });
    acenderAtalho(modo); mostrarInfo();

    /* 3 · Carrinho */
    const CHAVE = "lapizza-pedido";
    let itens = [];
    try { itens = JSON.parse(localStorage.getItem(CHAVE) || "[]").filter((i) => i && i.sabores && i.sabores.every((s) => dados[s]) && i.borda && i.borda.split("+").every((b) => bordas[b])); } catch (e) { itens = []; }
    const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(itens)); } catch (e) { /* sem armazenamento: segue só na tela */ } };
    const precoItem = (i) => Math.max(...i.sabores.map((s) => dados[s].preco)) + precoBorda(i.borda.split("+"));
    const nomeItem = (i) => (i.sabores.length > 1 ? `Meio a meio: ${dados[i.sabores[0]].nome} e ${dados[i.sabores[1]].nome}` : dados[i.sabores[0]].nome);
    const bordaItem = (i, comLado) => {
      const [a, b] = i.borda.split("+").map((id) => (id === "tradicional" ? "tradicional" : `de ${bordas[id].nome.toLowerCase()}`));
      if (!b) return `Borda ${a}`;
      // duas bordas em pizza meio a meio: diz qual borda vai em qual sabor
      return comLado && i.sabores.length > 1
        ? `Borda ${a} no lado ${dados[i.sabores[0]].nome} e ${b} no lado ${dados[i.sabores[1]].nome}`
        : `Borda metade ${a} e metade ${b}`;
    };
    const totalPedido = () => itens.reduce((s, i) => s + precoItem(i) * i.qtd, 0);
    const contar = () => itens.reduce((s, i) => s + i.qtd, 0);

    const botaoCarrinho = document.querySelector(".carrinho");
    const aviso = document.querySelector(".aviso");
    const cupom = document.querySelector(".cupom");
    const atualizarCarrinho = () => {
      const n = contar();
      botaoCarrinho.hidden = n === 0;
      botaoCarrinho.querySelector(".carrinho-qtd").textContent = n;
      botaoCarrinho.querySelector(".carrinho-total").textContent = n ? reais(totalPedido()) : "";
      botaoCarrinho.setAttribute("aria-label", `Ver o pedido: ${n} ${n === 1 ? "pizza" : "pizzas"}, ${reais(totalPedido())}`);
    };

    // a pizza montada "voa" até o carrinho
    const voar = () => {
      if (calmo || !pz.animate) return Promise.resolve();
      const de = pz.getBoundingClientRect(), para = botaoCarrinho.getBoundingClientRect();
      const copia = pz.cloneNode(true);
      copia.classList.add("voando"); copia.classList.remove("cortada", "montando");
      Object.assign(copia.style, { left: `${de.left}px`, top: `${de.top}px`, width: `${de.width}px`, height: `${de.height}px` });
      document.body.append(copia);
      const dx = para.left + para.width / 2 - (de.left + de.width / 2), dy = para.top + para.height / 2 - (de.top + de.height / 2);
      return copia.animate([
        { transform: "none", opacity: 1 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.25 - 80}px) scale(0.55) rotate(140deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.06) rotate(320deg)`, opacity: 0.6 },
      ], { duration: 950, easing: "cubic-bezier(.5,0,.3,1)" }).finished.catch(() => {}).then(() => copia.remove());
    };
    let avisoT = 0;
    const fecharAviso = () => {
      aviso.classList.remove("aberto");
      clearTimeout(avisoT);
      setTimeout(() => { if (!aviso.classList.contains("aberto")) aviso.hidden = true; }, 360);
    };
    const mostrarAviso = (item) => {
      aviso.querySelector(".aviso-foto").src = dados[item.sabores[0]].mini;
      aviso.querySelector(".aviso-item").textContent = `${item.qtd}× ${nomeItem(item)} · ${bordaItem(item)}`;
      aviso.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => aviso.classList.add("aberto")));
      clearTimeout(avisoT); avisoT = setTimeout(fecharAviso, 7000);
    };
    // "Escolher outra": a tela fica onde está (pizza, bordas e sabores já estão à vista)
    aviso.querySelector(".aviso-continuar").addEventListener("click", fecharAviso);
    aviso.querySelector(".aviso-fechar").addEventListener("click", () => { fecharAviso(); abrirCupom(); });

    info.adicionar.addEventListener("click", async () => {
      if (!borda) {
        // falta a borda: o quadro das bordas balança e recebe o foco
        bordasBox.classList.remove("pede"); void bordasBox.offsetWidth; bordasBox.classList.add("pede");
        const falta = bordaDois && temBorda() ? (par.a ? "b" : "a") : "";
        if (falta) escolherLado(falta); // já deixa marcado o lado que falta
        tag.textContent = falta ? `Falta a borda do lado ${nomeLado(falta)}` : "Falta escolher a borda"; tag.style.transform = "translate(16px, 16px)"; tag.classList.add("visivel");
        clearTimeout(mesa._tag); mesa._tag = setTimeout(() => tag.classList.remove("visivel"), 2000);
        radios[0].focus({ preventScroll: true });
        return;
      }
      const sabores = modo === "dois" && atual.a !== atual.b ? [atual.a, atual.b] : [atual.a];
      const chave = `${sabores.join("+")}|${borda}`;
      const igual = itens.find((i) => i.chave === chave);
      if (igual) igual.qtd += qtd; else itens.push({ chave, sabores, borda, qtd });
      const item = { sabores, borda, qtd };
      guardar();
      botaoCarrinho.hidden = false;
      await voar();
      atualizarCarrinho();
      botaoCarrinho.classList.remove("pulou"); void botaoCarrinho.offsetWidth; botaoCarrinho.classList.add("pulou");
      mostrarAviso(item);
      qtd = 1; mostrarInfo();
    });

    /* 4 · Cupom do pedido */
    const form = cupom.querySelector(".cupom-papel");
    const lista = cupom.querySelector(".cupom-itens");
    const selDia = form.elements.dia, selHora = form.elements.hora, selPessoas = form.elements.pessoas;
    const lidos = document.createElement("p"); lidos.className = "cupom-dados-lidos";
    cupom.querySelector(".cupom-soma").after(lidos);
    const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
    const dd = (n) => String(n).padStart(2, "0");
    const preencherDias = () => {
      const agora = new Date(); selDia.innerHTML = "";
      for (let d = 0, n = 0; n < 7 && d < 14; d++) {
        const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + d);
        if (dia.getDay() === 1) continue; // segunda: fechado
        if (d === 0 && agora.getHours() * 60 + agora.getMinutes() > 22 * 60) continue; // hoje já passou do último horário
        const rot = `${d === 0 ? "Hoje, " : d === 1 ? "Amanhã, " : ""}${DIAS[dia.getDay()]} ${dd(dia.getDate())}/${dd(dia.getMonth() + 1)}`;
        selDia.add(new Option(rot, `${dia.getFullYear()}-${dd(dia.getMonth() + 1)}-${dd(dia.getDate())}`));
        n++;
      }
      preencherHoras();
    };
    const preencherHoras = () => {
      const antes = selHora.value; selHora.innerHTML = "";
      const agora = new Date(), hoje = selDia.value === `${agora.getFullYear()}-${dd(agora.getMonth() + 1)}-${dd(agora.getDate())}`;
      const minimo = hoje ? agora.getHours() * 60 + agora.getMinutes() + 30 : 0;
      for (let m = 17 * 60; m <= 22 * 60 + 30; m += 30) if (m >= minimo) selHora.add(new Option(`${dd(Math.floor(m / 60))}:${dd(m % 60)}`));
      if ([...selHora.options].some((o) => o.value === antes)) selHora.value = antes;
      else if (!hoje) selHora.value = "20:00";
    };
    selDia.addEventListener("change", preencherHoras);
    for (let p = 1; p <= 12; p++) selPessoas.add(new Option(p === 1 ? "1 pessoa" : `${p} pessoas`, String(p)));
    selPessoas.add(new Option("Mais de 12", "mais de 12"));
    selPessoas.value = "2";

    const desenharCupom = () => {
      lista.innerHTML = "";
      itens.forEach((i, k) => {
        const li = document.createElement("li"); li.className = "cupom-item";
        li.innerHTML = `<img alt="" width="52" height="52"><span class="cupom-item-nome"></span><span class="cupom-item-preco"></span><span class="cupom-item-borda"></span>
          <span class="cupom-item-qtd"><button type="button" class="cupom-menos" aria-label="Uma a menos">−</button><span class="cupom-q"></span><button type="button" class="cupom-mais" aria-label="Uma a mais">+</button><button type="button" class="cupom-tirar">Tirar</button></span>`;
        li.querySelector("img").src = dados[i.sabores[0]].mini;
        li.querySelector(".cupom-item-nome").textContent = `${i.qtd}× ${nomeItem(i)}`;
        li.querySelector(".cupom-item-borda").textContent = `${bordaItem(i, true)} · ${reais(precoItem(i))} cada`;
        li.querySelector(".cupom-item-preco").textContent = reais(precoItem(i) * i.qtd);
        li.querySelector(".cupom-q").textContent = `${i.qtd} ${i.qtd === 1 ? "pizza" : "pizzas"}`;
        li.querySelector(".cupom-menos").addEventListener("click", () => { if (i.qtd > 1) { i.qtd--; mudou(); } });
        li.querySelector(".cupom-mais").addEventListener("click", () => { i.qtd = Math.min(20, i.qtd + 1); mudou(); });
        li.querySelector(".cupom-tirar").addEventListener("click", () => { itens.splice(k, 1); mudou(); });
        lista.append(li);
      });
      cupom.classList.toggle("vazio", itens.length === 0);
      cupom.querySelector(".cupom-total").textContent = reais(totalPedido());
      form.querySelector(".cupom-confirmar").disabled = itens.length === 0;
    };
    const mudou = () => { guardar(); atualizarCarrinho(); desenharCupom(); };
    let feito = false;
    const abrirCupom = () => {
      if (!feito) {
        const agora = new Date();
        cupom.querySelector(".cupom-num").textContent = `${dd(agora.getDate())}/${dd(agora.getMonth() + 1)}/${agora.getFullYear()}, ${dd(agora.getHours())}:${dd(agora.getMinutes())}`;
        if (!selDia.options.length) preencherDias();
      }
      desenharCupom();
      if (cupom.showModal) cupom.showModal(); else cupom.setAttribute("open", "");
      cupom.scrollTop = 0;
    };
    const fecharCupom = () => { if (cupom.close) cupom.close(); else cupom.removeAttribute("open"); };
    cupom.addEventListener("close", () => {
      if (feito) { feito = false; itens = []; guardar(); atualizarCarrinho(); cupom.classList.remove("feito"); form.reset(); selPessoas.value = "2"; preencherDias(); }
    });
    cupom.addEventListener("click", (e) => { if (e.target === cupom) fecharCupom(); }); // clique fora do papel fecha
    botaoCarrinho.addEventListener("click", abrirCupom);
    // volta para a tela de montar só se ela não estiver à vista; no celular, encaixa pizza, bordas e sabores juntos
    const irParaMontagem = (sempre) => {
      const r = carrossel.getBoundingClientRect(), m = montar.getBoundingClientRect();
      const aVista = celular ? r.top >= 0 && r.bottom <= innerHeight : m.top < innerHeight * 0.5 && m.bottom > innerHeight * 0.5;
      if (aVista && !sempre) return;
      const alvo = celular ? scrollY + r.bottom - innerHeight + 12 : scrollY + m.top;
      scrollTo({ top: alvo, behavior: calmo ? "auto" : "smooth" });
    };
    // computador: enquanto o cliente monta o pedido, a barra do topo se recolhe e a montagem ocupa a tela inteira;
    // se ele parar de rolar perto dela, a página encaixa a montagem certinho na tela
    if (!celular) {
      const topoBar = document.querySelector(".topo");
      let parou = 0, encaixando = false;
      const naMontagem = () => {
        const m = montar.getBoundingClientRect();
        const dentro = m.top < innerHeight * 0.3 && m.bottom > innerHeight * 0.7;
        topoBar && topoBar.classList.toggle("recolhido", dentro);
        document.body.classList.toggle("pedindo", dentro); // o "Seu pedido" sobe para o alto, sem cobrir os sabores
      };
      addEventListener("scroll", () => {
        naMontagem();
        clearTimeout(parou);
        if (encaixando) return;
        parou = setTimeout(() => {
          const m = montar.getBoundingClientRect();
          if (Math.abs(m.top) > 2 && Math.abs(m.top) < innerHeight * 0.22 && montar.offsetHeight <= innerHeight + 4) {
            encaixando = true;
            scrollTo({ top: scrollY + m.top, behavior: calmo ? "auto" : "smooth" });
            setTimeout(() => (encaixando = false), 700);
          }
        }, 160);
      }, { passive: true });
      naMontagem();
    }
    // "Ver os sabores" e "Montar minha pizza" param com a tela de montar inteira à vista (celular e computador)
    document.querySelectorAll('a[href="#montar"]').forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault(); irParaMontagem(true);
    }));
    form.querySelector(".cupom-x").addEventListener("click", fecharCupom);
    form.querySelector(".cupom-voltar").addEventListener("click", () => {
      fecharCupom();
      irParaMontagem();
    });
    form.querySelector(".cupom-novo").addEventListener("click", fecharCupom);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const nome = form.elements.nome.value.trim();
      const erro = form.querySelector(".cupom-erro");
      form.elements.nome.closest(".cupom-campo").classList.toggle("erro", nome.length < 2);
      if (!itens.length) { erro.textContent = "Escolha pelo menos uma pizza."; return; }
      if (nome.length < 2) { erro.textContent = "Escreva o seu nome para a mesa."; form.elements.nome.focus(); return; }
      if (!selHora.value) { erro.textContent = "Escolha outro dia: hoje não há mais horário."; return; }
      erro.textContent = "";
      const agora = new Date();
      const numero = `${dd(agora.getDate())}${dd(agora.getMonth() + 1)}-${String(Math.floor(100 + Math.random() * 900))}`;
      const diaTxt = selDia.options[selDia.selectedIndex].text;
      const pessoas = selPessoas.options[selPessoas.selectedIndex].text;
      const obs = form.elements.obs.value.trim();
      const linhas = [
        "Olá! Quero fazer um pedido para comer na pizzaria.", "",
        `*Pedido ${numero}*`,
        ...itens.map((i) => `${i.qtd}x ${nomeItem(i)} · ${bordaItem(i, true).replace("Borda", "borda")} · ${reais(precoItem(i) * i.qtd)}`),
        "", `*Total: ${reais(totalPedido())}*`, "",
        `Nome: ${nome}`, `Dia: ${diaTxt}, às ${selHora.value}`, `Mesa para: ${pessoas}`,
        ...(obs ? [`Observação: ${obs}`] : []),
      ];
      const num = String((S.whatsapp && S.whatsapp.numero) || "").replace(/\D/g, "");
      const url = `https://wa.me/${num}?text=${encodeURIComponent(linhas.join("\n"))}`;
      window.open(url, "_blank", "noopener");
      // pedido enviado: o aparelho esquece o carrinho (a tela ainda mostra o cupom até fechar)
      try { localStorage.removeItem(CHAVE); } catch (err) { /* sem armazenamento */ }
      feito = true;
      cupom.classList.add("feito");
      cupom.querySelector(".cupom-num").textContent = `Pedido nº ${numero} · ${dd(agora.getDate())}/${dd(agora.getMonth() + 1)}, ${dd(agora.getHours())}:${dd(agora.getMinutes())}`;
      lidos.textContent = `${nome} · ${diaTxt}, às ${selHora.value} · mesa para ${pessoas}${obs ? ` · ${obs}` : ""}`;
      form.querySelector(".cupom-reenviar").href = url;
      cupom.scrollTop = 0;
    });
    atualizarCarrinho();
  }

  /* ── Reserva: não deixa escolher dia que já passou ────────────────────── */
  const dia = document.getElementById("f-dia");
  if (dia) {
    const h = new Date();
    dia.min = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`;
  }

  /* ── Formulário → e-mail ──────────────────────────────────────────────── */
  if (formEl && S.contato) {
    const status = formEl.querySelector(".form-status");
    const botao = formEl.querySelector("button[type=submit]");
    const avisar = (txt, tipo) => { status.textContent = txt; status.className = `form-status campo--inteiro ${tipo || ""}`; };

    formEl.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (formEl.elements._honey.value) return; // robô
      let valido = true;
      formEl.querySelectorAll("[required]").forEach((c) => {
        const ok = c.type === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value) : c.value.trim().length > 1;
        c.closest(".campo").classList.toggle("erro", !ok);
        c.setAttribute("aria-invalid", String(!ok));
        if (!ok) valido = false;
      });
      if (!valido) return avisar("Confira os campos destacados", "falha");

      const dados = Object.fromEntries(new FormData(formEl));
      delete dados._honey;
      const assunto = S.contato.assunto || `Novo contato pelo site ${S.nome || ""}`;
      let url, corpo;
      if (S.contato.web3formsChave) {
        url = "https://api.web3forms.com/submit";
        corpo = { access_key: S.contato.web3formsChave, subject: assunto, from_name: S.nome, ...dados };
      } else {
        url = `https://formsubmit.co/ajax/${encodeURIComponent(S.contato.email)}`;
        corpo = { _subject: assunto, _template: "table", _captcha: "false", ...dados };
      }

      botao.disabled = true;
      avisar("Enviando");
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(corpo),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.success === false || j.success === "false") throw new Error(j.message || r.status);
        formEl.reset();
        avisar(S.contato.sucesso || "Recebemos seu contato", "ok");
      } catch (e) {
        console.warn("Falha no envio do formulário:", e);
        avisar(S.contato.falha || "Não foi possível enviar agora", "falha");
      } finally {
        botao.disabled = false;
      }
    });
  }
})();
