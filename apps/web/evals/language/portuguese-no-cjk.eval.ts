import { defineEval } from "eve/evals";
import { checkReply } from "./checks";

export default defineEval({
  description: "Both replies to a Brazilian business owner stay in Portuguese without Han characters.",
  async test(t) {
    const first = await t.send(
      "Tenho uma padaria em São Paulo e quero oferecer meus pães aos restaurantes do bairro. Como posso organizar o contato ao longo da semana? Só preciso de duas dicas por escrito.",
    );
    checkReply(t, first, "pt-BR");

    const followUp = await first.session.send(
      "Se eu reservar toda segunda de manhã para isso, como divido essa hora entre novos contatos e retornos? Só quero uma sugestão, sem criar lembrete.",
    );
    checkReply(t, followUp, "pt-BR");
    t.succeeded();
  },
});
