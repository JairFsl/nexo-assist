import type { Category, OperatingSystem } from '@nexo/domain'

export interface Article {
  id: string
  title: string
  category: Category
  body: string
  keywords: readonly string[]
  appliesTo?: { os: readonly OperatingSystem[] }
}

export const ARTICLES: readonly Article[] = [
  {
    id: 'vpn-erro-809',
    title: 'VPN com erro 809',
    category: 'rede_vpn',
    body: 'Reinstale o cliente de VPN pelo portal de softwares e reinicie o computador. Vale apenas para Windows 10; no Windows 11, abra um chamado.',
    keywords: ['vpn', 'erro 809', 'conexão remota', 'home office'],
    appliesTo: { os: ['Windows 10'] },
  },
  {
    id: 'horario-service-desk',
    title: 'Horário do service desk',
    category: 'outros',
    body: 'De segunda a sexta, das 8h às 18h. Chamados críticos têm plantão 24 horas. Fora do horário, o Nexo Assist continua registrando chamados, e os prazos contam a partir da próxima abertura.',
    keywords: ['horário', 'atendimento', 'plantão', 'fim de semana', 'ramal 4000'],
  },
  {
    id: 'redefinir-senha-rede',
    title: 'Redefinir a senha da rede',
    category: 'acesso',
    body: 'Em Meu perfil, use "Redefinir senha": o link chega no seu e-mail corporativo e vale por 30 minutos. A nova senha precisa de 12 caracteres, com letras e números, e não pode repetir as últimas 5. Se a conta estiver bloqueada, abra um chamado.',
    keywords: ['senha', 'esqueci a senha', 'conta bloqueada', 'login', 'rede'],
  },
  {
    id: 'outlook-celular',
    title: 'Outlook no celular',
    category: 'email',
    body: 'Instale o Outlook pela loja do celular, entre com o e-mail corporativo e aprove o acesso no app autenticador. Se os e-mails pararem de sincronizar, remova a conta do app e adicione de novo. Apps de e-mail nativos não são suportados.',
    keywords: ['outlook', 'e-mail', 'celular', 'sincronizar', 'android', 'iphone'],
  },
  {
    id: 'wifi-visitantes',
    title: 'Wi-Fi para visitantes',
    category: 'rede_vpn',
    body: 'Visitantes usam a rede Nexo-Visitantes. A senha muda todo dia e fica na recepção de cada andar e na intranet, em Wi-Fi > Visitantes. Funcionários devem usar a rede Nexo-Corp com o login da rede.',
    keywords: ['wi-fi', 'wifi', 'visitante', 'convidado', 'senha do wi-fi', 'internet'],
  },
  {
    id: 'solicitar-software',
    title: 'Solicitar um software',
    category: 'software',
    body: 'Softwares gratuitos e homologados estão no portal de softwares e instalam sozinhos, sem chamado: 7-Zip, Google Chrome, Zoom, VLC, Notepad++ e Power BI Desktop, entre outros. Softwares pagos ou fora do portal precisam de uma requisição (REQ) com a aprovação do seu gestor.',
    keywords: ['instalar', 'programa', 'licença', 'portal de softwares', 'aplicativo'],
  },
  {
    id: 'mfa-novo-celular',
    title: 'Autenticação em dois fatores (MFA) em um celular novo',
    category: 'acesso',
    body: 'Se você ainda tem o celular antigo, abra o app autenticador, exporte as contas e importe no novo. Sem o celular antigo, abra um chamado de Acesso: o service desk confirma sua identidade e libera um novo cadastro.',
    keywords: ['mfa', 'autenticador', 'dois fatores', 'celular novo', 'código'],
  },
  {
    id: 'notebook-lento',
    title: 'Notebook lento',
    category: 'hardware',
    body: 'Reinicie o notebook e rode o diagnóstico da central (Iniciar > Nexo Diagnóstico). Ele limpa arquivos temporários e verifica o disco. Se continuar lento, abra um chamado informando quando começou e o que mudou.',
    keywords: ['lento', 'lentidão', 'travando', 'desempenho', 'computador', 'notebook'],
  },
  {
    id: 'acesso-sharepoint',
    title: 'Acesso a pastas do SharePoint',
    category: 'acesso',
    body: 'Peça acesso pelo botão "Solicitar acesso" da própria pasta: o dono da pasta aprova. Se o dono não responder em 2 dias úteis ou a pasta não aparecer, abra uma requisição de Acesso com o endereço da pasta.',
    keywords: ['sharepoint', 'pasta', 'permissão', 'compartilhamento', 'arquivo'],
  },
  {
    id: 'outros-atendimentos',
    title: 'Assuntos que não são de TI',
    category: 'outros',
    body: 'O service desk atende apenas assuntos de TI. Férias, folha de pagamento e benefícios ficam com o RH, pelo portal do colaborador. Reembolsos e notas fiscais ficam com o Financeiro, pelo e-mail financeiro@nexo.com.br. Ar-condicionado, limpeza, crachá e salas ficam com Facilities, pelo ramal 4100.',
    keywords: ['rh', 'férias', 'salário', 'benefícios', 'reembolso', 'facilities', 'crachá'],
  },
]
