(() => {
  const S = window.SITE || {};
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
    } else new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { comecar(); obs.disconnect(); } },
      { rootMargin: "150% 0px" }).observe(cine);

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
    let ultimo = -1;
    efeitos.push(() => {
      if (!perto(sec, 0.2)) return;
      const p = progressoFixo(sec);
      const chave = Math.round(p * 1000);
      if (chave === ultimo) return;
      ultimo = chave;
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
      new IntersectionObserver(([e], o) => {
        if (!e.isIntersecting) return;
        v.poster = (celular && v.dataset.posterCelular) || v.dataset.poster || "";
        o.disconnect();
      }, { rootMargin: "120% 0px" }).observe(v);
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
  const cobrir = [formEl, document.querySelector(".rodape"), ...(celular ? [document.querySelector(".palco-trilho"), ...document.querySelectorAll(".cta-palco")] : [])].filter(Boolean);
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

  /* ── Cardápio: o palco do forno ───────────────────────────────────────
     A pizza escolhida vem da boca do forno para a pá. Ao passar o mouse, ela
     se abre em fatias e a fatia apontada levanta. "Dois sabores" monta a pizza
     meia a meia na tela. A fumaça é desenhada num canvas só enquanto a seção
     está na tela. */
  const palco = document.querySelector(".forno-palco");
  if (palco) {
    const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches && !/[?&]movimento\b/.test(location.search);
    const mesa = palco.querySelector(".palco-mesa");
    const pa = palco.querySelector(".pa");
    const giro = palco.querySelector(".pa-giro");
    const pizza = palco.querySelector(".pa-pizza");
    const baseA = palco.querySelector(".pizza-base--a");
    const baseB = palco.querySelector(".pizza-base--b");
    const tag = palco.querySelector(".fatia-tag");
    const botoes = [...palco.querySelectorAll(".sabor")];
    const modos = [...palco.querySelectorAll(".modo")];
    const metades = [...palco.querySelectorAll(".metade")];
    const info = {
      tipo: palco.querySelector(".info-tipo"), nome: palco.querySelector(".info-nome"),
      desc: palco.querySelector(".info-desc"), fatias: palco.querySelector(".info-fatias"),
      tamanho: palco.querySelector(".info-tamanho"), acao: palco.querySelector(".info-acao"),
      medida: palco.querySelector(".pa-medida span"),
    };
    const caminho = (id) => `assets/cardapio/pizzas/${id}.webp`;
    const dados = Object.fromEntries(botoes.map((b) => [b.dataset.id, {
      id: b.dataset.id, tipo: b.dataset.tipo, fatias: b.dataset.fatias, tamanho: b.dataset.tamanho,
      nome: b.querySelector(".sabor-nome").textContent, desc: b.querySelector(".sabor-desc").textContent,
    }]));
    const pronto = {};
    const carregar = (id) => pronto[id] || (pronto[id] = new Promise((ok) => {
      const i = new Image(); i.onload = i.onerror = () => (i.decode ? i.decode().catch(() => {}).then(ok) : ok()); i.src = caminho(id);
    }));

    // dica com sabor, fatias e tamanho em cada pizza do trilho
    botoes.forEach((b) => {
      const d = dados[b.dataset.id];
      b.querySelector("img").classList.add("sabor-pizza");
      const dica = document.createElement("span");
      dica.className = "sabor-dica";
      dica.innerHTML = `<strong></strong>${d.fatias} fatias · ${d.tamanho}`;
      dica.querySelector("strong").textContent = d.nome;
      b.append(dica);
    });

    /* 8 fatias, cortadas na perspectiva da foto (elipse da pizza dentro do recorte) */
    const CX = 50, CY = 48.5, RX = 46.3 * 1.09, RY = 42.2 * 1.09, N = 8;
    const fatias = [];
    for (let k = 0; k < N; k++) {
      const a0 = -90 + k * (360 / N), a1 = a0 + 360 / N, meio = (a0 + a1) / 2;
      const pts = [`${CX}% ${CY}%`];
      for (let a = a0; a <= a1 + 0.01; a += 3) {
        const r = (a * Math.PI) / 180;
        pts.push(`${(CX + RX * Math.cos(r)).toFixed(2)}% ${(CY + RY * Math.sin(r)).toFixed(2)}%`);
      }
      const el = document.createElement("div");
      el.className = "fatia";
      const m = (meio * Math.PI) / 180;
      el.style.setProperty("--dx", Math.cos(m).toFixed(3));
      el.style.setProperty("--dy", (Math.sin(m) * 0.9).toFixed(3));
      const img = document.createElement("img");
      img.alt = ""; img.style.clipPath = `polygon(${pts.join(",")})`;
      el.append(img);
      pizza.append(el);
      // fatias 0..3 ficam à direita (metade b), 4..7 à esquerda (metade a)
      fatias.push({ el, img, lado: k < N / 2 ? "b" : "a", meio });
    }

    let modo = "salgada";
    let atual = { a: "01-margherita-burrata", b: "01-margherita-burrata" };
    let escolhendo = "b";
    let ocupado = Promise.resolve();

    const pintar = (lado, id) => {
      fatias.forEach((f) => { if (f.lado === lado) f.img.src = caminho(id); });
      (lado === "a" ? baseA : baseB).src = caminho(id);
    };
    const mostrarInfo = () => {
      const a = dados[atual.a], b = dados[atual.b], dois = modo === "dois";
      info.tipo.textContent = dois ? "Dois sabores" : a.tipo === "doce" ? "Doce" : "Salgada";
      info.nome.textContent = dois ? "Meia a meia, do seu jeito" : a.nome;
      info.desc.textContent = a.desc;
      info.fatias.textContent = a.fatias; info.tamanho.textContent = a.tamanho; info.medida.textContent = a.tamanho;
      metades.forEach((m) => {
        m.querySelector("strong").textContent = dados[atual[m.dataset.lado]].nome;
        m.classList.toggle("escolhendo", m.dataset.lado === escolhendo);
      });
      fatias.forEach((f) => f.el.classList.toggle("alvo", dois && f.lado === escolhendo));
      const dicaEl = palco.querySelector(".palco-dica"), naoPaira = !matchMedia("(hover: hover)").matches;
      if (dicaEl) dicaEl.textContent = dois
        ? (naoPaira ? "Toque no lado da pizza e escolha o sabor da metade" : "Clique no lado da pizza e escolha o sabor da metade")
        : (naoPaira ? "Toque na pizza para ver as fatias" : "Passe o mouse sobre a pizza para ver as fatias");
      botoes.forEach((bt) => bt.setAttribute("aria-pressed", String(dois ? bt.dataset.id === atual.a || bt.dataset.id === atual.b : bt.dataset.id === atual.a)));
      if (S.whatsapp && info.acao) {
        const num = String(S.whatsapp.numero || "").replace(/\D/g, "");
        const sabor = dois && a.id !== b.id ? `meia ${a.nome} e meia ${b.nome}` : a.nome;
        info.acao.href = `https://wa.me/${num}?text=${encodeURIComponent(`Olá! Quero reservar uma mesa na La Pizza Artesanal e provar a pizza ${sabor}.`)}`;
      }
    };

    /* a pizza vem para a frente: sai da boca do forno (ao fundo, menor) e pousa na pá */
    // com "reduzir movimento" ligado no sistema, a troca vira só um esmaecer suave
    const animar = (el, quadros, opc) => {
      if (!el.animate) return Promise.resolve();
      if (calmo) quadros = quadros.map(({ transform, ...q }) => q);
      return el.animate(quadros, opc).finished.catch(() => {});
    };
    const trocar = (lados, id) => {
      ocupado = ocupado.then(async () => {
        await carregar(id);
        const alvo = fatias.filter((f) => lados.includes(f.lado));
        pizza.classList.add("montando");
        await Promise.all(alvo.map((f, i) => animar(f.el, [{ opacity: 1 }, { opacity: 0, transform: "translateY(-4%) scale(0.96)" }],
          { duration: 560, delay: i * 40, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" })));
        lados.forEach((l) => pintar(l, id));
        const doLado = lados.length === 1;
        await Promise.all(alvo.map((f, i) => {
          // cada fatia pousa devagar na pá, uma depois da outra
          const de = doLado
            ? `translate(${f.lado === "a" ? -22 : 22}%, -8%) scale(0.92)`
            : `translate(${(Math.cos((f.meio * Math.PI) / 180) * 7).toFixed(2)}%, ${(Math.sin((f.meio * Math.PI) / 180) * 5 - 9).toFixed(2)}%) scale(0.9)`;
          return animar(f.el, [
            { opacity: 0, transform: de },
            { opacity: 1, offset: 0.55 },
            { opacity: 1, transform: "translate(0, 0) scale(1)" },
          ], { duration: doLado ? 1500 : 1700, delay: i * (doLado ? 190 : 150), easing: "cubic-bezier(.22,.61,.36,1)", fill: "backwards" })
            .then(() => f.el.getAnimations && f.el.getAnimations().forEach((x) => x.cancel()));
        }));
        pizza.classList.remove("montando");
        animar(pizza, [{ transform: "translateY(0)" }, { transform: "translateY(0.6%)" }, { transform: "translateY(0)" }], { duration: 700, easing: "cubic-bezier(.4,0,.2,1)" });
        vapor.rajada();
      });
      return ocupado;
    };

    const escolher = (id) => {
      if (modo === "dois") {
        const lado = escolhendo;
        if (atual[lado] === id) return;
        atual[lado] = id;
        escolhendo = lado === "a" ? "b" : "a";
        mostrarInfo();
        trocar([lado], id);
      } else {
        if (atual.a === id && atual.b === id) return;
        atual = { a: id, b: id };
        mostrarInfo();
        trocar(["a", "b"], id);
      }
    };

    const filtrar = () => {
      botoes.forEach((b) => { b.parentElement.hidden = modo !== "dois" && b.dataset.tipo !== modo; });
      if (trilho) { trilho.scrollLeft = 0; atualizarSetas(); }
    };
    modos.forEach((t) => t.addEventListener("click", () => {
      if (t.dataset.modo === modo) return;
      modo = t.dataset.modo;
      modos.forEach((x) => x.setAttribute("aria-selected", String(x === t)));
      palco.classList.toggle("modo-dois", modo === "dois");
      filtrar();
      if (modo === "dois") {
        // começa meia a meia: o sabor atual à esquerda e outro à direita, montando na frente do cliente
        const outro = botoes.find((b) => b.dataset.id !== atual.a && b.dataset.tipo === "salgada").dataset.id;
        atual.b = outro; escolhendo = "b";
        mostrarInfo(); trocar(["b"], outro);
        escolhendo = "b";
      } else {
        const primeiro = (dados[atual.a].tipo === modo ? atual.a : botoes.find((b) => b.dataset.tipo === modo).dataset.id);
        atual.b = "";
        escolher(primeiro);
      }
    }));
    metades.forEach((m) => m.addEventListener("click", () => { escolhendo = m.dataset.lado; mostrarInfo(); }));
    botoes.forEach((b) => b.addEventListener("click", () => escolher(b.dataset.id)));

    // carrossel: setas para ir aos próximos sabores (aparecem quando os sabores não cabem na tela)
    const trilho = palco.querySelector(".palco-trilho");
    const carrossel = palco.querySelector(".palco-carrossel");
    const [setaAntes, setaDepois] = palco.querySelectorAll(".carrossel-seta");
    const atualizarSetas = () => {
      const rola = trilho.scrollWidth > trilho.clientWidth + 4;
      carrossel.classList.toggle("rola", rola);
      setaAntes.disabled = trilho.scrollLeft < 8;
      setaDepois.disabled = trilho.scrollLeft + trilho.clientWidth > trilho.scrollWidth - 8;
      trilho.classList.toggle("poucos", botoes.filter((b) => !b.parentElement.hidden).length < 3);
    };
    const passo = () => Math.max(trilho.clientWidth * 0.66, 120);
    setaAntes.addEventListener("click", () => trilho.scrollBy({ left: -passo(), behavior: "smooth" }));
    setaDepois.addEventListener("click", () => trilho.scrollBy({ left: passo(), behavior: "smooth" }));
    trilho.addEventListener("scroll", atualizarSetas, { passive: true });
    addEventListener("resize", atualizarSetas);
    // trilho: as pizzas crescem e giram conforme o mouse passa (como uma lupa)
    if (!calmo && matchMedia("(hover: hover)").matches) {
      const imgs = botoes.map((b) => b.querySelector(".sabor-pizza"));
      trilho.addEventListener("pointermove", (e) => imgs.forEach((im) => {
        const r = im.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const t = Math.max(0, 1 - Math.abs(dx) / 260);
        const s = t * t;
        im.style.transform = `translateY(${(-16 * s).toFixed(1)}px) scale(${(1 + 0.32 * s).toFixed(3)}) rotate(${(dx / 260 * -14 * t).toFixed(2)}deg)`;
      }));
      trilho.addEventListener("pointerleave", () => imgs.forEach((im) => (im.style.transform = "")));
    }

    // pizza na pá: inclina com o mouse, abre em fatias e levanta a fatia apontada
    let erguida = -1;
    const soltar = () => {
      pizza.classList.remove("cortada"); tag.classList.remove("visivel");
      fatias.forEach((f) => f.el.classList.remove("erguida")); erguida = -1;
    };
    mesa.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = pizza.getBoundingClientRect();
      const cx = r.left + r.width * CX / 100, cy = r.top + r.height * CY / 100;
      const nx = (e.clientX - cx) / (r.width * RX / 100), ny = (e.clientY - cy) / (r.height * RY / 100);
      const dentro = nx * nx + ny * ny < 1.05;
      pizza.classList.toggle("cortada", dentro);
      if (!dentro) { tag.classList.remove("visivel"); fatias.forEach((f) => f.el.classList.remove("erguida")); erguida = -1; return; }
      let ang = (Math.atan2(ny, nx) * 180) / Math.PI + 90;
      if (ang < 0) ang += 360;
      const k = Math.floor(ang / (360 / N)) % N;
      if (modo === "dois") {
        const lado = fatias[k].lado;
        fatias.forEach((f) => f.el.classList.toggle("erguida", f.lado === lado));
        if (k !== erguida) {
          erguida = k;
          const d = dados[lado === "a" ? atual.a : atual.b];
          tag.textContent = `${d.nome} · clique para trocar a metade ${lado === "a" ? "esquerda" : "direita"}`;
        }
      } else if (k !== erguida) {
        erguida = k;
        fatias.forEach((f, i) => f.el.classList.toggle("erguida", i === k));
        const d = dados[fatias[k].lado === "a" ? atual.a : atual.b];
        tag.textContent = modo === "dois"
          ? `${d.nome} · clique para trocar a metade ${fatias[k].lado === "a" ? "esquerda" : "direita"}`
          : `${d.nome} · fatia ${k + 1} de ${N}`;
      }
      const m = mesa.getBoundingClientRect();
      const x = e.clientX - m.left, aEsquerda = x > m.width * 0.45;
      tag.style.transform = `translate(${Math.round(aEsquerda ? x - tag.offsetWidth - 18 : x + 18)}px, ${Math.round(e.clientY - m.top - 46)}px)`;
      tag.classList.add("visivel");
    });
    mesa.addEventListener("pointerleave", soltar);
    // dois sabores: clicar (ou tocar) no lado esquerdo ou direito da pizza escolhe qual metade recebe o sabor
    const ladoDoPonto = (e) => {
      const r = pizza.getBoundingClientRect();
      const cx = r.left + r.width * CX / 100, cy = r.top + r.height * CY / 100;
      const nx = (e.clientX - cx) / (r.width * RX / 100), ny = (e.clientY - cy) / (r.height * RY / 100);
      if (nx * nx + ny * ny > 1.1) return "";
      return nx < 0 ? "a" : "b";
    };
    mesa.addEventListener("click", (e) => {
      if (modo !== "dois") return;
      const lado = ladoDoPonto(e);
      if (!lado) return;
      escolhendo = lado;
      mostrarInfo();
      tag.textContent = `Agora escolha o sabor da metade ${lado === "a" ? "esquerda" : "direita"}`;
      const m = mesa.getBoundingClientRect();
      tag.style.transform = `translate(${Math.round(Math.max(0, Math.min(e.clientX - m.left - 40, m.width - Math.min(250, m.width * 0.64))))}px, ${Math.round(Math.max(0, e.clientY - m.top - 70))}px)`;
      tag.classList.add("visivel");
      clearTimeout(mesa._tag); mesa._tag = setTimeout(() => tag.classList.remove("visivel"), 2200);
      if (celular && trilho) trilho.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    // no celular: um toque na pizza mostra o corte por um instante
    mesa.addEventListener("click", (e) => {
      if (matchMedia("(hover: hover)").matches || modo === "dois") return;
      pizza.classList.add("cortada");
      clearTimeout(mesa._t); mesa._t = setTimeout(() => pizza.classList.remove("cortada"), 1600);
    });

    /* ── Vapor: nuvens brancas suaves que sobem da pizza ── */
    const vapor = (() => {
      const cv = palco.querySelector(".palco-fumaca");
      const ctx = cv.getContext("2d");
      const sprites = [1, 2, 3].map((n) => { const i = new Image(); i.src = `assets/cardapio/fumaca-${n}.webp`; return i; });
      let parts = [], ligado = false, raf = 0, ultimo = 0, quente = 0, dpr = 1, W = 0, H = 0;
      const medir = () => {
        dpr = Math.min(devicePixelRatio || 1, 2);
        W = cv.clientWidth; H = cv.clientHeight;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      };
      const nascer = (forte) => {
        const r = pizza.getBoundingClientRect(), m = cv.getBoundingClientRect();
        const cx = r.left - m.left + r.width * CX / 100, cy = r.top - m.top + r.height * CY / 100;
        // nasce só na borda (a massa quente), mais na metade de trás, para não cobrir o recheio
        const rx = r.width * RX / 100 * 0.86, ry = r.height * RY / 100 * 0.86;
        const a = -Math.PI * (0.02 + Math.random() * 0.96) + (Math.random() < 0.25 ? Math.PI : 0), d = 0.9 + Math.random() * 0.1;
        const pz = r.width;
        parts.push({
          x: cx + Math.cos(a) * rx * d, y: cy + Math.sin(a) * ry * d - pz * 0.02,
          vy: -(0.14 + Math.random() * 0.2) * pz / 520, vx: (Math.random() - 0.5) * 0.12,
          t: 0, vida: 2600 + Math.random() * 2400, tam: pz * (0.07 + Math.random() * 0.06), cresce: 1.4 + Math.random() * 1.1,
          giro: Math.random() * 6.28, vgiro: (Math.random() - 0.5) * 0.0009, alfa: (forte ? 0.2 : 0.13) * (0.6 + Math.random() * 0.4),
          s: sprites[(Math.random() * 3) | 0], fase: Math.random() * 6.28,
        });
      };
      const passo = (agora) => {
        const dt = Math.min(50, agora - (ultimo || agora)); ultimo = agora;
        const ritmo = (agora < quente ? 0.07 : 0.022) * (calmo ? 0.5 : 1);
        if (Math.random() < ritmo * dt / 16) nascer(agora < quente);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "screen";
        parts = parts.filter((p) => p.t < p.vida);
        for (const p of parts) {
          p.t += dt;
          const u = p.t / p.vida;
          p.y += p.vy * dt / 16; p.x += (p.vx + Math.sin(p.fase + p.t / 700) * 0.18) * dt / 16;
          p.giro += p.vgiro * dt;
          const tam = p.tam * (1 + u * p.cresce);
          const a = p.alfa * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.4);
          if (!p.s.complete || a <= 0) continue;
          ctx.globalAlpha = a;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.giro);
          ctx.drawImage(p.s, -tam / 2, -tam * 0.65, tam, tam * 1.3);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        raf = ligado ? requestAnimationFrame(passo) : 0;
      };
      const ligar = (sim) => {
        ligado = sim;
        if (sim && !raf) { medir(); ultimo = 0; raf = requestAnimationFrame(passo); }
      };
      new IntersectionObserver(([e]) => ligar(e.isIntersecting), { rootMargin: "80px 0px" }).observe(mesa);
      addEventListener("resize", () => ligado && medir());
      return {
        rajada() {
          if (!ligado) return;
          quente = performance.now() + (calmo ? 1200 : 2600);
          for (let i = 0; i < (calmo ? 2 : 4); i++) nascer(true);
        },
      };
    })();

    // carrega as fotos dos sabores quando o cardápio se aproxima
    new IntersectionObserver(([e], obs) => {
      if (!e.isIntersecting) return;
      obs.disconnect();
      Object.keys(dados).forEach(carregar);
    }, { rootMargin: "600px 0px" }).observe(palco);

    const acordar = () => {
      const cena = palco.querySelector(".pa-cena");
      if (cena && cena.dataset.srcset) { cena.srcset = cena.dataset.srcset; cena.src = cena.dataset.src; }
      pintar("a", atual.a); pintar("b", atual.b);
    };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([e], o) => { if (e.isIntersecting) { acordar(); o.disconnect(); } }, { rootMargin: "150% 0px" }).observe(palco);
    } else acordar();
    const dica = palco.querySelector(".palco-dica");
    if (dica && !matchMedia("(hover: hover)").matches && modo !== "dois") dica.textContent = "Toque na pizza para ver as fatias";
    filtrar(); mostrarInfo();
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
