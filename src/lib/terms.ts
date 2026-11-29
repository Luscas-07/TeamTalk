import type { Locale } from "./i18n";

/** Versão vigente dos termos. Alterar a versão exige novo aceite. */
export const TERMS_VERSION = "1.0";

type Section = { title: string; body: string };

/**
 * Texto MODELO redigido pela equipe (PD-04 parcial). Não constitui
 * documento jurídico validado; conformidade com a LGPD não foi avaliada.
 */
export const TERMS: Record<Locale, Section[]> = {
  "pt-BR": [
    {
      title: "1. Finalidade",
      body: "O TeamTalk é a ferramenta de comunicação interna do setor estratégico, destinada exclusivamente a assuntos de trabalho. O acesso é pessoal e intransferível, e as contas são criadas pelo Administrador.",
    },
    {
      title: "2. Auditoria das mensagens",
      body: "Todas as mensagens de conversas individuais, grupos e canais — incluindo anexos e mensagens apagadas pelo autor — são registradas para auditoria corporativa. Ao apagar uma mensagem, ela deixa de aparecer para os demais participantes, mas permanece preservada no registro de auditoria.",
    },
    {
      title: "3. Quem pode consultar",
      body: "Somente usuários com perfil Administrador podem consultar os registros de auditoria. Cada consulta é registrada com o usuário, a data, a hora e os filtros utilizados.",
    },
    {
      title: "4. Sem criptografia de ponta a ponta",
      body: "Como o modelo prevê auditoria administrativa, o TeamTalk não oferece criptografia de ponta a ponta. As comunicações trafegam protegidas por HTTPS e o acesso aos dados é controlado no banco de dados.",
    },
    {
      title: "5. Retenção",
      body: "As mensagens auditadas são mantidas por tempo indeterminado, conforme decisão do projeto (PD-05). Esta condição ainda depende de validação jurídica e de LGPD.",
    },
    {
      title: "6. Uso adequado",
      body: "Não compartilhe senhas, dados pessoais desnecessários ou informações fora do escopo profissional. A senha é definida pelo Administrador e entregue por canal externo; em caso de suspeita de uso indevido, comunique o Administrador.",
    },
    {
      title: "7. Convidados",
      body: "Consultores e parceiros externos acessam apenas as conversas, grupos e canais autorizados pelo Administrador, que pode conceder ou revogar permissões a qualquer momento.",
    },
  ],
  en: [
    {
      title: "1. Purpose",
      body: "TeamTalk is the internal communication tool for the strategy team, intended exclusively for work matters. Access is personal and non-transferable, and accounts are created by the Administrator.",
    },
    {
      title: "2. Message audit",
      body: "All messages in 1:1 chats, groups and channels — including attachments and messages deleted by their author — are recorded for corporate audit. A deleted message stops being shown to other participants but remains preserved in the audit log.",
    },
    {
      title: "3. Who can review",
      body: "Only users with the Administrator profile can review audit records. Every review is logged with the user, date, time and filters used.",
    },
    {
      title: "4. No end-to-end encryption",
      body: "Because the model includes administrative audit, TeamTalk does not provide end-to-end encryption. Traffic is protected by HTTPS and data access is enforced in the database.",
    },
    {
      title: "5. Retention",
      body: "Audited messages are kept indefinitely, per project decision (PD-05). This still requires legal and LGPD (Brazilian data protection law) validation.",
    },
    {
      title: "6. Acceptable use",
      body: "Do not share passwords, unnecessary personal data or information outside professional scope. Your password is set by the Administrator and delivered through an external channel; report any suspected misuse to the Administrator.",
    },
    {
      title: "7. Guests",
      body: "External consultants and partners only access the conversations, groups and channels authorized by the Administrator, who may grant or revoke permissions at any time.",
    },
  ],
};
