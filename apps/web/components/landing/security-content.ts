import type { InfoDocument } from "@/components/landing/legal-content";
import type { Locale } from "@/lib/locale";

/**
 * The `/security` page. Every statement comes from the product manual (knowledge/manual: data-and-privacy,
 * connected-accounts, approvals, who-can-use-waka) or the Privacy Policy; change them together.
 */
export const SECURITY: Record<Locale, InfoDocument> = {
  en: {
    kicker: "Security",
    title: "Security & trust",
    subtitle:
      "Waka works inside your team with your accounts, so it is built to keep your private things private, act only with access you already have, and ask before anything risky.",
    tocTitle: "On this page",
    sections: [
      {
        id: "private-and-team",
        heading: "Your space and the team's space",
        paragraphs: [
          "Waka keeps a private space for each member and a shared space for the team, and keeps each team apart from every other team. Team admins manage the team, not your private space: in Waka they cannot open your private files, use your private accounts, read your personal memory or read your conversations.",
        ],
        bullets: [
          "Private to you: your conversations with Waka in every chat app, your private files, your private connected accounts, your personal memory and your personal scheduled tasks. Even in a shared Slack thread, each person has their own conversation and their own pending approvals.",
          "What you post in a Slack channel or thread, and Waka's replies there, are visible to the people in that channel, like any Slack message. Keep private requests to a DM or your one-to-one chat.",
          "Shared with the team: team files, team skills, team connected accounts, team memory and team scheduled tasks.",
          "Personal memory is used only in your one-to-one chats. In Slack channels Waka uses team and channel memory, never anyone's personal memory.",
          "A Doc published with Waka is visible to team members only, until its creator or an admin makes it public.",
        ],
      },
      {
        id: "connected-accounts",
        heading: "Connected accounts",
        paragraphs: [
          "Waka uses your stores, inboxes and other services only through accounts connected on the Integrations page, and an action runs only with access those accounts already have.",
        ],
        bullets: [
          "Private accounts: any member can add one, and only that member can use, reconnect or disconnect it. Nobody else on the team can see it, admins included.",
          "Team accounts: only admins can add them. Every member can use them, and so can scheduled team tasks.",
          "Scheduled team tasks use only team accounts, never anyone's private account.",
          "Waka never switches to another kind of account on its own; if none of the kind you asked for is available, it asks first.",
          "Do not send passwords in chat. Accounts are connected on the Integrations page, and Waka does not save passwords to memory.",
        ],
      },
      {
        id: "approvals",
        heading: "Approval before risky actions",
        paragraphs: [
          "Before certain actions Waka pauses and asks. The action does not start until you answer, and it never runs if you deny it. Waka decides when to ask from fixed rules, so it cannot be talked out of asking.",
        ],
        bullets: [
          "An action a connected service marks as destructive, and any custom MCP tool not marked read-only.",
          "Creating a scheduled task (except a short personal follow-up) and cancelling one for good.",
          "Paid web data lookups above US$0.10 per call or US$0.30 per request by default, or above an approved budget.",
          "Only the person who made the request can approve it, and approving one action does not approve later ones.",
          "Scheduled runs have nobody there to approve, so an action that needs approval is refused in a scheduled run.",
        ],
      },
      {
        id: "who-can-use-waka",
        heading: "Who can use Waka",
        paragraphs: [
          "Waka works for members of your team and nobody else. Before it does anything with a message, it checks who sent it and which team they belong to; if it cannot match the sender to a member, no request runs.",
        ],
        bullets: [
          "WhatsApp and Telegram: only members who linked their account on the Chat apps page, in private chats only.",
          "Slack: people in the workspace a team admin connected. Slack guests cannot use Waka unless their verified Slack email matches an account already on the team.",
          "People from another Slack workspace, including in Slack Connect channels, cannot start a request. In a channel shared with another organization, Waka uses only that channel's memory.",
        ],
      },
      {
        id: "your-data",
        heading: "Your data",
        paragraphs: [
          "The hosted service at openwaka.com is covered by the Privacy Policy, which explains what is stored, how long it is kept and how to request account or team deletion. If your organization runs its own installation, its administrator is responsible for your data.",
          "You can forget a memory, delete Docs you created, disconnect private accounts, unlink WhatsApp or Telegram, and leave a team. Admins can delete the whole team. Unlinking WhatsApp deletes its stored conversation history, and disconnecting Slack deletes the stored Slack access.",
        ],
      },
    ],
    relatedTitle: "Related pages",
    related: [
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms of Service" },
      { href: "/support", label: "Help & Support" },
    ],
  },
  zh: {
    kicker: "安全",
    title: "安全与信任",
    subtitle: "Waka 在你的团队里、用你们的账号干活，所以它的设计是：私人的东西只归你，只用你们已有的权限做事，有风险的操作先问你。",
    tocTitle: "本页目录",
    sections: [
      {
        id: "private-and-team",
        heading: "你的空间和团队的空间",
        paragraphs: [
          "Waka 给每个成员一个私人空间，给团队一个共享空间，不同团队之间完全分开。团队管理员管理的是团队，不是你的私人空间：在 Waka 里，他们打不开你的私人文件、用不了你的私人账号、看不到你的个人记忆和你的对话。",
        ],
        bullets: [
          "只属于你：你在各个聊天应用里和 Waka 的对话、私人文件、私人连接的账号、个人记忆和个人定时任务。即使在共享的 Slack 线程里，每个人的会话和待审批请求也是各自独立的。",
          "你在 Slack 频道或线程里发的消息、以及 Waka 在那里的回复，和普通 Slack 消息一样，频道成员都能看到。私人的请求请在私信或一对一聊天里提。",
          "团队共享：团队文件、团队技能、团队账号、团队记忆和团队定时任务。",
          "个人记忆只在你的一对一聊天里使用。在 Slack 频道里，Waka 只用团队和频道的记忆，不会用任何人的个人记忆。",
          "用 Waka 发布的在线文档，默认只有团队成员能看，创建者或管理员设为公开后才对外可见。",
        ],
      },
      {
        id: "connected-accounts",
        heading: "连接的账号",
        paragraphs: ["Waka 只通过在集成页连接的账号使用你们的店铺、邮箱等服务，每个操作都只能用这些账号已有的权限。"],
        bullets: [
          "私人账号：任何成员都能添加，只有本人能使用、重新连接或断开。团队里其他人看不到，管理员也看不到。",
          "团队账号：只有管理员能添加，所有成员都能用，团队定时任务也能用。",
          "团队定时任务只用团队账号，不会用任何人的私人账号。",
          "Waka 不会自己换用另一类账号；你要的那类账号不可用时，它会先问你。",
          "不要在聊天里发密码。账号在集成页连接，Waka 也不会把密码存进记忆。",
        ],
      },
      {
        id: "approvals",
        heading: "有风险的操作先审批",
        paragraphs: ["做某些操作前，Waka 会停下来问你。你回答之前操作不会开始，你拒绝就不会执行。什么时候要问由固定规则决定，聊天里说服不了它跳过。"],
        bullets: [
          "连接的服务标为破坏性的操作，以及自定义 MCP 里没有标为只读的工具。",
          "创建定时任务（简短的个人跟进提醒除外），以及永久取消定时任务。",
          "付费数据查询默认单次超过 0.10 美元、一次请求合计超过 0.30 美元时需审批。已有预算时按剩余额度判断。",
          "只有发起请求的人能审批；批准一次不代表以后的操作也批准了。",
          "定时任务运行时没人在场审批，所以需要审批的操作在定时运行里会被拒绝。",
        ],
      },
      {
        id: "who-can-use-waka",
        heading: "谁能用 Waka",
        paragraphs: ["Waka 只为你们团队的成员工作。处理任何消息前，它先确认是谁发的、属于哪个团队；对不上团队成员的，不会执行任何请求。"],
        bullets: [
          "WhatsApp 和 Telegram：只有在聊天应用页绑定了账号的成员，而且只在私聊里。",
          "Slack：团队管理员接入的那个 Slack 工作区里的人。Slack 访客不能用，除非其已验证的 Slack 邮箱和团队里已有的账号一致。",
          "其他 Slack 工作区的人（包括 Slack Connect 频道里的）不能发起请求。在和其他组织共享的频道里，Waka 只用这个频道自己的记忆。",
        ],
      },
      {
        id: "your-data",
        heading: "你的数据",
        paragraphs: [
          "openwaka.com 托管服务适用《隐私政策》，里面说明了存什么、存多久，以及如何申请删除账号或团队。如果你们自己部署了 Waka，由部署方的管理员负责你们的数据。",
          "你可以让 Waka 忘掉某条记忆、删除自己创建的在线文档、断开私人账号、解绑 WhatsApp 或 Telegram、退出团队；管理员可以删除整个团队。解绑 WhatsApp 会删除保存的 WhatsApp 对话记录，断开 Slack 会删除保存的 Slack 授权。",
        ],
      },
    ],
    relatedTitle: "相关页面",
    related: [
      { href: "/privacy", label: "隐私政策" },
      { href: "/terms", label: "服务条款" },
      { href: "/support", label: "帮助与支持" },
    ],
  },
  "pt-BR": {
    kicker: "Segurança",
    title: "Segurança e confiança",
    subtitle:
      "A Waka trabalha dentro da sua equipe com as contas de vocês. Por isso ela mantém o que é privado só seu, age apenas com os acessos que vocês já têm e pergunta antes de qualquer ação arriscada.",
    tocTitle: "Nesta página",
    sections: [
      {
        id: "private-and-team",
        heading: "O seu espaço e o da equipe",
        paragraphs: [
          "A Waka mantém um espaço privado para cada membro e um espaço compartilhado para a equipe, e separa cada equipe de todas as outras. Admins administram a equipe, não o seu espaço privado: na Waka eles não abrem seus arquivos privados, não usam suas contas privadas e não leem sua memória pessoal nem suas conversas.",
        ],
        bullets: [
          "Só seu: suas conversas com a Waka em todos os apps, seus arquivos privados, suas contas privadas conectadas, sua memória pessoal e suas tarefas agendadas pessoais. Mesmo numa thread compartilhada do Slack, cada pessoa tem a própria conversa e os próprios pedidos de aprovação.",
          "O que você publica num canal ou thread do Slack, e as respostas da Waka ali, ficam visíveis para quem está no canal, como qualquer mensagem do Slack. Faça pedidos privados por DM ou na sua conversa individual.",
          "Da equipe: arquivos, skills, contas conectadas, memória e tarefas agendadas da equipe.",
          "A memória pessoal só é usada nas suas conversas individuais. Em canais do Slack, a Waka usa a memória da equipe e do canal, nunca a memória pessoal de alguém.",
          "Um Doc publicado com a Waka fica visível só para a equipe até que quem o criou ou um admin o torne público.",
        ],
      },
      {
        id: "connected-accounts",
        heading: "Contas conectadas",
        paragraphs: [
          "A Waka usa loja, e-mail e outros serviços só pelas contas conectadas na página Integrações, e cada ação roda apenas com os acessos que essas contas já têm.",
        ],
        bullets: [
          "Contas privadas: qualquer membro pode adicionar, e só essa pessoa pode usar, reconectar ou desconectar. Ninguém mais na equipe a vê, nem os admins.",
          "Contas da equipe: só admins adicionam. Todos os membros podem usar, assim como as tarefas agendadas da equipe.",
          "Tarefas agendadas da equipe usam só contas da equipe, nunca a conta privada de alguém.",
          "A Waka nunca troca sozinha para outro tipo de conta; se não houver uma do tipo pedido, ela pergunta antes.",
          "Não envie senhas no chat. As contas são conectadas na página Integrações, e a Waka não guarda senhas na memória.",
        ],
      },
      {
        id: "approvals",
        heading: "Aprovação antes de ações arriscadas",
        paragraphs: [
          "Antes de certas ações, a Waka para e pergunta. A ação só começa depois da sua resposta e nunca roda se você negar. Quando perguntar é decidido por regras fixas, então não dá para convencê-la a pular a pergunta.",
        ],
        bullets: [
          "Ações que o serviço conectado marca como destrutivas, e ferramentas de MCP personalizado não marcadas como somente leitura.",
          "Criar uma tarefa agendada (exceto um lembrete pessoal curto) e cancelar uma de vez.",
          "Consultas pagas acima de US$ 0,10 por chamada ou US$ 0,30 por pedido por padrão, ou acima do orçamento aprovado.",
          "Só quem fez o pedido pode aprovar, e aprovar uma ação não aprova as próximas.",
          "Tarefas agendadas rodam sem ninguém para aprovar, então uma ação que exige aprovação é recusada numa execução agendada.",
        ],
      },
      {
        id: "who-can-use-waka",
        heading: "Quem pode usar a Waka",
        paragraphs: [
          "A Waka trabalha para os membros da sua equipe e mais ninguém. Antes de fazer qualquer coisa com uma mensagem, ela confere quem enviou e de qual equipe a pessoa é; se não reconhecer um membro, nenhum pedido roda.",
        ],
        bullets: [
          "WhatsApp e Telegram: só membros que vincularam a conta na página Apps de mensagem, e só em conversas privadas.",
          "Slack: pessoas do workspace que um admin da equipe conectou. Convidados do Slack não podem usar a Waka, a menos que o e-mail verificado no Slack corresponda a uma conta que já está na equipe.",
          "Pessoas de outro workspace do Slack, inclusive em canais do Slack Connect, não podem iniciar pedidos. Num canal compartilhado com outra organização, a Waka usa só a memória daquele canal.",
        ],
      },
      {
        id: "your-data",
        heading: "Seus dados",
        paragraphs: [
          "O serviço hospedado em openwaka.com segue a Política de Privacidade, que explica o que é guardado, por quanto tempo e como pedir a exclusão da conta ou da equipe. Se a sua organização roda a própria instalação, o administrador dela é responsável pelos seus dados.",
          "Você pode pedir para a Waka esquecer uma memória, apagar Docs que criou, desconectar contas privadas, desvincular WhatsApp ou Telegram e sair da equipe. Admins podem apagar a equipe inteira. Desvincular o WhatsApp apaga o histórico de conversa guardado, e desconectar o Slack apaga o acesso ao Slack guardado.",
        ],
      },
    ],
    relatedTitle: "Páginas relacionadas",
    related: [
      { href: "/privacy", label: "Política de Privacidade" },
      { href: "/terms", label: "Termos de Serviço" },
      { href: "/support", label: "Ajuda e suporte" },
    ],
  },
};
