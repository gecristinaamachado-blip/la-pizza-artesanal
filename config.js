window.SITE = {
  nome: "La Pizza Artesanal",

  whatsapp: {
    numero: "5547997822227", // só dígitos: 55 + DDD + número
    mensagem: "Olá! Quero reservar uma mesa na La Pizza Artesanal.",
  },

  contato: {
    email: "lapizza@contato.com.br",
    // Opcional: chave do Web3Forms (https://web3forms.com). Se vazio, usa FormSubmit.
    web3formsChave: "",
    assunto: "Pedido de reserva pelo site La Pizza Artesanal",
    sucesso: "Recebemos o seu pedido. A confirmação da reserva chega pelo WhatsApp.",
    falha: "Não foi possível enviar agora. Chame a gente no WhatsApp.",
  },

  frames: {
    total: 180,
    desktop: "assets/frames/desktop/f_{n}.webp",
    mobile: "assets/frames/mobile/f_{n}.webp",
  },

  // Cenas extras que tocam com a rolagem (a chave é o data-cena da seção)
  cenas: {
    corte: {
      total: 120,
      desktop: "assets/cenas/corte/desktop/f_{n}.webp",
      mobile: "assets/cenas/corte/mobile/f_{n}.webp",
    },
  },
};
