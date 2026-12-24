/*
 * Conteúdo dos manuais (fonte única).
 * Daqui são gerados: o manual navegável dentro da app (Acerca › Manual) e os
 * dois PDF (scripts/manual/build-pdf.js). Para alterar um manual, altere aqui
 * e volte a gerar os PDF.
 *
 * Marcação nos textos:
 *   **negrito**      [[Botão ou separador]]      {{Ctrl+K}} (tecla)
 * Blocos: p, steps, list, tip, note, warn, fig, table, cards.
 * Público (aud): 'todos' | 'gestao' (Administradores, Coordenadores e Gestores) | 'admin'.
 */
(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  var IMG = 'manuais/img/';
  var URL_WEB = 'https://lspinhia.github.io/Gestao-Pessoas-MI/';

  // Instalação da app web (PWA) em cada sistema. Os nomes dos menus seguem as versões
  // atuais dos browsers em português e podem variar ligeiramente.
  var P_WINDOWS = { t: 'platform', icon: 'monitor', title: 'Windows', sub: 'Microsoft Edge ou Google Chrome', steps: [
    'Abra o endereço da app no Edge ou no Chrome.',
    'Carregue em [[Instalar App]], no topo da app, ou no ícone de instalação na barra de endereço.',
    'Se não os vir: no **Edge**, menu **⋯** › **Aplicações** › **Instalar este site como uma aplicação**; no **Chrome**, menu **⋮** › **Transmitir, guardar e partilhar** › **Instalar página como app**.',
    'Confirme em [[Instalar]]. A app fica no menu Iniciar e pode ser fixada na barra de tarefas.'
  ] };
  var P_MAC = { t: 'platform', icon: 'laptop', title: 'Mac', sub: 'Safari (macOS 14 ou posterior), Chrome ou Edge', steps: [
    'Abra o endereço da app no Safari.',
    'No menu [[Ficheiro]], escolha [[Adicionar à Dock]].',
    'Carregue em [[Adicionar]]. A app fica na Dock e na pasta Aplicações.',
    'No Chrome ou no Edge, siga os mesmos passos que no Windows.'
  ] };
  var P_ANDROID = { t: 'platform', icon: 'phone', title: 'Android', sub: 'Google Chrome', steps: [
    'Abra o endereço da app no Chrome.',
    'Toque no aviso **Instalar app**, se surgir, ou no menu **⋮**.',
    'Escolha [[Adicionar ao ecrã principal]] e depois [[Instalar]].',
    'O ícone MI fica no ecrã principal e na lista de aplicações.'
  ] };
  var P_IOS = { t: 'platform', icon: 'tablet', title: 'iPhone e iPad', sub: 'Safari (também Chrome ou Edge)', steps: [
    'Abra o endereço da app no Safari.',
    'Toque em **Partilhar** (quadrado com seta; no iOS 26, dentro do menu **···** junto ao endereço).',
    'Desça na lista e toque em [[Adicionar ao ecrã principal]].',
    'Confirme que **Abrir como app web** está ativo e toque em [[Adicionar]].'
  ] };
  var PLATFORMS = { t: 'platforms', items: [P_WINDOWS, P_MAC, P_ANDROID, P_IOS] };
  var QR = { t: 'qr', src: 'qr-app.svg', url: URL_WEB, x: 'Aponte a câmara do telemóvel para o código, ou escreva o endereço no browser.' };

  var ROLES_TABLE = {
    t: 'table',
    cls: 'roles',
    head: ['Perfil', 'O que vê', 'O que pode fazer'],
    rows: [
      ['**Administrador**', 'Todo o Serviço.', 'Tudo: pessoas, ausências, aprovações, regras, áreas, enfermarias, feriados, perfis e convites.'],
      ['**Coordenador de Área**', 'Todo o Serviço, em todos os separadores: a sua área e, só para consulta, a informação integral das outras áreas, incluindo as escalas, os pedidos e as definições.', 'Gere pessoas, colocações, ausências, aprovações, estágios, avaliações e regras de cobertura da sua área; nas outras áreas, apenas consulta.'],
      ['**Gestor de Sector**', 'A sua enfermaria (exceto coordenadores).', 'Acrescenta, altera e remove pessoas da enfermaria (perfis Membro Plus, Membro Clássico, Consulta ou Sem Acesso); aprova e gere ausências, estágios e avaliações. Não cria Gestores nem Coordenadores nem transfere pessoas para outra enfermaria; os seus próprios pedidos são decididos pelo Coordenador.'],
      ['**Membro Plus**', 'Os nomes das pessoas da sua enfermaria (sem detalhes), a identificação e os estágios dos internos e alunos (sem avaliações) e os calendários, com as ausências dos outros nos períodos em que lá estiveram e o respetivo motivo, mas sem as observações (exceto as dos Coordenadores e Administradores).', 'Submete os seus pedidos e edita-os enquanto estão pendentes. Não vê o separador Análises.'],
      ['**Membro Clássico**', 'Os seus próprios dados e, nos calendários, apenas os números de presenças e ausências da enfermaria, sem nomes.', 'Submete os seus pedidos (perfil por omissão dos novos Internos). Não vê o separador Análises.'],
      ['**Consulta**', 'Calendários, presenças, internos, alunos e análises da sua enfermaria.', 'Apenas leitura.'],
      ['**Sem Acesso**', 'Nada.', 'Não entra na app (perfil por omissão dos Alunos).']
    ]
  };

  // ==========================================================================
  // GUIA RÁPIDO
  // ==========================================================================
  var resumido = {
    id: 'resumido',
    title: 'Guia Rápido',
    subtitle: 'O essencial para começar a usar a app',
    file: 'Manual-Resumido-Gestao-Pessoas-MI.pdf',
    chapters: [
      {
        id: 'r-bemvindo', n: '1', title: 'Bem-vindo', aud: 'todos',
        lead: 'A Gestão de Pessoas MI reúne num só lugar as presenças, ausências, aprovações e o acompanhamento formativo de todo o Serviço de Medicina Interna.',
        sections: [
          {
            id: 'r-o-que-e', title: 'Para que serve',
            blocks: [
              { t: 'cards', items: [
                { icon: 'calendar', title: 'Planear', x: 'Calendários anual, mensal, semanal e diário, com quem está presente e ausente em cada enfermaria.' },
                { icon: 'check', title: 'Pedir e aprovar', x: 'Pedidos de férias e outras ausências, com aprovação e aviso automático de falta de cobertura.' },
                { icon: 'users', title: 'Acompanhar', x: 'Internos, estágios, avaliações e alunos, com mapas temporais e alertas de conflito.' },
                { icon: 'chart', title: 'Analisar', x: 'Indicadores por área, enfermaria, categoria e pessoa, com exportação para PDF e Excel.' }
              ] },
              { t: 'p', x: 'O Serviço organiza-se em **quatro áreas** (A, B, C e D), cada uma com as suas enfermarias e a sua Coordenação, e na **Direção do Serviço**. Cada pessoa vê apenas aquilo que o seu perfil permite.' }
            ]
          },
          {
            id: 'r-onde', title: 'Onde se usa',
            blocks: [
              { t: 'list', items: [
                '**No browser:** abra ' + URL_WEB + ' (Chrome, Edge, Firefox ou Safari, no computador ou no telemóvel).',
                '**Como aplicação:** pode instalá-la no computador, no Mac, no Android ou no iPhone/iPad, com ícone e janela próprios (ver capítulo 2).',
                '**No Windows:** existe também um programa para Windows (instalador ou versão portátil), disponível em [[Acerca]].'
              ] },
              { t: 'tip', x: 'Os dados são os mesmos em todo o lado: o que regista no computador do Serviço aparece de imediato no seu telemóvel.' }
            ]
          }
        ]
      },
      {
        id: 'r-instalar', n: '2', title: 'Instalar a app', aud: 'todos',
        lead: 'Instalada, a app web abre-se como qualquer outra aplicação, com o ícone MI e janela própria, e atualiza-se sozinha. Não é preciso descarregar nenhum programa.',
        sections: [
          { id: 'r-inst-endereco', title: 'Endereço', blocks: [QR] },
          { id: 'r-inst-sistemas', title: 'Passos em cada sistema', blocks: [PLATFORMS,
            { t: 'note', x: 'Os nomes dos menus podem variar ligeiramente com a versão do browser. Os dados e a sessão são os mesmos que no browser: entre com o seu e-mail e palavra-passe.' }
          ] }
        ]
      },
      {
        id: 'r-entrar', n: '2', title: 'Entrar na app', aud: 'todos',
        lead: 'Só pode entrar com o e-mail profissional que a Direção ou o Coordenador da sua área registou na app.',
        sections: [
          {
            id: 'r-primeira-vez', title: 'Primeira vez',
            blocks: [
              { t: 'fig', src: 'entrar.jpg', cap: 'Ecrã de entrada.', w: 'sm' },
              { t: 'p', x: '**Se recebeu um convite por e-mail:**' },
              { t: 'steps', items: [
                'Abra o e-mail «Convite: Gestão de Pessoas MI» e carregue no link.',
                'Escolha a sua palavra-passe (pelo menos 10 caracteres) e confirme.',
                'Fica de imediato dentro da app, já com o seu perfil, área e enfermaria.'
              ] },
              { t: 'p', x: '**Se não recebeu convite:**' },
              { t: 'steps', items: [
                'Abra a app e carregue em [[Criar conta (primeira vez)]].',
                'Escreva o seu e-mail profissional e escolha uma palavra-passe.',
                'Confirme a conta no link que recebe por e-mail e depois carregue em [[Entrar]].'
              ] },
              { t: 'warn', x: 'Se a app disser que o e-mail não está registado, peça ao Coordenador da sua área que o acrescente na sua ficha.' }
            ]
          },
          {
            id: 'r-conta', title: 'A sua conta',
            blocks: [
              { t: 'fig', src: 'menu-conta.jpg', cap: 'Menu de conta, aberto ao clicar no nome.', w: 'sm' },
              { t: 'p', x: 'Clique no seu **nome ou símbolo**, no topo do ecrã, para abrir o menu de conta:' },
              { t: 'list', items: [
                '[[Mudar palavra-passe]]: pede a palavra-passe atual e a nova, duas vezes.',
                '[[Entrar com outra conta]]: termina a sessão e abre logo o ecrã de entrada.',
                '[[Terminar sessão]]: sai da app (pede confirmação).'
              ] },
              { t: 'p', x: 'Por segurança, a sessão termina sozinha ao fim de **30 minutos sem usar a app** (os Administradores podem alterar este tempo). Um minuto antes surge um aviso com o botão [[Continuar ligado]]. O que já gravou não se perde.' },
              { t: 'tip', x: 'Esqueceu-se da palavra-passe? No ecrã de entrada carregue em [[Entrar]], escreva o seu e-mail e escolha [[Esqueci-me da palavra-passe]]. Recebe um link para definir uma nova.' }
            ]
          }
        ]
      },
      {
        id: 'r-ecra', n: '3', title: 'Conhecer o ecrã', aud: 'todos',
        lead: 'Tudo parte de três zonas: a barra lateral, o cabeçalho e a área de trabalho.',
        sections: [
          {
            id: 'r-zonas', title: 'As três zonas',
            blocks: [
              { t: 'fig', src: 'ecra-principal.jpg', cap: 'Ecrã principal (dados fictícios).' },
              { t: 'list', items: [
                '**Barra lateral (à esquerda):** os separadores da app. Só aparecem os que o seu perfil pode usar. [[Ausências]] e [[Pessoas]] são grupos: um clique abre uma página com a explicação e os botões das suas secções; outro clique recolhe a lista. A secção escolhida e o separador aberto aparecem em maiúsculas. O número laranja em [[Aprovações]] indica pedidos à espera.',
                '**Cabeçalho (em cima):** [[Pesquisar]] ({{Ctrl+K}}) para saltar para qualquer pessoa ou vista; o botão do tema (Claro, Intermédio ou Escuro); o seu nome e perfil (menu de conta); e o botão da secção aberta, como [[Nova Ausência]] ou [[Adicionar Membro]]. No canto superior direito, a roda dentada abre a [[Configuração]] e o ponto de interrogação abre [[Acerca]], com este manual.',
                '**Área de trabalho:** o conteúdo do separador escolhido, com os seus filtros no topo.'
              ] }
            ]
          },
          {
            id: 'r-inicio', title: 'A página inicial',
            blocks: [
              { t: 'p', x: 'A app abre em [[Início]], com o essencial: os seus próximos turnos de urgência (nas áreas com escalas), as suas ausências e pedidos e os dias de férias por gozar. Quem gere pessoas vê primeiro o que há por decidir, quem está ausente hoje e os alertas dos próximos 14 dias.' },
              { t: 'fig', src: 'inicio-membro.jpg', cap: 'Página inicial de um membro da equipa.' }
            ]
          },
          {
            id: 'r-filtros', title: 'Filtros por área',
            blocks: [
              { t: 'p', x: 'Na maioria das vistas há uma fila de botões [[Todas]], [[Área A]] a [[Área D]] e [[Coordenação/Direção]]. Escolha uma área para ver só essa área; [[Por enfermaria]] desdobra-a nas suas enfermarias.' },
              { t: 'tip', x: 'Clique no nome de qualquer pessoa para ver a lista das suas ausências. Passe o cursor sobre uma ausência para ver o resumo (datas, duração, estado).' }
            ]
          }
        ]
      },
      {
        id: 'r-ausencia', n: '4', title: 'Pedir uma ausência', aud: 'todos',
        lead: 'Férias, folgas, formação ou qualquer outra ausência: o pedido demora menos de um minuto.',
        sections: [
          {
            id: 'r-pedir', title: 'Passo a passo',
            blocks: [
              { t: 'fig', src: 'nova-ausencia.jpg', cap: 'Janela de nova ausência, com a duração e o saldo de férias calculados.', w: 'sm' },
              { t: 'steps', items: [
                'Em [[Início]], [[Calendários]] ou [[Ausências]], carregue em [[Nova Ausência]] (ou no **+** de um dia no calendário).',
                'Escolha as datas de início e de fim.',
                'Escolha a razão (Férias, Folgas, Baixa/Atestado, Descanso compensatório, Estágio, Licença, Comissão Gratuita - Formação ou Outro) e o período: dia completo, manhã ou tarde.',
                'Confira a duração e o saldo de férias que a app calcula logo abaixo.',
                'Carregue em [[Guardar]]. O pedido fica **Pendente** até ser decidido.'
              ] },
              { t: 'note', x: 'Só contam os **dias úteis**: fins de semana e feriados (nacionais, municipal de Lisboa e outros configurados) são excluídos automaticamente. Só as Férias descontam nos dias de férias. Se o pedido exceder o saldo, a app avisa, mas deixa gravar.' }
            ]
          },
          {
            id: 'r-estado', title: 'Acompanhar o pedido',
            blocks: [
              { t: 'list', items: [
                '**Pendente** (ícone de ampulheta): aguarda decisão. Pode editá-lo ou cancelá-lo em [[Aprovações]] › [[Os Meus Pedidos de Ausência]].',
                '**Aprovada:** passa a contar nos calendários e na cobertura.',
                '**Rejeitada:** não conta; a decisão pode trazer uma nota de quem decidiu.'
              ] },
              { t: 'tip', x: '**Precisa de cancelar ou mudar férias já aprovadas?** Em [[Os Meus Pedidos de Ausência]], carregue em [[Pedir cancelamento ou alteração]] e envie o pedido. As férias mantêm-se como estão até alguém decidir.' }
            ]
          },
          {
            id: 'r-dias-ferias', title: 'Os seus dias de férias',
            blocks: [
              { t: 'steps', items: [
                'Em [[Aprovações]], carregue em [[Preencher os meus dias]].',
                'Escolha o ano no quadro e escreva os dias desse ano e, se tiver, os que sobraram de anos anteriores.',
                'Carregue em [[Enviar para validação]]. Um Administrador ou o Coordenador da sua área confirma os valores.'
              ] }
            ]
          }
        ]
      },
      {
        id: 'r-calendarios', n: '5', title: 'Consultar os calendários', aud: 'todos',
        lead: 'Seis vistas para responder a perguntas diferentes sobre quem está e quem não está.',
        sections: [
          {
            id: 'r-vistas', title: 'As cinco vistas',
            blocks: [
              { t: 'table', head: ['Vista', 'Para que serve'], rows: [
                ['[[Anual]]', 'O ano inteiro de relance: mapa de 12 meses e linha temporal por pessoa.'],
                ['[[Mensal]]', 'Grelha do mês, com presentes/ausentes por dia e feriados.'],
                ['[[Mensal (Resumo)]]', 'Matriz pessoas × dias, matriz agregada mensal e matriz agregada anual (por Área, Sector e Categoria), com alertas de cobertura; passe o cursor sobre um número (ou toque nele) para ver os nomes.'],
                ['[[Semanal]]', 'Pessoas × dias da semana, agrupadas por enfermaria ou categoria.'],
                ['[[Diário]]', 'Quem está presente e quem está ausente num dia (incluindo meios-dias).']
              ] },
              { t: 'tip', x: 'Todas as vistas exportam para PDF: antes de gerar escolhe o papel (A4 ou A3), a orientação e o que incluir.' }
            ]
          },
          {
            id: 'r-listas', title: 'As listas de ausências',
            blocks: [
              { t: 'p', x: 'No menu, [[Ausências]] abre três listas: [[Todas as Ausências]], [[Ausências Gerais]] (todas menos os estágios) e [[Estágios]]. Têm filtros no topo e exportam para Excel, PDF e Outlook (.ics). O Membro Clássico vê apenas as suas; o Membro Plus vê também as dos colegas da enfermaria.' }
            ]
          }
        ]
      },
      {
        id: 'r-gestao', n: '6', title: 'Para quem gere', aud: 'gestao',
        lead: 'Administradores, Coordenadores de Área e Gestores de Sector têm tarefas próprias, resumidas aqui.',
        sections: [
          {
            id: 'r-aprovar', title: 'Aprovar pedidos',
            blocks: [
              { t: 'fig', src: 'aprovacoes.jpg', cap: 'Pedidos pendentes, com o impacto na cobertura já calculado.' },
              { t: 'steps', items: [
                'Abra [[Aprovações]] (o número laranja indica quantos pedidos esperam).',
                'Em cada pedido vê o período, os dias úteis, o saldo de férias e se a cobertura mínima fica em risco.',
                'Carregue em [[Aprovar]] ou [[Rejeitar]] (pode juntar uma nota). [[Detalhes]] abre o pedido completo.'
              ] }
            ]
          },
          {
            id: 'r-pessoas', title: 'Acrescentar pessoas e convidar',
            blocks: [
              { t: 'steps', items: [
                'Em [[Pessoas]] › [[Equipa]], carregue em [[Adicionar Membro]].',
                'Preencha nome, e-mail, enfermaria, categoria e perfil de acesso.',
                'Com a Cloud ligada, os Administradores podem enviar logo o convite por e-mail; a conta fica ligada à ficha.'
              ] },
              { t: 'note', x: 'O ponto ao lado do nome mostra o estado da conta: verde (ativa), laranja (convite por aceitar), cinzento (sem conta).' }
            ]
          },
          {
            id: 'r-outras', title: 'Outras ferramentas',
            blocks: [
              { t: 'list', items: [
                '[[Serviço]]: ausências aprovadas e cobertura de todas as áreas, para planear em conjunto.',
                '[[Escalas]] (na fase piloto, só na Área C): importar a Urgência Interna do Excel, registar trocas e turnos extra e ver os avisos.',
                '[[Análises]]: taxa de presença, absentismo, férias por pessoa e dias críticos.',
                '[[Pessoas]] › [[Internos]] e [[Alunos]]: estágios, avaliações e mapas temporais.',
                '[[Configuração]]: regras de cobertura mínima da sua área (Coordenadores) e regras gerais (Administradores).'
              ] },
              { t: 'note', x: 'Os Coordenadores de Área consultam a informação integral de todas as áreas, mas só alteram a sua. Na lista da Equipa, as pessoas de outras áreas surgem como «Só consulta».' },
              { t: 'note', x: 'Os Gestores de Sector acrescentam, alteram e removem as pessoas da sua enfermaria, com perfil até Membro Plus; as transferências para outras enfermarias são feitas pelo Coordenador.' }
            ]
          }
        ]
      },
      {
        id: 'r-perfis', n: '7', title: 'Perfis de acesso', aud: 'todos',
        lead: 'O perfil, atribuído pela Coordenação ou pela Direção, decide o que cada pessoa vê e pode fazer. A regra é aplicada na própria base de dados.',
        sections: [
          { id: 'r-tabela-perfis', title: 'Resumo dos perfis', blocks: [ROLES_TABLE] }
        ]
      },
      {
        id: 'r-ajuda', n: '8', title: 'Privacidade e ajuda', aud: 'todos',
        lead: 'Os dados servem exclusivamente para a gestão interna do Serviço.',
        sections: [
          {
            id: 'r-boas-praticas', title: 'Boas práticas',
            blocks: [
              { t: 'list', items: [
                'Não partilhe a sua palavra-passe; em computadores partilhados, use [[Terminar sessão]] no fim.',
                'Registe as ausências com antecedência, para que a cobertura possa ser planeada.',
                'Em [[Acerca]] encontra este guia, o **Manual Detalhado**, a informação de privacidade (RGPD) e as transferências para Windows.'
              ] },
              { t: 'tip', title: 'Precisa de ajuda?', x: 'Fale com o Coordenador da sua área ou com os Administradores da app. Para dúvidas sobre dados pessoais pode contactar o Encarregado de Proteção de Dados da ULS Santa Maria.' }
            ]
          }
        ]
      }
    ]
  };

  // ==========================================================================
  // MANUAL DETALHADO
  // ==========================================================================
  var detalhado = {
    id: 'detalhado',
    title: 'Manual Detalhado',
    subtitle: 'Guia completo de todas as funcionalidades',
    file: 'Manual-Detalhado-Gestao-Pessoas-MI.pdf',
    chapters: [
      // ---------------------------------------------------------------- 1
      {
        id: 'd-apresentacao', n: '1', part: 'Começar', title: 'Apresentação', aud: 'todos',
        lead: 'A Gestão de Pessoas MI é a aplicação de gestão de pessoas do Serviço de Medicina Interna da ULS Santa Maria.',
        sections: [
          {
            id: 'd-finalidade', title: 'Finalidade',
            blocks: [
              { t: 'p', x: 'A app centraliza o planeamento de presenças e ausências, os pedidos e as aprovações, a colocação de cada pessoa nas enfermarias ao longo do tempo, a cobertura mínima por enfermaria, o acompanhamento formativo de Internos (IFE e IFG) e de Alunos, e as análises de gestão. Substitui folhas de cálculo dispersas por uma única fonte, partilhada e sempre atualizada.' },
              { t: 'cards', items: [
                { icon: 'calendar', title: 'Calendários', x: 'Cinco vistas complementares, do ano inteiro ao dia.' },
                { icon: 'check', title: 'Aprovações', x: 'Pedidos com simulação automática do impacto na cobertura.' },
                { icon: 'grid', title: 'Serviço', x: 'Visão conjunta das quatro áreas e da cobertura.' },
                { icon: 'chart', title: 'Análises', x: 'Presença, absentismo, férias e dias críticos.' },
                { icon: 'cap', title: 'Internos e Alunos', x: 'Estágios, avaliações e mapas temporais.' },
                { icon: 'users', title: 'Equipa', x: 'Fichas, colocações, perfis, convites e importação.' }
              ] }
            ]
          },
          {
            id: 'd-organizacao', title: 'Organização do Serviço',
            blocks: [
              { t: 'p', x: 'A app reflete a organização do Serviço em quatro áreas assistenciais, cada uma com as suas enfermarias e a sua Coordenação, sob a Direção do Serviço.' },
              { t: 'table', cls: 'areas', head: ['Área', 'Enfermarias', 'Coordenação'], rows: [
                ['**Área A**', 'Med. 3-B, Med. 3-C', 'Coordenação A'],
                ['**Área B**', 'Med. 1-A, Med. 1-B, Med. 1-C', 'Coordenação B'],
                ['**Área C**', 'Med. 1-D, Med. 2-A, Med. 2-C, UCIMI', 'Coordenação C'],
                ['**Área D**', 'Med. 2-B, Med. 2-D, Med. 2-F', 'Coordenação D']
              ] },
              { t: 'note', x: 'Os Administradores podem criar novas áreas e enfermarias, ou desativá-las, em [[Configuração]] › [[Áreas e Enfermarias]] (ver capítulo 13).' }
            ]
          },
          {
            id: 'd-plataformas', title: 'Plataformas',
            blocks: [
              { t: 'list', items: [
                '**Aplicação web:** ' + URL_WEB + ', em qualquer browser atual, no computador, tablet ou telemóvel, e instalável como aplicação com ícone e janela próprios (ver capítulo 2).',
                '**Aplicação Windows:** em [[Acerca]], escolha o **Instalador** (cria atalhos e atualiza-se) ou a versão **Portátil** (um único ficheiro, sem instalação). A app avisa quando há uma versão nova.',
                '**Modo Cloud e Modo Local:** em utilização normal a app trabalha em **Modo Cloud**, com os dados na base de dados do Serviço, partilhados e protegidos. O **Modo Local** guarda dados apenas no próprio dispositivo e serve para testes ou demonstrações.'
              ] },
              { t: 'warn', x: 'Na primeira execução da app Windows, o SmartScreen pode avisar «editor desconhecido». Carregue em «Mais informações» e depois em «Executar mesmo assim».' }
            ]
          }
        ]
      },
      {
        id: 'd-instalar', n: '2', part: 'Começar', title: 'Instalar a app', aud: 'todos',
        lead: 'A forma recomendada de usar a app em qualquer computador, tablet ou telemóvel é instalar a versão web como aplicação (PWA).',
        sections: [
          {
            id: 'd-inst-porque', title: 'Porquê instalar',
            blocks: [
              { t: 'list', items: [
                '**Ícone e janela próprios:** a app fica na barra de tarefas, na Dock ou no ecrã principal e abre sem barras do browser.',
                '**Sempre atualizada:** cada nova versão chega automaticamente, sem descarregar nada.',
                '**Sem instalar programas:** não precisa de permissões de administrador nem de assinatura do fabricante; funciona em Windows, Mac, Android, iPhone e iPad.',
                '**Os mesmos dados:** é a mesma app do browser, com a mesma conta; precisa de ligação à Internet.'
              ] },
              QR
            ]
          },
          { id: 'd-inst-windows', title: 'Windows', blocks: [P_WINDOWS,
            { t: 'tip', x: 'Em alternativa existe o programa para Windows (instalador ou versão portátil), em [[Acerca]]. Ambos dão acesso aos mesmos dados.' }] },
          { id: 'd-inst-mac', title: 'Mac', blocks: [P_MAC,
            { t: 'note', x: 'Não há programa próprio para Mac: o macOS bloqueia aplicações que não estejam assinadas pela Apple. A app web instalada não tem essa limitação e funciona da mesma forma.' }] },
          { id: 'd-inst-android', title: 'Android', blocks: [P_ANDROID] },
          { id: 'd-inst-ios', title: 'iPhone e iPad', blocks: [P_IOS,
            { t: 'note', x: 'No iPhone e no iPad a app só se instala a partir do menu Partilhar; não surge um botão de instalação automático.' }] },
          {
            id: 'd-inst-remover', title: 'Remover a app',
            blocks: [
              { t: 'list', items: [
                '**Windows:** na app instalada, menu **⋯** › [[Desinstalar]], ou em Definições › Aplicações.',
                '**Mac:** arraste a app da pasta Aplicações para o Lixo.',
                '**Android, iPhone e iPad:** mantenha premido o ícone e escolha remover.'
              ] },
              { t: 'note', x: 'Remover a app não apaga nenhum dado: tudo fica na base de dados do Serviço.' }
            ]
          }
        ]
      },
      {
        id: 'd-acesso', n: '2', part: 'Começar', title: 'Acesso e conta', aud: 'todos',
        lead: 'Cada pessoa entra com o seu e-mail profissional e a sua palavra-passe. Só é possível criar conta com um e-mail previamente registado na app.',
        sections: [
          {
            id: 'd-convite', title: 'Entrar através de convite',
            blocks: [
              { t: 'p', x: 'É a forma recomendada. O Administrador cria a ficha da pessoa, com perfil, área e enfermaria, e envia o convite por e-mail.' },
              { t: 'steps', items: [
                'Abra o e-mail de convite e carregue no link (válido durante um período limitado; se expirar, peça o reenvio).',
                'Defina a sua palavra-passe (mínimo de 10 caracteres) e confirme-a.',
                'A conta fica ligada à sua ficha e entra de imediato na app, já com as permissões certas.'
              ] }
            ]
          },
          {
            id: 'd-criar-conta', title: 'Criar conta sem convite',
            blocks: [
              { t: 'fig', src: 'entrar.jpg', cap: 'Ecrã de entrada da app.', w: 'sm' },
              { t: 'steps', items: [
                'Confirme com o Coordenador da sua área que o seu e-mail profissional está registado na sua ficha.',
                'Abra a app e carregue em [[Criar conta (primeira vez)]].',
                'Escreva o e-mail e escolha a palavra-passe.',
                'Abra o e-mail de confirmação e carregue no link.',
                'Volte à app e carregue em [[Entrar]].'
              ] }
            ]
          },
          {
            id: 'd-palavra-passe', title: 'Palavra-passe',
            blocks: [
              { t: 'list', items: [
                '**Mudar:** clique no seu nome, no topo do ecrã, e escolha [[Mudar palavra-passe]]. A app pede a palavra-passe atual e a nova, duas vezes; a nova tem de ser diferente da atual.',
                '**Esqueceu-se:** no ecrã de entrada carregue em [[Entrar]], escreva o e-mail e escolha [[Esqueci-me da palavra-passe]]. Abra o link recebido e defina uma nova palavra-passe.',
                '**Verificação em dois passos (facultativa, recomendada a Administradores e Coordenadores):** clique no seu nome, escolha [[Verificação em dois passos]] e siga as instruções. A entrada passa a pedir também um código de 6 algarismos, mostrado por uma aplicação do telemóvel (Google Authenticator, Microsoft Authenticator ou semelhante). Se ficar sem o telemóvel, contacte um Administrador do Serviço.'
              ] }
            ]
          },
          {
            id: 'd-menu-conta', title: 'Menu de conta e sessão',
            blocks: [
              { t: 'fig', src: 'menu-conta.jpg', cap: 'O menu de conta abre-se ao clicar no nome ou no símbolo do utilizador.', w: 'sm' },
              { t: 'p', x: 'O seu nome e o seu perfil estão sempre visíveis no cabeçalho. Ao clicar no nome ou no símbolo abre-se uma pequena caixa com o nome, o e-mail e quatro opções: [[Mudar palavra-passe]], [[Verificação em dois passos]], [[Entrar com outra conta]] (útil em computadores partilhados do Serviço) e [[Terminar sessão]]. A caixa também se usa com o teclado: setas para escolher, {{Enter}} para confirmar e {{Esc}} para fechar.' },
              { t: 'p', x: '**Fim de sessão por inatividade:** em modo Cloud, a sessão termina ao fim de 30 minutos sem usar a app (valor definido pelos Administradores; 0 = nunca). Um minuto antes aparece um aviso com contagem decrescente e o botão [[Continuar ligado]]. Qualquer clique, tecla ou movimento na app, mesmo noutro separador do navegador, conta como atividade.' },
              { t: 'tip', x: 'Em computadores partilhados, termine sempre a sessão no fim do turno.' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 3
      {
        id: 'd-interface', n: '3', part: 'Começar', title: 'A interface', aud: 'todos',
        lead: 'Todas as vistas partilham a mesma estrutura e os mesmos gestos, para que o que se aprende numa sirva nas outras.',
        sections: [
          {
            id: 'd-estrutura', title: 'Estrutura do ecrã',
            blocks: [
              { t: 'fig', src: 'ecra-principal.jpg', cap: 'Ecrã principal, na vista Calendários › Mensal (dados fictícios).' },
              { t: 'list', items: [
                '**Barra lateral:** [[Início]], [[Calendários]], [[Serviço]], [[Escalas]], [[Ausências]], [[Aprovações]], [[Pessoas]] e [[Análises]]. [[Ausências]] ([[Todas as Ausências]], [[Ausências Gerais]] e [[Estágios]]) e [[Pessoas]] ([[Equipa]], [[Internos]] e [[Alunos]]) são grupos: um clique abre o grupo e a sua página, com uma explicação breve e um botão por secção, que indica quantos registos ou pessoas pode consultar; com essa página aberta, outro clique recolhe a lista. A app lembra-se da escolha neste dispositivo. A secção escolhida aparece em maiúsculas, no menu e no título, tal como o separador aberto dentro de cada secção. Se clicar no logótipo **MI** ou no nome da app, no topo, nos símbolos do fundo da barra ou no logótipo de [[Acerca]], vê a versão e a autoria. Cada pessoa vê apenas os separadores do seu perfil. Em baixo, o cartão **Modo de dados** indica se está ligado à Cloud e com que e-mail.',
                '**Cabeçalho:** título da secção, [[Pesquisar]], botão do tema, o seu nome e perfil (menu de conta) e, à direita, a ação principal da secção aberta: [[Nova Ausência]] ([[Pedir Ausência]] para os Membros) em Início, Calendários e Ausências; [[Novo Estágio]] em Estágios; [[Registar Troca]] em Escalas; [[Adicionar Membro]], [[Adicionar Interno]] ou [[Adicionar Aluno]] em Pessoas. Só aparece se o seu perfil a permitir. No canto superior direito, a roda dentada abre a [[Configuração]] e o ponto de interrogação abre [[Acerca]], com este manual.',
                '**Retroceder:** o botão do browser ou do telemóvel volta à secção anterior; se houver uma janela aberta, fecha-a primeiro.',
                '**Área de trabalho:** sub-vistas, filtros e conteúdo.'
              ] }
            ]
          },
          {
            id: 'd-inicio', title: 'Página inicial',
            blocks: [
              { t: 'fig', src: 'inicio.jpg', cap: 'Início, para um Coordenador de Área.' },
              { t: 'p', x: 'A app abre em [[Início]]. O conteúdo depende do perfil e resume o que está nos outros separadores; os botões de cada quadro abrem o separador respetivo.' },
              { t: 'table', head: ['Perfil', 'O que aparece'], rows: [
                ['Membro Plus e Membro Clássico', 'Os próximos turnos de urgência (60 dias), as ausências e os pedidos, com o seu estado, e os dias de férias por gozar deste ano e do próximo.'],
                ['Gestor de Sector', 'O mesmo e ainda: o que há por decidir, quem está ausente hoje na enfermaria e os alertas de cobertura e das escalas dos próximos 14 dias.'],
                ['Coordenador de Área', 'Os presentes e os ausentes de hoje em cada área, os alertas e os ausentes de todo o Serviço e, da sua área, o que há por decidir, com os dias de férias por validar.'],
                ['Administrador', 'Os presentes e os ausentes de hoje em cada área (passe o cursor ou toque no número para ver os nomes), o que há por decidir, os alertas e a data da última cópia de segurança, além dos quadros pessoais.'],
                ['Consulta', 'Os alertas e os ausentes de hoje na sua enfermaria.']
              ] },
              { t: 'note', x: 'O quadro dos turnos só existe nas áreas com escalas. Os pedidos recusados ou cancelados ficam visíveis durante 30 dias.' }
            ]
          },
          {
            id: 'd-pesquisa', title: 'Pesquisa rápida',
            blocks: [
              { t: 'p', x: 'Carregue em [[Pesquisar]] ou em {{Ctrl+K}} (no Mac, {{⌘+K}}) e escreva parte de um nome, de uma vista ou de uma data. A app propõe pessoas (abre a lista das suas ausências), vistas e sub-vistas. Use as setas e {{Enter}} para escolher.' }
            ]
          },
          {
            id: 'd-filtros', title: 'Filtros e preferências',
            blocks: [
              { t: 'list', items: [
                '**Botões de área:** [[Todas]], [[Área A]] a [[Área D]] e [[Coordenação/Direção]] filtram Calendários, Ausências, Equipa, Internos, Alunos, Aprovações e Análises. [[Por enfermaria]] desdobra a área escolhida nas suas enfermarias.',
                '**Listas longas:** as listas de ausências, pessoas, estágios e avaliações dividem-se em páginas de 50; as exportações incluem sempre todas as linhas. No telemóvel, cada linha aparece como um cartão e a ordem escolhe-se em [[Ordenar por]].',
                '**Hora da atualização:** no fundo da barra lateral vê a hora a que os dados foram lidos pela última vez. A app relê-os a cada alteração feita por outra pessoa e sempre que volta a abri-la ou o computador acorda.',
                '**Janelas com dados por gravar:** se clicar fora da janela, no ✕ ou em Escape, a app pergunta antes de perder o que escreveu.',
                '**Filtros de seleção múltipla:** nas listas de categorias, pessoas, razões, sectores e estados pode escolher uma ou várias opções.',
                '**Limpar:** [[Remover filtros]] repõe tudo; cada filtro ativo aparece como etiqueta que se retira individualmente.',
                '**Memória:** a vista, o agrupamento, os grupos recolhidos e os filtros de área ficam memorizados neste dispositivo.',
                '**Nomes clicáveis:** em qualquer vista, clicar no nome de uma pessoa abre [[Todas as Ausências]] só com as dessa pessoa. O Membro Clássico só abre as suas; o Membro Plus, também as dos colegas da sua enfermaria.',
                '**Resumos ao passar o cursor:** sobre uma ausência surge a pessoa, as datas, a duração, o turno e o estado.'
              ] }
            ]
          },
          {
            id: 'd-aparencia', title: 'Aparência',
            blocks: [
              { t: 'p', x: 'O botão do tema, no cabeçalho, percorre três temas: **Claro**, **Intermédio** (fundo escuro, com as caixas e as tabelas claras) e **Escuro**. Em [[Configuração]] › [[Aparência]] pode ainda escolher uma de 7 paletas de cores e uma de 6 fontes. Estas escolhas são pessoais e ficam neste dispositivo.' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 4
      {
        id: 'd-ausencias', n: '4', part: 'Trabalho diário', title: 'Ausências e pedidos', aud: 'todos',
        lead: 'Cada ausência tem uma pessoa, um intervalo de datas, uma razão, um período e um estado. A app calcula o resto.',
        sections: [
          {
            id: 'd-registar', title: 'Registar uma ausência',
            blocks: [
              { t: 'fig', src: 'nova-ausencia.jpg', cap: 'Nova ausência: duração, saldo de férias e alertas de cobertura calculados em tempo real.', w: 'sm' },
              { t: 'steps', items: [
                'Em [[Início]], [[Calendários]] ou [[Ausências]], carregue em [[Nova Ausência]] no cabeçalho, ou no **+** de um dia num calendário (a data fica preenchida).',
                'Quem gere escolhe a **Pessoa**; os restantes perfis registam apenas para si.',
                'Indique a **Data Início** e a **Data Fim**.',
                'Escolha a **Razão** e o **Período** (Dia completo, Manhã ou Tarde).',
                'Quem gere pode deixar o **Estado** como Aprovada ou Pendente.',
                'Acrescente **Observações**, se úteis, e carregue em [[Guardar]].'
              ] }
            ]
          },
          {
            id: 'd-razoes', title: 'Razões e contagem de dias',
            blocks: [
              { t: 'table', head: ['Razão', 'Desconta nas férias?', 'Notas'], rows: [
                ['Férias', 'Sim', 'Gasta os dias de férias do ano e os que transitaram de anos anteriores.'],
                ['Folgas', 'Não', ''],
                ['Baixa/Atestado', 'Não', 'Entra no indicador de absentismo. Pode registar-se por cima de férias já marcadas.'],
                ['Descanso compensatório', 'Não', ''],
                ['Estágio', 'Não', 'Criado automaticamente pelos estágios externos dos Internos.'],
                ['Licença', 'Não', 'Não desconta nos dias de férias.'],
                ['Comissão Gratuita - Formação', 'Não', 'Para formação em comissão gratuita de serviço. Precisa de aprovação como as outras e avisa se coincidir com um turno das escalas de urgência.'],
                ['Outro', 'Não', 'Use as Observações para precisar.']
              ] },
              { t: 'p', x: 'A duração conta **dias úteis**: excluem-se sábados, domingos, feriados nacionais, o feriado municipal de Lisboa (13 de junho) e os feriados configurados pelos Administradores. Manhã e Tarde contam meio dia. A janela mostra a duração e, para Férias, o saldo disponível antes e depois do pedido.' }
            ]
          },
          {
            id: 'd-estados', title: 'Estados e quem decide',
            blocks: [
              { t: 'table', head: ['Quem regista', 'Estado inicial', 'Quem decide'], rows: [
                ['Membro Clássico ou Membro Plus', 'Pendente', 'Gestor de Sector, Coordenador da área ou Administrador'],
                ['Gestor de Sector (para outra pessoa da enfermaria)', 'Aprovada (ou Pendente, se preferir)', '—'],
                ['Gestor de Sector (para si)', 'Pendente', 'Coordenador da área ou Administrador'],
                ['Coordenador ou Administrador', 'Aprovada (ou Pendente, se preferir)', '—']
              ] },
              { t: 'list', items: [
                '**Editar e cancelar:** os membros editam ou cancelam os seus pedidos enquanto estão pendentes, em [[Aprovações]] › [[Os Meus Pedidos de Ausência]]. Se um membro alterar um pedido, este volta a Pendente. Quando um Gestor ou Coordenador corrige uma ausência já decidida, a decisão mantém-se.',
                '**Ausências sobrepostas:** a app não aceita duas ausências da mesma pessoa nos mesmos dias (ou no mesmo meio dia). A exceção são os estágios, que podem coincidir com outra ausência, como férias gozadas durante um estágio externo, e a baixa durante as férias; cada dia conta sempre uma só vez.',
                '**Baixa durante as férias:** registe a baixa nas datas certas. A app assinala as férias com «Férias por corrigir», no Início, nas listas e em [[Aprovações]], até serem corrigidas. Quem aprova carrega em [[Corrigir férias]]: a app encurta, divide ou cancela as férias e devolve os dias ao saldo. Até lá, nesses dias conta a baixa.',
                '**Saldo de férias:** em [[Os Meus Pedidos de Ausência]] vê os dias do ano, os gozados e os disponíveis. Ver [[Férias por ano]], no capítulo das Aprovações.',
                '**Permanência temporária:** quem tem datas de permanência só conta nos mapas e na cobertura durante esse período.'
              ] },
              { t: 'note', x: 'Antes de guardar, a app simula o impacto e mostra um **Alerta de Cobertura Mínima** se a enfermaria ou a categoria da pessoa ficar abaixo do mínimo definido.' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 5
      {
        id: 'd-calendarios', n: '5', part: 'Trabalho diário', title: 'Calendários', aud: 'todos',
        lead: 'Cinco vistas complementares, todas com os mesmos filtros e exportações.',
        sections: [
          {
            id: 'd-cal-anual', title: '1. Anual',
            blocks: [
              { t: 'fig', src: 'calendario-anual.jpg', cap: 'Vista Anual: mapa de 12 meses.' },
              { t: 'p', x: 'Duas abas: **Mapa Anual (12 Meses)**, um mapa de calor com a intensidade de ausências em cada dia, e **Linha Temporal por Pessoa**, com uma linha por pessoa ao longo do ano. Clicar no nome de um mês abre esse mês na vista Mensal; clicar numa pessoa abre a lista das suas ausências.' }
            ]
          },
          {
            id: 'd-cal-mensal', title: '2. Mensal',
            blocks: [
              { t: 'p', x: 'Grelha de segunda a domingo, com fins de semana e feriados assinalados. Em cada dia: o número de presentes sobre o total (a vermelho, com ⚠, quando há alerta de cobertura) e as primeiras ausências; [[+ N mais...]] abre o detalhe do dia. Clique num dia para a vista Diário, numa ausência para a editar, ou no **+** para registar.' }
            ]
          },
          {
            id: 'd-cal-resumo', title: '3. Mensal (Resumo)',
            blocks: [
              { t: 'fig', src: 'calendario-resumo.jpg', cap: 'Mensal (Resumo): matriz nominal agrupada.' },
              { t: 'list', items: [
                '**Matriz Mensal Nominal:** pessoas × dias, agrupadas até três níveis à escolha (por omissão Área › Sector › Categoria; o 2.º e o 3.º podem ficar em «nenhum»). Clique num grupo para o recolher ou expandir, ou use os botões de cada nível e de «Tudo».',
                '**Matriz Mensal Agregada:** presentes, ausentes, efetivo e % de presença em FTE, com os mesmos três níveis de agregação e subtotais em cada nível. Os grupos recolhem-se com a seta ▸/▾ ou pelos botões de nível. Alertas de cobertura mínima: a vermelho (⚠) na linha exata da regra (sector, ou sector e categoria) e a âmbar (•) nos subtotais acima dela. A coluna final é a média dos dias úteis do mês.',
                '**Matriz Anual Agregada:** as mesmas linhas e níveis, com os 12 meses em colunas. Cada valor é a média diária do mês, calculada só com os dias úteis (sem fins de semana nem feriados); a última coluna é a média de todos os dias úteis do ano. Os meses futuros, e o mês em curso, aparecem em itálico com a indicação «previsão»/«em curso», porque contam apenas as ausências já registadas. A linha «Dias com alerta» mostra quantos dias de cada mês tiveram alerta de cobertura. Clique num mês para abrir a Matriz Mensal Agregada desse mês; «Anterior»/«Seguinte» mudam de ano.',
                '**Nomes por trás dos números:** nas duas matrizes agregadas, passe o cursor sobre um número (no telemóvel ou tablet, toque no número; um segundo toque fecha) para ver, numa janela, as pessoas que ele conta. Num dia, aparecem os nomes (com «manhã»/«tarde» nos meios-dias e o motivo nas ausências); num mês ou numa média, cada nome traz entre parênteses o número de dias contados. Na linha «Dias com alerta», a janela lista as datas. A janela respeita o perfil de quem consulta: quem não pode ver nomes vê apenas o número de pessoas.',
                'As três matrizes partilham os filtros do cimo da página. Cada aba exporta para CSV, XLSX e PDF, tal como está no ecrã (grupos recolhidos incluídos; no PDF pode escolher mostrar tudo). Por omissão, as exportações não incluem nomes; quem pode ver nomes tem a opção [[Incluir nomes nas exportações]], que acrescenta, por baixo de cada linha de Presentes e Ausentes, as pessoas contadas. Nas duas matrizes agregadas, os nomes aparecem em iniciais por baixo do nível mais baixo, com legenda no fim: na mensal, dia a dia (½ = meio-dia); na anual, mês a mês, só de quem esteve presente (ou ausente) mais de 10 dias úteis nesse mês. No PDF das matrizes agregadas, cada bloco (Presentes, Ausentes, Efetivo no Período e % Presença) começa numa página nova.'
              ] },
              { t: 'p', x: '**Títulos sempre visíveis:** nas tabelas longas de toda a app (Calendários, Equipa, Internos, Alunos, Aprovações, Análises, Escalas e Definições), a linha com os títulos das colunas fica no topo enquanto percorre as linhas. Quando a tabela é mais larga do que o ecrã, como acontece no telemóvel, desliza dentro da sua própria caixa, na vertical e na horizontal.' },
              { t: 'fig', src: 'calendario-agregada.jpg', cap: 'Matriz Mensal Agregada por Área › Sector › Categoria (sectores recolhidos).' },
              { t: 'fig', src: 'calendario-anual-agregada.jpg', cap: 'Matriz Anual Agregada: média dos dias úteis de cada mês.' }
            ]
          },
          {
            id: 'd-cal-semanal', title: '4. Semanal',
            blocks: [
              { t: 'p', x: 'Grelha pessoas × dias da semana, com o mesmo agrupamento recolhível em dois níveis e um rodapé com os presentes por categoria em cada dia.' }
            ]
          },
          {
            id: 'd-cal-diario', title: '5. Diário',
            blocks: [
              { t: 'fig', src: 'calendario-diario.jpg', cap: 'Vista Diário: presentes e ausentes do dia.' },
              { t: 'p', x: 'Duas caixas, **Presentes** e **Ausentes** (incluindo meios-dias de Manhã e Tarde), agrupadas até três níveis à escolha (Área, Sector, Categoria), cada nível recolhível. Inclui uma matriz Sector × Categoria com o resumo do dia e, nas áreas com escalas, quem está de Urgência nesse dia.' }
            ]
          },
          {
            id: 'd-avisos', title: 'Avisos Próximos e exportação',
            blocks: [
              { t: 'list', items: [
                '**Avisos Próximos:** painel recolhível no topo dos Calendários, com os pedidos por aprovar, as alterações e os dias de férias por decidir, os alertas de cobertura dos próximos 14 dias os avisos das escalas e as avaliações agendadas para os próximos 30 dias. [[Ocultar]] esconde-o.',
                '**Exportar PDF:** antes de gerar abre-se uma janela para escolher o papel (A4 ou A3), a orientação, o tamanho do texto e as secções a incluir. As escolhas ficam memorizadas.'
              ] }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- Ausências (v3.0.0)
      {
        id: 'd-listas', n: '6', part: 'Trabalho diário', title: 'Listas de ausências', aud: 'todos',
        lead: 'O separador Ausências reúne os registos em três listas, com os mesmos filtros, ordenação e exportações. Substitui a antiga vista «6. Lista» dos Calendários.',
        sections: [
          {
            id: 'd-li-tres', title: 'As três listas',
            blocks: [
              { t: 'fig', src: 'ausencias.jpg', cap: 'Ausências › Todas as Ausências, com os filtros no topo.' },
              { t: 'table', head: ['Lista', 'O que mostra'], rows: [
                ['[[Todas as Ausências]]', 'Todos os registos, estágios incluídos.'],
                ['[[Ausências Gerais]]', 'Todos os registos, exceto os estágios.'],
                ['[[Estágios]]', 'Só os estágios externos, que contam como ausência, com o nome do estágio e o local. Os estágios internos ficam em [[Pessoas]] › [[Internos]] › [[Estágios & Rotações]], onde ambos se criam e alteram.']
              ] },
              { t: 'note', x: 'Cada perfil vê as ausências que já podia consultar. O Membro Clássico vê apenas as suas. O Membro Plus vê também as dos colegas da sua enfermaria, exceto Coordenadores e Administradores, só dos períodos em que estiveram na enfermaria, com o motivo mas sem as observações. O perfil Consulta também não vê as observações.' }
            ]
          },
          {
            id: 'd-li-filtros', title: 'Filtros, ordenação e exportação',
            blocks: [
              { t: 'list', items: [
                '**Filtros:** área e enfermaria, categoria, pessoa, razão (exceto em [[Estágios]]), estado e datas ([[Todos os anos]], [[Este ano]] ou [[Entre datas…]]), além da pesquisa por texto. Cada lista guarda os seus.',
                '**Estado:** à partida aparecem as ausências aprovadas e as pendentes. Para ver as rejeitadas ou as canceladas, escolha-as no filtro do estado.',
                '**Ordenar:** clique no título de uma coluna; um segundo clique inverte a ordem. À partida, as mais recentes estão em cima.',
                '**Exportar:** CSV, XLSX, PDF e **.ICS**, um ficheiro que o Outlook ou o Google Calendar importam. Sai o que está na lista, com os filtros aplicados.',
                '**Ações:** [[Editar]] ou [[Ver]] abre a ausência; quem pode decidir tem também [[Aprovar]].'
              ] }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 6
      {
        id: 'd-servico', n: '6', part: 'Trabalho diário', title: 'Serviço', aud: 'gestao',
        lead: 'A vista Serviço mostra as quatro áreas lado a lado, para planear a cobertura em conjunto. Disponível para Administradores e Coordenadores de Área.',
        sections: [
          {
            id: 'd-sv-geral', title: 'Visão Geral',
            blocks: [
              { t: 'fig', src: 'servico.jpg', cap: 'Serviço › Visão Geral: um cartão por área.' },
              { t: 'p', x: 'Escolha o intervalo (De/Até, ou [[Hoje]], [[Próximos 7 dias]], [[Próximos 30 dias]]). Cada cartão mostra a área, o número de pessoas, os ausentes no primeiro dia e a tabela das ausências aprovadas (as primeiras cinco; [[Mostrar todas]] abre as restantes). O cartão **Direção e Coordenações** surge primeiro, para quem lhe tem acesso.' },
              { t: 'note', x: '**Privacidade:** a vista mostra apenas ausências aprovadas. O motivo é o verdadeiro, incluindo baixas e licenças; as observações não aparecem.' },
              { t: 'p', x: '**Descanso após a noite:** quem fez uma noite de urgência não conta como presente no dia seguinte, se for dia útil. Surge como «Descanso após a noite» nos calendários, no Serviço e na cobertura. Não é uma ausência registada: não gasta dias de férias nem entra no absentismo.' }
            ]
          },
          {
            id: 'd-sv-cobertura', title: 'Cobertura por Área',
            blocks: [
              { t: 'fig', src: 'servico-cobertura.jpg', cap: 'Cobertura por Área: presentes por dia útil, com alerta abaixo do mínimo.' },
              { t: 'p', x: 'Para cada área e enfermaria, o número de presentes em cada dia útil, separado por Especialistas, IFE e IFG, a vermelho quando abaixo do mínimo. Ao passar o cursor sobre um número surgem os nomes de quem está presente (a verde) e ausente (a vermelho).' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 7
      {
        id: 'd-aprovacoes', n: '7', part: 'Trabalho diário', title: 'Aprovações e auditoria', aud: 'todos',
        lead: 'O separador Aprovações tem duas faces: para quem gere, a fila de decisões; para os membros, os seus próprios pedidos.',
        sections: [
          {
            id: 'd-ap-decidir', title: 'Decidir pedidos', aud: 'gestao',
            blocks: [
              { t: 'fig', src: 'aprovacoes.jpg', cap: 'Pedidos Pendentes para Aprovação.' },
              { t: 'steps', items: [
                'Abra [[Aprovações]]. O número na barra lateral indica os pedidos à espera no seu âmbito.',
                'Leia cada cartão: pessoa, enfermaria, razão, período, dias úteis, saldo de férias e nota.',
                'Verifique a linha de cobertura: «Sem quebra de cobertura mínima prevista» ou a lista dos dias em risco.',
                'Carregue em [[Aprovar]] ou [[Rejeitar]]; [[Detalhes]] abre o pedido completo.'
              ] },
              { t: 'p', x: '**Alterações e Dias de Férias por Decidir** junta os pedidos para cancelar ou alterar ausências já aprovadas ([[Aceitar]] ou [[Recusar]]) e os dias de férias preenchidos pelas próprias pessoas ([[Validar]] ou [[Recusar]]). Os Gestores de Sector decidem as alterações da sua enfermaria; os dias de férias só são validados por Administradores e pelo Coordenador da área.' },
              { t: 'p', x: '**Decisões Recentes** lista o que foi decidido, por quem e quando.' },
              { t: 'p', x: '**Avisos por e-mail:** se os Administradores ligarem as notificações, quem pode aprovar (Administradores, Coordenador da área e Gestor da enfermaria) recebe um e-mail a cada pedido novo, e quem pediu recebe outro quando o pedido é aprovado ou recusado. O mesmo se passa com os pedidos de cancelamento ou alteração de ausências aprovadas e com os dias de férias por validar (estes só vão para Administradores e Coordenadores). Os e-mails indicam apenas a pessoa e as datas: o motivo e as notas consultam-se na app. Tudo aparece também na app, no número da barra lateral e nos Avisos Próximos.' }
            ]
          },
          {
            id: 'd-ap-meus', title: 'Os meus pedidos', aud: 'todos',
            blocks: [
              { t: 'p', x: 'Para Membros Clássicos e Plus, o separador mostra **Os Meus Pedidos de Ausência**, com o saldo de férias do ano e cada pedido com o seu estado. [[Novo Pedido]] abre a janela de ausência; [[Editar / Cancelar]] está disponível enquanto o pedido estiver pendente.' },
              { t: 'p', x: '**Cancelar ou alterar uma ausência aprovada:** carregue em [[Pedir cancelamento ou alteração]], escolha entre cancelar e alterar as datas e, se quiser, indique o motivo. A ausência mantém-se tal como foi aprovada até à decisão. Se o cancelamento for aceite, passa a [[Cancelada]] e os dias voltam ao saldo; se a alteração for aceite, passam a valer as novas datas. Enquanto não houver decisão, pode retirar o pedido.' }
            ]
          },
          {
            id: 'd-ap-ferias', title: 'Férias por ano', aud: 'todos',
            blocks: [
              { t: 'fig', src: 'ferias-ano.jpg', cap: 'Dias de férias de uma pessoa, ano a ano.', w: 'sm' },
              { t: 'p', x: 'Os dias disponíveis em cada ano são os **dias do ano** mais os **dias de anos anteriores** por gozar. Enquanto não se definirem os dias de um ano, contam os habituais da ficha da pessoa.' },
              { t: 'list', items: [
                '**Quem define:** os Administradores e o Coordenador da área, em [[Aprovações]] › [[Férias por Ano]] › [[Definir dias]].',
                '**A própria pessoa** pode preencher os seus dias em [[Preencher os meus dias]]. Só passam a contar depois de validados por um Administrador ou pelo Coordenador da área.',
                '**Dias de anos anteriores:** os que sobram passam automaticamente para os anos seguintes, sem limite de tempo, a menos que os Administradores definam um prazo. A contagem automática começa com o que sobrar de 2027; os dias que sobraram antes escrevem-se à mão. São os primeiros a ser gastos.',
                '**Exceder o saldo:** a app avisa, mas não impede. Os dias em excesso ficam assinalados a vermelho, com ⚠, nos calendários, nos mapas, nas tabelas e nas exportações. Não são descontados no ano seguinte, mas a app lembra-o junto ao saldo desse ano («⚠ 2 a mais em 2027»).'
              ] }
            ]
          },
          {
            id: 'd-ap-auditoria', title: 'Registo de auditoria', aud: 'gestao',
            blocks: [
              { t: 'p', x: 'Todas as criações, edições, remoções e decisões ficam no **Registo de Auditoria**, com data, autor, descrição e, em cada campo alterado, o valor anterior e o novo. O registo é escrito pela própria base de dados e ninguém o pode alterar a partir da app. Os Coordenadores consultam o registo de todas as áreas, incluindo as alterações feitas pelos Administradores. A app mostra as 200 entradas mais recentes, em páginas de 30; [[Mostrar todas]] lê o registo completo e o CSV inclui sempre tudo. Os Administradores podem apagar as entradas com mais de 24 meses em [[Configuração]] › [[Cloud e Cópias de Segurança]] (a própria limpeza fica registada).' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- Escalas (v2.23.0)
      {
        id: 'd-escalas', n: '8', part: 'Trabalho diário', title: 'Escalas de urgência', aud: 'todos',
        lead: 'As escalas da Urgência Interna e da Urgência Externa, lado a lado com as férias e as baixas. Na fase piloto, só para a Área C.',
        sections: [
          {
            id: 'd-es-mes', title: 'A escala do mês',
            blocks: [
              { t: 'fig', src: 'escalas.jpg', cap: 'Escalas: avisos e escala do mês.' },
              { t: 'p', x: 'O mês escolhe-se no topo e vale para as três abas: [[Escala do Mês]], [[Trocas e Turnos Extra]] (para quem gere a escala) e [[Turnos por Pessoa]]. Ao percorrer uma tabela, os títulos das colunas ficam sempre visíveis.' },
              { t: 'p', x: 'Cada linha é um dia. À esquerda, a **Urgência Interna**, com uma linha para cada escala (UI-1, UI-2 e UI-3) e o 1.º, o 2.º e o 3.º elemento de dia e de noite; à direita, a **Urgência Externa**, com a equipa e as pessoas do Serviço que a integram. Os fins de semana, os feriados e as tolerâncias têm fundo amarelo. Os botões [[Todas]], [[UI-1]], [[UI-2]] e [[UI-3]] escolhem as escalas visíveis (uma ou várias); a escolha fica memorizada neste dispositivo. A lista [[Todas as pessoas]] realça os turnos de uma só pessoa.' },
              { t: 'table', head: ['Turno', 'Dias úteis', 'Fins de semana, feriados e tolerâncias'], rows: [
                ['Urg. Interna, dia', '14-20h', '8-20h'],
                ['Urg. Interna, noite', '20-8h', '20-8h'],
                ['Urg. Externa, dia', 'Não há', '8-20h'],
                ['Urg. Externa, noite', '20-8h', '20-8h']
              ] },
              { t: 'table', head: ['Escala', 'Enfermarias'], rows: [
                ['UI-1', 'Med. 1-A, Med. 1-B, Med. 1-C e Med. 1-D'],
                ['UI-2', 'Med. 2-A, Med. 2-B, Med. 2-C e Med. 2-D'],
                ['UI-3', 'Med. 3-B e Med. 3-C']
              ] },
              { t: 'p', x: 'Quem não gere a escala vê apenas [[Os Meus Turnos]]. No calendário [[Diário]], um quadro mostra quem está de Urgência nesse dia.' }
            ]
          },
          {
            id: 'd-es-importar', title: 'Importar a Urgência Interna', aud: 'gestao',
            blocks: [
              { t: 'fig', src: 'escalas-importar.jpg', cap: 'Confirmação dos nomes antes de importar.', w: 'sm' },
              { t: 'p', x: 'A escala continua a ser feita no Excel; a app recebe o resultado. Importam os Administradores e os Coordenadores das áreas com escalas.' },
              { t: 'steps', items: [
                '**A partir do Google Drive:** em [[Escalas]], carregue em [[Importar de ligação]] e cole a ligação da folha, que tem de estar partilhada com «Qualquer pessoa com o link». **A partir de um ficheiro .xlsx:** carregue em [[Importar Excel]] e escolha-o.',
                'Confirme a que escala pertence: UI-1, UI-2 ou UI-3. A app sugere-a a partir do título da folha («Medicina 2» corresponde à UI-2). O mês e o ano são lidos da própria folha.',
                'Confirme quem é cada pessoa. A app sugere a ficha com o nome mais parecido e lembra-se das escolhas na importação seguinte.',
                'Leia os avisos e carregue em [[Importar]].'
              ] },
              { t: 'list', items: [
                '**Importar de novo** o mesmo mês substitui a escala anterior dessa UI, sem tocar nas outras duas, incluindo o que tenha sido alterado à mão; as trocas registadas mantêm-se.',
                '**Partilha por ligação:** enquanto estiver ativa, quem tiver a ligação consegue ler os nomes e os turnos. Se restringir o acesso no Google Drive, a app deixa de poder acompanhar a folha.',
                '**Nomes sem ficha na app** ficam na escala, em itálico, mas sem avisos.',
                '**Se os dias da semana do ficheiro não corresponderem ao mês indicado,** a app recusa-o: confirme as células do ano e do mês.'
              ] }
            ]
          },
          {
            id: 'd-es-folhas', title: 'Escalas atualizadas a partir da folha', aud: 'gestao',
            blocks: [
              { t: 'p', x: 'Uma escala importada com [[Importar de ligação]] passa a acompanhar a folha do Google. Sempre que alguém com o separador [[Escalas]] abre a app, as folhas são lidas de novo (no máximo de 5 em 5 minutos) e a escala recebe o que nelas mudou. Para não esperar, carregue em [[Atualizar agora]]. Cada UI e cada mês têm a sua ligação: importe-a uma vez por mês.' },
              { t: 'list', items: [
                '**Alterações vindas das folhas:** lista, na [[Escala do Mês]], de cada turno alterado, com quem saiu e quem entrou.',
                '**O que alterou na app mantém-se,** exceto se a folha mudar depois nesse mesmo turno. Nesse caso fica o que está na folha, com a indicação de que substituiu uma alteração feita na app.',
                '**Trocas:** mantêm-se. Se também passar a troca para a folha, a app reconhece-a e não a aplica duas vezes.',
                '**Nomes novos** que a app não reconheça entram na escala com um **?**. Carregue no nome, no aviso do topo, e indique quem é ou que é alguém de fora do Serviço.',
                '**Se a folha deixar de estar acessível,** mudar de mês, ficar vazia ou perder mais de 30% dos turnos, nada muda na escala e surge um aviso no topo e no [[Início]] de quem a gere. Se a folha estiver certa, importe-a outra vez.',
                '**Deixar de acompanhar:** importe um ficheiro Excel para a mesma UI e o mesmo mês. As folhas deixam de ser lidas uma semana depois do fim do mês.'
              ] }
            ]
          },
          {
            id: 'd-es-editar', title: 'Alterar a escala interna', aud: 'gestao',
            blocks: [
              { t: 'fig', src: 'escalas-editar.jpg', cap: 'Alterar um turno da Urgência Interna.', w: 'sm' },
              { t: 'p', x: 'Quem importa também pode corrigir a escala na app, turno a turno, ou preenchê-la de raiz. Cada alteração fica na auditoria.' },
              { t: 'list', items: [
                '**Acrescentar:** carregue em [[+]] no lugar vazio e escolha a pessoa. Se não tiver ficha na app, escreva o nome.',
                '**Alterar:** clique no nome, escolha outra pessoa e carregue em [[Guardar]].',
                '**Remover:** clique no nome e carregue em [[Remover da escala]].',
                '**Trocar:** se a pessoa estava escalada e trocou com outra, clique no nome e use [[Registar troca]], para ficarem visíveis quem saiu e quem entrou.'
              ] }
            ]
          },
          {
            id: 'd-es-externa', title: 'Urgência Externa: equipas e turnos extra', aud: 'gestao',
            blocks: [
              { t: 'p', x: 'A rotação das 16 equipas é fixa e já está na app. Basta indicar a equipa de cada pessoa, na sua ficha ou em [[Escalas]] › [[Equipas da Urg. Externa]], com a data de início.' },
              { t: 'list', items: [
                '**Mais de uma equipa:** acrescente tantas quantas a pessoa integrar.',
                '**Mudar de equipa:** escreva a data de início da nova, carregue em [[Terminar]] na linha da antiga (acaba na véspera) e acrescente a nova.',
                '**Turno fora da rotação:** [[Trocas e Turnos Extra]] › [[Turno extra na Urg. Externa]], com a data, o turno e o nome.'
              ] }
            ]
          },
          {
            id: 'd-es-trocas', title: 'Trocas', aud: 'gestao',
            blocks: [
              { t: 'p', x: 'Clique no nome de quem sai, na escala, e depois em [[Registar troca]] (ou use o botão com esse nome na aba [[Trocas e Turnos Extra]]), e escolha quem entra. Se o turno passar para alguém de fora do Serviço, escolha essa opção; o nome é facultativo. O turno passa a contar para quem entra e a escala mostra ⇄.' },
              { t: 'note', x: 'Se uma nova importação retirar da escala a pessoa que saía, a troca fica assinalada como **Sem efeito**: confirme-a e apague-a. Se a escala importada já trouxer a pessoa que entra, a troca não se aplica outra vez.' }
            ]
          },
          {
            id: 'd-es-totais', title: 'Turnos por pessoa', aud: 'gestao',
            blocks: [
              { t: 'fig', src: 'escalas-totais.jpg', cap: 'Turnos por Pessoa, por ordem decrescente do total.' },
              { t: 'p', x: 'A aba [[Turnos por Pessoa]] conta os turnos de cada pessoa no mês, com as trocas e os turnos extra já aplicados. Passe o cursor (ou toque) num número para ver as datas e as horas; clique no título de uma coluna para ordenar e clique no nome para realçar essa pessoa na escala.' }
            ]
          },
          {
            id: 'd-es-avisos', title: 'Avisos', aud: 'todos',
            blocks: [
              { t: 'p', x: 'Os avisos nunca impedem de gravar. Surgem a vermelho, com ⚠, na escala, na lista do topo, na importação, nas trocas, ao registar uma ausência e nos **Avisos Próximos** dos Calendários.' },
              { t: 'list', items: [
                '**Ausência:** pessoa escalada num dia em que está de férias, de baixa, de licença, de folga, em descanso compensatório, em comissão gratuita ou em estágio externo.',
                '**Noite na véspera de férias:** a noite termina às 8h do primeiro dia de férias.',
                '**Noite seguida de turno de dia:** a pessoa sai às 8h e volta a entrar no mesmo dia.',
                '**Noites em dias seguidos,** juntando a Urgência Interna e a Externa.',
                '**Dois turnos ao mesmo tempo:** em duas escalas da Urgência Interna, ou numa delas e na Externa.'
              ] },
              { t: 'note', x: 'Dia e noite na mesma data são aceitáveis e não geram aviso.' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 8
      {
        id: 'd-equipa', n: '8', part: 'Gestão', title: 'Equipa', aud: 'gestao',
        lead: 'As fichas das pessoas, as colocações por período, os perfis e as contas de acesso.',
        sections: [
          {
            id: 'd-eq-lista', title: 'Lista da equipa',
            blocks: [
              { t: 'fig', src: 'equipa.jpg', cap: 'Equipa: lista com pesquisa, ordenação e estado da conta.' },
              { t: 'list', items: [
                '**Pesquisa** por nome (sem distinguir acentos nem maiúsculas), n.º mecanográfico ou n.º de aluno.',
                '**Ordenação:** clique no título de qualquer coluna.',
                '**Tipo de lista:** [[Membros da Equipa]] ou [[Utilizadores fora da equipa]].',
                '**Estado da conta:** ponto verde (ativa), laranja (convite por aceitar) ou cinzento (sem conta).',
                '**Saldos de férias** de cada pessoa, no ano escolhido.'
              ] }
            ]
          },
          {
            id: 'd-eq-ficha', title: 'Ficha da pessoa',
            blocks: [
              { t: 'fig', src: 'ficha-pessoa.jpg', cap: 'Ficha de um membro da equipa.', w: 'sm' },
              { t: 'p', x: '[[Adicionar Membro]] cria uma ficha; [[Editar]] abre uma existente. Campos principais:' },
              { t: 'list', items: [
                '**Identificação:** título (opcional; em branco por omissão), nome, e-mail profissional (usado para entrar na app).',
                '**Enquadramento:** enfermaria, categoria (Especialista, IFE, IFG, Aluno, Outro), especialidade da Ordem dos Médicos.',
                '**Números:** n.º mecanográfico e n.º da OM (médicos); faculdade, ano curricular e n.º de aluno (alunos).',
                '**Acesso:** perfil e plafond anual de férias (em dias úteis). São os dias habituais; os de cada ano definem-se em [[Aprovações]] › [[Férias por Ano]].',
                '**Permanência:** datas de início e fim, só para colocações temporárias.',
                '**Equipas da Urgência Externa** (áreas com escalas): uma ou mais equipas, com data de início e de fim (ver [[Escalas]]).',
                '**Estado:** Membro ativo ou inativo (os inativos deixam de contar, mas o histórico mantém-se). Ao carregar em [[Remover]], na Equipa, nos Internos ou nos Alunos, a app propõe desativar em vez de eliminar.'
              ] },
              { t: 'note', x: 'Os Coordenadores só colocam pessoas em enfermarias da sua área e não atribuem o perfil de Administrador. Ninguém altera o seu próprio perfil.' }
            ]
          },
          {
            id: 'd-eq-colocacoes', title: 'Colocações por período',
            blocks: [
              { t: 'p', x: 'Cada pessoa tem um histórico de colocações (enfermaria e datas), editável na ficha. Quando alguém muda de enfermaria ou de área, os calendários, as análises e as exportações contam-no na enfermaria onde estava em cada dia, e o Coordenador da área anterior continua a ver o período em que a pessoa lá esteve.' },
              { t: 'p', x: 'Ao mudar a enfermaria na ficha (Equipa, Internos ou Alunos), a app pergunta como registar a alteração: **Correção**, quando a enfermaria anterior estava errada (a colocação actual passa a ser a nova enfermaria desde o seu início, e o passado conta logo na enfermaria certa), ou **Mudança**, quando a pessoa passa a outra enfermaria a partir de uma data (até à véspera conta na anterior).' }
            ]
          },
          {
            id: 'd-eq-contas', title: 'Convites e contas', aud: 'admin',
            blocks: [
              { t: 'steps', items: [
                'Na ficha, preencha o e-mail e os dados de acesso.',
                'Assinale «Enviar convite por e-mail ao guardar», ou use [[Guardar e enviar convite]].',
                'A pessoa recebe o e-mail, define a palavra-passe e a conta fica ligada à ficha.',
                'Se o convite expirar ou se perder, [[Reenviar convite]] na secção **Conta de acesso**.'
              ] },
              { t: 'p', x: '[[Convidar sem conta]] permite enviar de uma vez convites a todas as pessoas que ainda não têm conta, pela app ou preparando um e-mail.' }
            ]
          },
          {
            id: 'd-eq-fora', title: 'Utilizadores fora da equipa e âmbitos', aud: 'admin',
            blocks: [
              { t: 'p', x: 'Algumas pessoas precisam de acesso sem pertencerem à equipa clínica (por exemplo, o Secretariado). Na ficha, escolha **Utilizador fora da equipa**: indica-se a função (texto livre), o perfil e os **âmbitos de acesso**.' },
              { t: 'list', items: [
                '**Âmbitos:** uma ou várias áreas, uma ou várias enfermarias e/ou a Direção e Coordenações. O perfil aplica-se em cada âmbito.',
                'Estes utilizadores **não aparecem** em listas, calendários, contagens, cobertura nem análises, e não registam ausências.',
                'Também um membro da equipa pode receber âmbitos adicionais, além da sua enfermaria.',
                'Só os Administradores alteram o tipo de utilizador, a função e os âmbitos.'
              ] }
            ]
          },
          {
            id: 'd-eq-xlsx', title: 'Importação e exportação',
            blocks: [
              { t: 'steps', items: [
                'Carregue em [[Modelo XLSX]] para descarregar o ficheiro Excel modelo, com listas e instruções.',
                'Preencha uma linha por pessoa.',
                'Carregue em [[Importar XLSX]]. Pessoas com o mesmo e-mail ou nome são atualizadas, sem duplicar; uma célula vazia ou uma coluna em falta mantém o que está na ficha.',
                'Antes de confirmar, veja por baixo de cada nome o que muda. Uma mudança do perfil de acesso surge a vermelho.'
              ] },
              { t: 'note', x: '**Internos ainda sem enfermaria:** um Administrador pode importá-los com a coluna Sector vazia. Ficam na área provisória **Por atribuir**, criada pela app. Quando souber as enfermarias, preencha-as no mesmo ficheiro e importe-o de novo: a enfermaria passa a contar desde o início do estágio.' },
              { t: 'p', x: 'A equipa exporta-se para CSV, XLSX formatado ou PDF, com escolha de Sector, Categoria, Função, Especialidade e Estado.' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 9
      {
        id: 'd-internos', n: '9', part: 'Gestão', title: 'Internos (IFE e IFG)', aud: 'gestao',
        lead: 'O acompanhamento formativo dos Internos de Formação Específica e Geral, sincronizado com a Equipa e os Calendários.',
        sections: [
          {
            id: 'd-in-lista', title: 'Lista de Internos',
            blocks: [
              { t: 'fig', src: 'internos.jpg', cap: 'Internos › Lista de Internos.' },
              { t: 'p', x: 'Para cada interno: início do internato, ano, n.º mecanográfico, n.º da OM, Orientador de Formação (um Especialista), especialidade, serviço ou hospital de origem e notas de formação. Novos internos recebem o perfil Membro Clássico.' }
            ]
          },
          {
            id: 'd-in-estagios', title: 'Estágios & Rotações',
            blocks: [
              { t: 'list', items: [
                '**Estágio Externo:** cria e mantém automaticamente uma ausência «Estágio» nos Calendários, para que o interno não conte como presente durante a rotação. Essa ausência só se altera ou elimina no próprio estágio.',
                '**Estágio Interno:** fica apenas no registo formativo.',
                'Exportável para calendário (.ics).'
              ] }
            ]
          },
          {
            id: 'd-in-avaliacoes', title: 'Avaliações',
            blocks: [
              { t: 'p', x: 'Agende e classifique avaliações. Para agendar bastam a data e, nos IFE de Medicina Interna, o ano do internato; a classificação (1,0 a 20,0), a designação, o estágio associado, até três elementos do júri e as observações podem ser preenchidos depois.' },
              { t: 'list', items: [
                '**Tipos:** IFE de Medicina Interna têm «Avaliação Anual» e «Avaliação de Estágio Externo» (1.º a 5.º ano); restantes IFE e IFG têm «Avaliação de Estágio».',
                '**Alertas de conflito:** a app avisa quando já existe outra avaliação na mesma data e destaca, a vermelho, um elemento do júri com outra avaliação no mesmo dia.'
              ] }
            ]
          },
          {
            id: 'd-in-mapa', title: 'Mapa Temporal (Gantt)',
            blocks: [
              { t: 'fig', src: 'internos-mapa.jpg', cap: 'Mapa Temporal dos internos.' },
              { t: 'p', x: 'Visão anual, mês a mês, com a permanência de cada interno e os estágios (externos e internos, com as cores da legenda), filtrável por área e enfermaria, e totais mensais de IFE e IFG.' },
              { t: 'list', items: [
                '**Contagem «presentes/alocados»:** em cada sector e nas linhas finais, «8/12» significa 8 presentes em 12 alocados nesse mês. Conta como presente quem esteve ao serviço em mais de metade dos dias úteis do mês em que esteve alocado, descontadas todas as ausências aprovadas (férias, baixas, formação, estágios externos, etc.). Os estágios internos contam como presença. Nos meses futuros, contam as ausências já aprovadas.',
                '**Mudanças de enfermaria:** cada pessoa conta, em cada mês, na enfermaria onde passou mais dias; por isso, pode surgir em mais do que um sector, mas conta uma só vez no total do serviço.',
                '**Exportar:** [[Exportar…]] abre uma caixa de diálogo para escolher o formato (PDF, XLSX ou CSV), o mapa completo com nomes ou só os totais por sector, os nomes dos estágios e, no PDF, o papel, a orientação, o tamanho do texto e uma página por sector. Respeita os filtros do ecrã. No XLSX, a folha «Presentes e alocados» traz os números em colunas separadas, para cálculos; no CSV, surgem em linhas separadas.'
              ] }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 10
      {
        id: 'd-alunos', n: '10', part: 'Gestão', title: 'Alunos', aud: 'gestao',
        lead: 'Os estudantes de Medicina em estágio no Serviço.',
        sections: [
          {
            id: 'd-al-tudo', title: 'Lista, avaliações e mapa',
            blocks: [
              { t: 'list', items: [
                '**Lista de Alunos:** faculdade (FMUL por omissão), ano curricular (6.º ano por omissão), n.º de aluno, tutor (Especialista ou IFE) e período de permanência.',
                '**Avaliações:** classificação de 0,0 a 20,0, com alertas cruzados de data e júri com as avaliações dos internos.',
                '**Mapa Temporal:** permanências ao longo do ano, com a contagem mensal «presentes/alocados» e a exportação para PDF, XLSX e CSV, tal como no mapa dos Internos.',
                'Exportação para CSV, XLSX, PDF e .ics. Os alunos recebem o perfil Sem Acesso.'
              ] }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 11
      {
        id: 'd-analises', n: '11', part: 'Gestão', title: 'Análises', aud: 'todos',
        lead: 'Indicadores para qualquer intervalo de datas, cruzados por área, enfermaria, categoria, pessoa e razão. Cada perfil vê apenas o seu âmbito.',
        sections: [
          {
            id: 'd-an-abas', title: 'As sete abas',
            blocks: [
              { t: 'fig', src: 'analises.jpg', cap: 'Análises › Resumo.' },
              { t: 'table', head: ['Aba', 'Conteúdo'], rows: [
                ['[[Resumo]]', 'Indicadores principais e destaques do período.'],
                ['[[Evolução]]', 'Taxa de presença mensal, ausências por dia da semana e quadro mensal.'],
                ['[[Áreas e Sectores]]', 'Comparação entre áreas e enfermarias.'],
                ['[[Categorias]]', 'Especialistas, IFE, IFG e outras categorias.'],
                ['[[Absentismo e Episódios]]', 'Absentismo por doença e número de episódios.'],
                ['[[Pessoas e Férias]]', 'Ausências e saldo de férias por pessoa.'],
                ['[[Cobertura]]', 'Dias críticos abaixo do mínimo.']
              ] }
            ]
          },
          {
            id: 'd-an-definicoes', title: 'Definições dos indicadores',
            blocks: [
              { t: 'list', items: [
                '**Taxa de presença** = 1 − (dias úteis de ausência ÷ capacidade em dias úteis).',
                '**Absentismo por doença** = dias úteis de Baixa/Atestado ÷ capacidade em dias úteis.',
                '**Episódio** = um registo de ausência com pelo menos um dia útil no período.',
                '**Capacidade** = soma, por pessoa, dos dias úteis em que estava colocada no âmbito analisado.'
              ] },
              { t: 'p', x: 'Cada aba exporta o seu CSV. O PDF permite escolher as secções; o XLSX completo tem cinco folhas (Resumo, Por Razão, Por Sector, Por Pessoa e Férias, Dias Críticos).' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 12
      {
        id: 'd-definicoes', n: '12', part: 'Gestão', title: 'Configuração', aud: 'gestao',
        lead: 'Abre-se na roda dentada, no canto superior direito. Tem seis sub-separadores para Administradores e Coordenadores. Os Administradores configuram as regras gerais, que os Coordenadores só consultam; cada Coordenador altera as regras de cobertura da sua área.',
        sections: [
          {
            id: 'd-def-cobertura', title: 'Regras de Cobertura',
            blocks: [
              { t: 'fig', src: 'definicoes-cobertura.jpg', cap: 'Regras de Cobertura: mínimos por enfermaria e categoria.' },
              { t: 'p', x: 'Matriz editável Enfermaria × Categoria (Esp., IFE, IFG, Outro) e **Mín. Total**. Quando os presentes de um dia ficam abaixo do mínimo, surgem alertas nos calendários, nas aprovações e na vista Serviço. Os Alunos não entram nas contagens de cobertura. A Direção e as Coordenações têm uma única regra conjunta (mínimo de presentes), definida pelos Administradores.' }
            ]
          },
          {
            id: 'd-def-areas', title: 'Áreas e Enfermarias', aud: 'admin',
            blocks: [
              { t: 'p', x: 'Criar uma área (código, nome, cor e, se quiser, a respetiva Coordenação), alterar o nome e a cor, acrescentar enfermarias ou remover uma área. Uma área só se remove quando nenhuma enfermaria sua tem pessoas ativas; as enfermarias ficam inativas, o histórico mantém-se e a área pode ser reativada.' },
              { t: 'p', x: '**Escalas de urgência:** escolha as áreas que usam o separador [[Escalas]]. Na fase piloto, só a Área C.' }
            ]
          },
          {
            id: 'd-def-feriados', title: 'Feriados e Férias', aud: 'admin',
            blocks: [
              { t: 'p', x: 'Os feriados nacionais e o municipal de Lisboa são calculados automaticamente para cada ano. Acrescente feriados pontuais (só num ano) ou recorrentes (todos os anos); entram de imediato na contagem de dias úteis.' },
              { t: 'p', x: '**Férias que Transitam de Ano:** escolha se os dias de anos anteriores podem ser gozados sem limite de tempo (por omissão) ou só até uma data de cada ano, e o primeiro ano cujos dias por gozar transitam automaticamente.' }
            ]
          },
          {
            id: 'd-def-copias', title: 'Cloud e Cópias de Segurança', aud: 'gestao',
            blocks: [
              { t: 'list', items: [
                '**Cópia semanal:** de 7 em 7 dias, ao abrir a app, Administradores e Coordenadores recebem uma cópia JSON. Na app Windows é guardada automaticamente em Documentos\\Gestão de Pessoas\\Backups (12 mais recentes); na web a app pergunta primeiro se quer descarregar ([[Descarregar agora]] ou [[Agora não]], que volta a perguntar no dia seguinte).',
                '**Aviso aos Administradores:** se a última cópia completa do Serviço tiver mais de 7 dias, surge um aviso com o botão [[Fazer cópia agora]].',
                '**Exportar/Importar Backup JSON:** cópia manual completa (pessoas, histórico de colocações, áreas e enfermarias, ausências, estágios, avaliações, escalas de urgência, regras e feriados). Não inclui o registo de auditoria. As cópias feitas antes da versão 2.20.0 não têm o histórico de colocações: faça uma nova.',
                '**Repor cópia de segurança (só Administradores, em Modo Cloud):** substitui os dados do Serviço pelos de uma cópia feita por um Administrador. A app mostra primeiro o que vai mudar e que pessoas serão apagadas, pede que escreva REPOR e guarda uma cópia do estado atual. A reposição é feita por inteiro ou não é feita. As contas de acesso das pessoas que constam da cópia mantêm-se.'
              ] },
              { t: 'p', x: '**Segurança, Notificações e Auditoria** (só Administradores):' },
              { t: 'list', items: [
                '**Terminar sessão após inatividade:** minutos sem usar a app até a sessão terminar (30 por omissão; 0 = nunca). Protege os computadores partilhados do Serviço.',
                '**Notificações por e-mail de pedidos de ausência:** liga ou desliga os avisos por e-mail (desligados por omissão): pedidos novos, pedidos de cancelamento ou alteração, dias de férias por validar e as respetivas decisões.',
                '[[Limpar auditoria com mais de 24 meses]]: apaga definitivamente as entradas antigas do registo de auditoria. Faça antes uma cópia de segurança.'
              ] },
              { t: 'tip', x: 'Se duas pessoas editarem o mesmo registo ao mesmo tempo, a segunda recebe um aviso e nada se perde: feche a janela, abra-a de novo, veja o que mudou e volte a gravar.' },
              { t: 'warn', x: 'As cópias contêm dados pessoais. Guarde-as apenas em locais seguros do Serviço.' }
            ]
          },
          {
            id: 'd-def-verificacao', title: 'Verificação de Colocações', aud: 'admin',
            blocks: [
              { t: 'p', x: 'Compara o histórico de colocações de cada pessoa ativa com a enfermaria indicada na ficha e lista o que não bate certo, porque estas incoerências mudam a área ou a enfermaria em que a pessoa é contada nas matrizes. O número entre parênteses no nome do separador, e o número vermelho na roda dentada da [[Configuração]], no canto superior direito, indicam quantas situações há a rever.' },
              { t: 'list', items: [
                '**Mudança gravada automaticamente:** mudança criada antes da versão 2.15.1, quando alterar a enfermaria na ficha contava sempre como mudança a partir desse dia. [[Foi mudança]] confirma-a; [[Foi correção]] passa o período anterior para a nova enfermaria, como se a pessoa sempre lá tivesse estado.',
                '**Enfermaria actual diferente do histórico:** [[Acertar ficha]] faz a ficha indicar a enfermaria da colocação em vigor.',
                '**Intervalo sem colocação:** [[Fechar intervalo]] prolonga a colocação anterior até à véspera da seguinte.',
                '**Colocações sobrepostas, sem colocação em vigor hoje ou numa enfermaria desativada:** use [[Abrir ficha]] e corrija o Histórico de colocações.'
              ] }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 13
      {
        id: 'd-perfis', n: '13', part: 'Referência', title: 'Perfis e permissões', aud: 'todos',
        lead: 'O perfil decide o que cada pessoa vê e pode fazer. As regras são aplicadas na própria base de dados, e não apenas no ecrã.',
        sections: [
          { id: 'd-perfis-tabela', title: 'Os sete perfis', blocks: [ROLES_TABLE] },
          {
            id: 'd-perfis-regras', title: 'Regras gerais',
            blocks: [
              { t: 'list', items: [
                '**Administradores:** inicialmente o Diretor do Serviço e o responsável pela app; só um Administrador atribui o perfil de Administrador.',
                '**Direção e Coordenações:** a informação destes grupos só é visível a quem lhes pertence e aos Coordenadores (para consulta). Cada Coordenador edita apenas a sua área, salvo se for também Administrador.',
                '**Outras áreas:** os Coordenadores consultam a informação integral de todas as áreas (fichas, colocações, ausências com o motivo e as observações, pedidos, estágios, avaliações, escalas de urgência, definições e auditoria), mas só alteram a sua.',
                '**Gestor de Sector:** acrescenta, altera e remove as pessoas da sua enfermaria (membros, internos e alunos) com os perfis Membro Plus, Membro Clássico, Consulta ou Sem Acesso. Não cria Gestores nem Coordenadores e só coloca pessoas na sua enfermaria; as transferências para outras enfermarias continuam a cargo do Coordenador.',
                '**Membro Plus:** vê apenas os nomes das pessoas da sua enfermaria; nos Internos e Alunos vê também a identificação e os estágios, mas não as avaliações. Nos calendários e nas listas de ausências, as dos outros aparecem com o motivo, mas sem as observações, e só dos períodos em que cada pessoa esteve na enfermaria; as dos Coordenadores e Administradores não aparecem.',
                '**Consulta:** vê, sem alterar, as pessoas e as ausências da sua enfermaria, com o motivo mas sem as observações.',
                '**Membro Clássico:** vê apenas os seus próprios dados; nos calendários, das outras pessoas vê só os números de presenças e ausências, sem nomes.',
                '**Separador Análises:** não está disponível para os perfis Membro Plus e Membro Clássico.',
                '**Escalas (áreas com escalas):** todos os Coordenadores veem a escala completa; os Administradores e os Coordenadores das áreas com escalas importam e alteram a Urgência Interna e registam trocas e turnos extra; os Gestores de Sector veem a escala completa e definem as equipas da Urgência Externa das pessoas da sua enfermaria; as restantes pessoas veem os seus próprios turnos; o perfil Consulta vê os da sua enfermaria.',
                '**Âmbitos adicionais:** atribuídos por um Administrador (ver capítulo 10).'
              ] }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 14
      {
        id: 'd-privacidade', n: '14', part: 'Referência', title: 'Privacidade e segurança', aud: 'todos',
        lead: 'Os dados são tratados exclusivamente para a gestão interna de pessoas do Serviço, de acordo com o RGPD.',
        sections: [
          {
            id: 'd-rgpd', title: 'Proteção de dados',
            blocks: [
              { t: 'list', items: [
                '**Dados tratados:** identificação e contacto profissional, enquadramento (área, enfermaria, histórico de colocações, categoria, especialidade, perfil, permanência), ausências e férias, estágios, avaliações formativas, escalas de urgência (turnos, trocas e equipas) e registo de alterações.',
                '**Onde ficam:** numa base de dados (Supabase/PostgreSQL) com ligação cifrada, reservada a utilizadores autenticados do Serviço. O código da app não contém dados da equipa.',
                '**Serviços da Google:** os e-mails da app são enviados por uma conta Gmail, com o nome e as datas, nunca com o motivo nem as notas. As escalas da Urgência Interna podem ser lidas de folhas do Google partilhadas por ligação; quem tiver a ligação pode abrir a folha.',
                '**Quem acede:** cada pessoa acede apenas ao que o seu perfil permite, regra aplicada na base de dados (Row-Level Security).',
                '**Conservação:** sem limite de tempo, para manter o histórico do Serviço. Nada é apagado automaticamente; os Administradores e o Coordenador da área podem eliminar registos a pedido do titular.',
                '**Direitos:** acesso, retificação ou eliminação, a pedir ao Coordenador da área ou à Direção do Serviço; para questões de proteção de dados, o Encarregado de Proteção de Dados (EPD/DPO) da ULS Santa Maria.'
              ] },
              { t: 'tip', x: 'O texto completo da informação de privacidade está em [[Acerca]] › [[Resumo & Sobre]].' }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 15
      {
        id: 'd-faq', n: '15', part: 'Referência', title: 'Perguntas frequentes', aud: 'todos',
        lead: 'Respostas rápidas às dúvidas mais comuns.',
        sections: [
          {
            id: 'd-faq-lista', title: 'Dúvidas comuns',
            blocks: [
              { t: 'list', cls: 'faq', items: [
                '**«O meu e-mail não está registado.»** Peça ao Coordenador da sua área que confirme o e-mail na sua ficha, ou ao Administrador que lhe envie um convite.',
                '**«Não recebi o e-mail de convite ou de confirmação.»** Veja a pasta de lixo eletrónico/spam. Se não estiver lá, peça o reenvio.',
                '**«O link do convite já não funciona.»** Os links expiram. Peça [[Reenviar convite]] ao Administrador.',
                '**«Não vejo o separador Aprovações (ou Internos, ou Serviço).»** O seu perfil não o inclui. Fale com o Coordenador da sua área.',
                '**«Não consigo editar um pedido.»** Só se editam pedidos pendentes. Depois de decidido, peça a alteração a quem gere a enfermaria.',
                '**«A duração do pedido parece errada.»** A app conta apenas dias úteis e desconta fins de semana e feriados; meios-dias contam 0,5.',
                '**«Aparece um alerta de cobertura.»** Algum dia fica abaixo do mínimo definido para a enfermaria. O pedido pode ser submetido na mesma; quem decide verá o alerta.',
                '**«A app Windows diz que há uma versão nova.»** Carregue no link do aviso e instale por cima; os dados não se perdem, porque estão na Cloud.',
                '**«A app diz Sem ligação.»** Não conseguiu obter os dados do Serviço, quase sempre por falta de internet. Volta a tentar sozinha; também pode carregar em [[Tentar de novo]].',
                '**«Vejo dados antigos.»** Recarregue a página ({{F5}}). Na app web instalada, feche e volte a abrir.'
              ] }
            ]
          }
        ]
      },
      // ---------------------------------------------------------------- 16
      {
        id: 'd-glossario', n: '16', part: 'Referência', title: 'Glossário', aud: 'todos',
        lead: 'Termos usados na app e neste manual.',
        sections: [
          {
            id: 'd-glossario-lista', title: 'Termos',
            blocks: [
              { t: 'table', cls: 'glossary', head: ['Termo', 'Significado'], rows: [
                ['Área', 'Agrupamento de enfermarias com uma Coordenação própria (A, B, C, D).'],
                ['Âmbito', 'Área, enfermaria ou grupo (Direção e Coordenações) a que um utilizador tem acesso.'],
                ['Capacidade', 'Dias úteis em que as pessoas estavam colocadas no âmbito analisado.'],
                ['Cobertura mínima', 'Número mínimo de presentes por enfermaria e categoria, em cada dia útil.'],
                ['Colocação', 'Enfermaria em que uma pessoa está num dado período.'],
                ['Dia útil', 'Dia de semana que não é feriado.'],
                ['Equipa da Urgência Externa', 'Uma das 16 equipas que asseguram a Urgência Externa numa rotação fixa.'],
                ['FTE', 'Equivalente a tempo completo; um meio-dia conta 0,5.'],
                ['IFE / IFG', 'Interno de Formação Específica / Interno de Formação Geral.'],
                ['Modo Cloud / Local', 'Dados partilhados na base de dados do Serviço / dados apenas neste dispositivo.'],
                ['Dias de férias do ano', 'Dias úteis de férias atribuídos a cada pessoa num ano; somam-se-lhes os dias por gozar de anos anteriores.'],
                ['Utilizador fora da equipa', 'Pessoa com conta e perfil que não integra a equipa clínica (p. ex., Secretariado).']
              ] }
            ]
          }
        ]
      }
    ]
  };


  // ==========================================================================
  // INSTALAR A APP (uma página)
  // ==========================================================================
  var instalacao = {
    id: 'instalacao',
    title: 'Instalar a App',
    subtitle: 'Windows, Mac, Android, iPhone e iPad',
    file: 'Instalar-App-Gestao-Pessoas-MI.pdf',
    onePage: true,
    chapters: [
      {
        id: 'i-instalar', n: '1', title: 'Instalar a app web', aud: 'todos',
        lead: 'Instalada a partir do browser, a app tem ícone e janela próprios, atualiza-se sozinha e usa a mesma conta e os mesmos dados. Não é preciso descarregar nenhum programa.',
        sections: [
          { id: 'i-endereco', title: 'Endereço', blocks: [QR] },
          { id: 'i-sistemas', title: 'Passos em cada sistema', blocks: [PLATFORMS,
            { t: 'tip', x: 'Depois de instalar, abra a app pelo ícone MI e entre com o seu e-mail profissional e a sua palavra-passe. Os nomes dos menus podem variar ligeiramente com a versão do browser. Mais ajuda: Guia Rápido e Manual Detalhado, em [[Acerca]] › [[Manual de Utilização]].' }
          ] }
        ]
      }
    ]
  };

  [resumido, detalhado, instalacao].forEach(function (m) {
    m.chapters.forEach(function (ch, i) { ch.n = String(i + 1); });
  });

  App.ManualContent = {
    imgBase: IMG,
    manuals: { resumido: resumido, detalhado: detalhado, instalacao: instalacao },
    order: ['resumido', 'detalhado', 'instalacao']
  };
})(typeof window !== 'undefined' ? window : globalThis);
