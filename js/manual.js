(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  function safePdfText(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/⚠/g, '(!)')
      .replace(/⏳/g, '(P)')
      .replace(/🇵🇹/g, '[PT]')
      .replace(/✓/g, 'OK')
      .replace(/—/g, '-')
      .replace(/–/g, '-')
      .replace(/…/g, '...')
      .replace(/•/g, '-')
      .replace(/↔/g, '<->')
      .replace(/×/g, 'x')
      .replace(/[\uD800-\uDFFF]/g, '');
  }

  function getSections() {
    var sectorList = (App.CONFIG.SECTORS || []).map(function (s) { return s.label; }).join(', ');
    var areaList = (App.CONFIG.AREAS || []).map(function (a) {
      var ws = (App.CONFIG.SECTORS || []).filter(function (s) { return s.areaId === a.id && !s.isCoordination; }).map(function (s) { return s.label; });
      return a.name + ': ' + ws.join(', ');
    }).join('; ');
    var reasonList = (App.CONFIG.ABSENCE_REASONS || []).map(function (r) {
      return r.label + (r.consumesQuota ? ' (desconta no plafond de férias)' : '');
    });

    return [
      {
        id: 'intro',
        number: '1',
        title: 'Introdução, Modos de Dados e Aparência',
        summary: 'Visão geral da aplicação, funcionamento Local vs Cloud e personalização visual.',
        paragraphs: [
          'A aplicação Gestão de Pessoas MI serve todo o Serviço de Medicina Interna da ULS Santa Maria. Permite gerir presenças, ausências, aprovações, colocações nas enfermarias, cobertura mínima, internos (IFE e IFG), alunos e análises por área, enfermaria, categoria profissional e especialidade.',
          'Organização do Serviço: ' + areaList + '. Cada área tem ainda a sua Coordenação (Coord. A a Coord. D) e existe a Direção do Serviço.',
          'Pode ser utilizada diretamente no browser (como Web App / PWA instalável) ou como aplicação Desktop autónoma para Windows (instalador ou versão portátil).'
        ],
        bullets: [
          'Modo Local: os dados ficam guardados no dispositivo atual (localStorage), ideal para testes ou utilização individual sem servidor. Permite exportar/importar backups JSON a qualquer momento.',
          'Modo Cloud (Supabase): sincronização multi-utilizador com autenticação por email e palavra-passe, atualização em tempo real e proteção por políticas RLS na base de dados.',
          'Criar Conta e Palavra-passe: só é possível criar conta com o email previamente registado por um Administrador ou Coordenador de Área na aba Equipa; após criar a conta, confirme-a através do email recebido. Se se esquecer da palavra-passe, escreva o seu email em "Entrar na Cloud" e carregue em "Esqueci-me da palavra-passe": receberá um link para definir uma nova.',
          'Personalização Visual, Pesquisa Rápida e Desktop: no topo direito pode usar "Pesquisar" (Ctrl+K) para saltar rapidamente para qualquer pessoa, vista ou data, e alternar Modo Claro/Escuro. Em Definições & Cloud escolhe entre 7 paletas e 6 fontes. Na app Desktop Windows, a posição/tamanho da janela é memorizada e surgem avisos automáticos com links diretos quando existir nova versão online.'
        ],
        callout: 'Dica: Ao iniciar num computador novo em Modo Local sem membros registados, adicione primeiro um elemento com perfil Administrador para manter acesso total às definições e equipa.'
      },
      {
        id: 'perfis',
        number: '2',
        title: 'Perfis de Acesso, Áreas e Privacidade',
        summary: 'Permissões por perfil e por área, colocações por período e vista do Serviço.',
        paragraphs: [
          'Cada membro da equipa tem um perfil de acesso associado que controla que ecrãs pode consultar e que ações pode executar (tanto na interface como ao nível da base de dados Supabase).',
          'Regra de privacidade: os Administradores visualizam todo o Serviço; cada Coordenador de Área visualiza e gere a sua área (todas as enfermarias da área). Os restantes perfis visualizam exclusivamente informação (individual ou agregada) da sua própria enfermaria.'
        ],
        bullets: [
          'Convites (Administradores, com a Cloud ligada): na ficha da pessoa, o Administrador define o perfil, a área, a enfermaria e os restantes dados e envia o convite por e-mail («Enviar convite por e-mail ao guardar» ou «Guardar e enviar convite»). A pessoa define a sua palavra-passe pelo link recebido e a conta fica logo ligada à ficha. Em Equipa, «Convidar sem conta» permite enviar vários convites de uma vez. O ponto ao lado do nome indica o estado da conta: verde (ativa), laranja (convite por aceitar), cinzento (sem conta).',
          'Utilizadores fora da equipa (ex.: Secretariado): têm conta, perfil e função (texto livre), mas não aparecem nas listas, calendários, contagens, cobertura nem análises, e não registam ausências. Gerem-se em Equipa > «Utilizadores fora da equipa».',
          'Âmbitos de acesso: o Administrador pode atribuir a qualquer pessoa várias áreas, enfermarias e/ou a Direção e Coordenações; o perfil escolhido aplica-se em cada uma. Um membro da equipa mantém sempre a sua enfermaria; um utilizador fora da equipa tem apenas os âmbitos atribuídos.',
          'Administrador: acesso total a todo o Serviço (pessoas, ausências, aprovações, regras, áreas, enfermarias, feriados e perfis, incluindo atribuir o perfil de Administrador). Inicialmente: o Diretor do Serviço e o responsável pela app.',
          'Coordenador de Área: gere a sua área (pessoas, colocações, ausências, aprovações, estágios, avaliações e regras de cobertura). Na vista Serviço consulta as outras áreas: quem está ausente, sem o motivo e sem dados pessoais.',
          'Gestor de Sector: consulta apenas o seu sector (exceto coordenadores) e aprova/gere ausências, estágios e avaliações desse sector; os seus próprios pedidos de ausência são decididos pelo Coordenador de Área.',
          'Membro Plus: consulta todos os membros e calendários do seu sector (exceto coordenadores) e submete/edita os seus pedidos enquanto Pendentes.',
          'Membro Clássico: consulta apenas os seus registos individuais e os totais agregados do seu sector; submete pedidos próprios (perfil atribuído por defeito a novos Internos).',
          'Consulta: acesso apenas de leitura a calendários, presenças, internos, alunos e análises do seu sector (exceto coordenadores).',
          'Sem Acesso: bloqueado de toda a aplicação (nem consulta), atribuído por defeito a Alunos.',
          'Colocações por período: cada pessoa tem um histórico de colocações (enfermaria e datas), editável na sua ficha. Quando alguém muda de enfermaria ou de área, os calendários, as análises e as exportações contam-na na enfermaria em que estava em cada dia; o coordenador da área anterior continua a ver o período em que a pessoa lá esteve.',
          'Direção e Coordenações: quem pertence à Direção ou a uma Coordenação vê, só para consulta, as pessoas e as ausências da Direção e de todas as Coordenações; os restantes membros não vêem esta informação. Cada coordenador edita apenas a sua área, exceto se tiver também o perfil de Administrador. Nas Regras de Cobertura, a Direção e as Coordenações têm uma única regra conjunta (mínimo de presentes, sem categorias), definida pelos Administradores.',
          'Áreas e Enfermarias (Definições & Cloud, só Administradores): criar uma área nova (com código, nome, cor e, opcionalmente, a respetiva Coordenação), alterar o nome e a cor, ou remover uma área. Uma área só pode ser removida quando nenhuma das suas enfermarias tiver pessoas ativas; as suas enfermarias ficam então inativas, o histórico mantém-se e a área pode ser reativada mais tarde.',
          'Pesquisa: em Equipa, Internos e Alunos há uma caixa de pesquisa por nome (sem distinguir acentos nem maiúsculas), que também aceita o n.º mecanográfico ou de aluno; em Internos e Alunos aplica-se a todas as tabelas do separador.',
          'Cópias de segurança: o plano gratuito do Supabase não guarda cópias diárias. A app faz uma cópia semanal automática; se a última cópia completa do Serviço (feita por um Administrador) tiver mais de 7 dias, os Administradores vêem um aviso com o botão «Fazer cópia agora».',
          'Botões de área: em Equipa, Calendários, Internos, Alunos, Aprovações e Análises, os botões Todas, um por cada área e Direção/Coordenações filtram a vista; «Por enfermaria» desdobra a área nas suas enfermarias. A escolha fica memorizada neste dispositivo.',
          'Vista Serviço (Administradores e Coordenadores): aba «Visão Geral» com as ausências aprovadas por área (cartão da Direção e Coordenações, primeiras 5 linhas de cada área e «Mostrar todas») e aba «Cobertura por Área», com os presentes em cada dia útil, alerta a vermelho abaixo do mínimo e, ao passar o cursor sobre um número, os nomes de quem está presente (verde) e ausente (vermelho).'
        ]
      },
      {
        id: 'calendarios',
        number: '3',
        title: 'Calendários e Mapas de Presenças',
        summary: 'Seis vistas complementares com filtragem rápida, navegação mês/pessoa e remoção de filtros.',
        paragraphs: [
          'O separador Calendários disponibiliza 6 vistas dedicadas e caixas de seleção rápida de Sector (' + sectorList + ' e Todos), além de filtros por Categoria, Pessoa, Razão e inclusão de pedidos pendentes. Todas as sub-secções incluem um botão rápido "Remover filtros" e chips individuais para limpar filtros ativos (como categorias ou pessoas), e clicar no nome de qualquer pessoa (nos Calendários, Análises, Equipa, Aprovações ou Internos) abre diretamente a Lista filtrada para essa pessoa. As preferências de vista, agrupamento e grupos enrolados são guardadas automaticamente no dispositivo.'
        ],
        bullets: [
          '1. Anual: inclui o Mapa Anual (12 Meses) e a Linha Temporal por Pessoa; clicar no nome do mês abre a vista Mensal desse mês e clicar no nome de uma pessoa abre a respetiva Lista.',
          '2. Mensal: grelha semanal (Seg-Dom) com indicação de fins-de-semana, feriados nacionais/municipais e contagem diária de presentes/ausentes.',
          '3. Mensal (Resumo): duas abas, «Matriz Mensal Nominal» (pessoas agrupadas em dois níveis, Sector -> Categoria ou Categoria -> Sector, com Recolher/Expandir todos, só os Sectores ou só as Categorias) e «Matriz Mensal Agregada» (números por categoria e total, em FTE, com alertas de cobertura mínima). Cada aba tem as suas exportações CSV, XLSX e PDF.',
          '4. Semanal: grelha Pessoas x Dias com o mesmo agrupamento enrolável em dois níveis e os mesmos botões (todos, só Sectores, só Categorias), e resumo diário de presentes por categoria no rodapé.',
          '5. Diário: caixas Presentes e Ausentes (incluindo meios-dias Manhã/Tarde) agrupadas até três níveis à escolha (Área, Sector ou Categoria), cada nível enrolável em separado ou em conjunto, e matriz resumo Sector x Categoria.',
          '6. Lista: tabela pesquisável com seletor explícito de âmbito ("Todos os anos" vs ano selecionado) e exportação em CSV, XLSX, .ICS (Outlook/Google Calendar) e PDF.',
          'Filtros de seleção múltipla: em todas as listas de filtro (categorias, pessoas, razões, sectores, estados) pode escolher uma ou várias opções. Ao passar o cursor sobre uma ausência, em qualquer vista, surge um resumo (pessoa, datas, duração, turno e estado).',
          'Avisos Próximos: painel retrátil no topo de Calendários com pedidos pendentes, alertas de cobertura nos próximos 14 dias e avaliações agendadas nos próximos 30 dias.'
        ],
        callout: 'Exportações PDF: antes de gerar o PDF abre-se uma caixa para escolher o papel (A4 ou A3), a orientação, o tamanho do texto e as secções a incluir; as escolhas ficam memorizadas neste dispositivo.'
      },
      {
        id: 'ausencias',
        number: '4',
        title: 'Ausências, Dias Úteis e Aprovações',
        summary: 'Submissão de pedidos, contabilização automática de férias e simulação de cobertura.',
        paragraphs: [
          'Para registar uma ausência, clique em "+ Nova Ausência" no topo da aplicação (ou diretamente numa célula de calendário). Se o utilizador for Administrador, Coordenador de Área ou Gestor de Sector, pode aprovar imediatamente ou deixar pendente; os membros submetem pedidos para aprovação.',
          'Os dias úteis são calculados automaticamente entre a Data Início e a Data Fim, excluindo fins-de-semana e os feriados de Portugal / municipais / personalizados configurados, com suporte a dia completo, Manhã (0,5d) ou Tarde (0,5d).'
        ],
        bullets: [
          'Razões suportadas: ' + reasonList.join('; ') + '.',
          'Simulação de Cobertura e Registo de Auditoria: antes de aprovar um pedido no separador Aprovações (ou ao criar no modal), a app simula automaticamente os dias afetados e alerta se algum sector/categoria ficar abaixo do mínimo. Todas as criações, edições, eliminações e decisões ficam registadas no Registo de Auditoria (com exportação CSV e sincronização Cloud).',
          'Permanência Temporária: elementos com datas de início/fim de permanência apenas são contabilizados nos mapas de presenças e cobertura durante o seu período ativo.'
        ]
      },
      {
        id: 'internos',
        number: '5',
        title: 'Gestão de Internos (IFE e IFG)',
        summary: 'Lista sincronizada, Estágios & Rotações, Avaliações com agendamento e Mapa Temporal.',
        paragraphs: [
          'O separador Internos centraliza o acompanhamento de Internos de Formação Específica (IFE) e Internos de Formação Geral (IFG), mantendo sincronização bidirecional com a Equipa e os Calendários.'
        ],
        bullets: [
          'Lista de Internos: permite registar/editar internos (perfil por defeito Membro Clássico), definindo Data de Início do Internato, Nº Mecanográfico, Nº OM, Orientador de Formação (Especialista), Especialidade, Serviço/Hospital de Origem e Notas de Formação.',
          'Estágios & Rotações: estágios do tipo "Estágio Externo" criam e sincronizam automaticamente uma ausência nos Calendários para que o interno não conte como presente no sector durante a rotação; estágios "Interno" ficam apenas no registo formativo. Permite exportação para calendário .ICS.',
          'Avaliações e Agendamento: sub-secção para agendar e classificar avaliações (também exportável em .ICS). Para acompanhar agendamentos, apenas a Data da Avaliação e o Ano do Internato (nos IFE de Medicina Interna) são obrigatórios; Classificação (1,0-20,0), Designação, Estágio Associado, até 3 elementos do Júri e Observações podem ser preenchidos posteriormente.',
          'Alertas de Conflito em Avaliações: ao selecionar uma data que já tenha outra(s) avaliação(ões) agendada(s), a aplicação emite um alerta de aviso; se algum elemento do júri coincidir com outra avaliação no mesmo dia, emite um alerta específico de perigo destacando o júri e os internos envolvidos.',
          'Mapa Temporal (Gantt): visão anual mês-a-mês com barra de permanência no sector e chips de estágios externos/internos (com cores alinhadas à legenda), botões de filtro rápido por Sector (Todos + sectores) e totais mensais de IFE e IFG.'
        ],
        callout: 'Regras de Avaliação por Tipologia: IFE de Medicina Interna suportam "Avaliação Anual" e "Avaliação de Estágio Externo" (com seleção de 1.º a 5.º Ano); restantes IFE e IFG utilizam "Avaliação de Estágio".'
      },
      {
        id: 'equipa',
        number: '6',
        title: 'Equipa e Importação/Exportação XLSX',
        summary: 'Gestão de membros, perfis coloridos, remoção segura e importação em lote sem duplicados.',
        paragraphs: [
          'No separador Equipa (visível conforme o perfil de acesso), os Administradores e os Coordenadores de Área (na sua área) podem adicionar, editar ou remover elementos, pesquisar pelo nome, ordenar a tabela clicando no título de cada coluna e preparar com «Convidar sem conta» um email para as pessoas que ainda não criaram conta (a mensagem abre no programa de email de quem a envia) e consultar os saldos de férias de cada pessoa.'
        ],
        bullets: [
          'Campos completos por elemento: Título opcional (se omitido ou "Outro(a)", não é prefixado na lista), Nome, Email, Sector (' + sectorList + '), Categoria (Especialista, IFE, IFG, Aluno, Outro), Nº Mecanográfico e Nº OM (para Especialista, IFE e IFG), Faculdade de Origem (predefinição: FMUL), Ano Curricular (predefinição: 6.º Ano) e Nº de Aluno (para Aluno), Especialidade Médica (Ordem dos Médicos), Perfil de Acesso (Sem Acesso por defeito para Alunos), Permanência temporária, Plafond de Férias e Estado (Ativo/Inativo).',
          'Separador Alunos: gestão dedicada com 3 sub-vistas (Lista de Alunos com Tutor Especialista/IFE, Avaliações simplificadas 0,0-20,0 com alertas cruzados de data/júri com Internos e Alunos, e Mapa Temporal de permanências), além de exportação CSV, XLSX, PDF e .ICS.',
          'Importação em Lote (Modelo XLSX): descarregue o modelo oficial em "Modelo XLSX" (inclui colunas base, identificação — Nº Mecanográfico, Nº OM, Faculdade Origem, Nº Aluno, Ano Curricular — e colunas opcionais de Internos/Alunos). Ao importar, emails ou nomes já existentes são atualizados sem criar duplicados.',
          'Exportação Personalizada: exporte a equipa para CSV, XLSX formatado ou PDF (com modal de seleção por Sector, Categoria, Função, Especialidade e Estado).'
        ]
      },
      {
        id: 'analises',
        number: '7',
        title: 'Análises e Indicadores',
        summary: 'Indicadores, evolução, áreas, categorias, absentismo, pessoas e cobertura, em abas, com os filtros no topo.',
        paragraphs: [
          'O separador Análises agrega os dados para qualquer intervalo de datas selecionado, permitindo cruzar indicadores por Sector, Categoria, Pessoa e Razão de ausência.'
        ],
        bullets: [
          'Abas: Resumo (indicadores e destaques), Evolução (taxa de presença mensal, ausências por dia da semana e quadro mensal), Áreas e Sectores, Categorias, Absentismo e Episódios, Pessoas e Férias, e Cobertura (dias críticos).',
          'Definições: taxa de presença = 1 - (dias úteis de ausência ÷ capacidade em dias úteis); absentismo por doença = dias úteis de Baixa/Atestado ÷ capacidade; episódio = um registo de ausência com pelo menos um dia útil no período.',
          'Cada aba exporta o seu CSV; o PDF permite escolher as secções.',
          'Exportação Completa: relatórios PDF multipágina e Excel XLSX com 5 folhas estruturadas (Resumo, Por Razão, Por Sector, Por Pessoa e Férias, Dias Críticos).'
        ]
      },
      {
        id: 'definicoes',
        number: '8',
        title: 'Definições, Cobertura Mínima, Feriados e Backups',
        summary: 'Configuração de mínimos por sector, feriados multi-ano e cópias de segurança.',
        paragraphs: [
          'Em Definições & Cloud os Administradores configuram as regras gerais (feriados, áreas e enfermarias) e a sincronização na Cloud; cada Coordenador de Área define as regras de cobertura da sua área. No registo de alterações, cada Coordenador vê também o que os Administradores alteraram na sua área.'
        ],
        bullets: [
          'Regras de Cobertura Mínima: matriz editável por Sector (' + sectorList + ') x Categoria (Esp., IFE, IFG, Outro e Mín. Total). A categoria Aluno é excluída dos alertas e contagens de cobertura mínima, mantendo-se nos calendários e análises. Quando algum valor fica abaixo do mínimo configurado, surgem alertas visuais nos calendários e aprovações.',
          'Feriados de Portugal & Municipais: cálculo automático dos feriados nacionais e Santo António (13/06), com seletor multi-ano para adicionar feriados pontuais ou recorrentes todos os anos.',
          'Cloud & Backups JSON: em Modo Local pode exportar/importar backups JSON completos (incluindo membros, ausências, estágios, avaliações, regras e feriados) ou migrá-los para o Supabase através de "Enviar Dados Locais -> Cloud".',
          'Cópia de Segurança Automática Semanal: de 7 em 7 dias, ao abrir a aplicação, é criada automaticamente uma cópia JSON (Administradores e Coordenadores de Área em Modo Cloud, ou Modo Local). Na App Windows fica em Documentos\\Gestão de Pessoas\\Backups (12 cópias mais recentes); na versão Web é descarregada para a pasta de Transferências. A data da última cópia é indicada no cartão Backup & Dados Locais.'
        ]
      }
    ];
  }

  function renderHtml() {
    var sections = getSections();
    var tocHtml = sections.map(function (s) {
      return '<button type="button" class="btn btn-secondary btn-xs" data-manual-jump="manual-sec-' + App.escapeHtml(s.id) + '">' + App.escapeHtml(s.number + '. ' + s.title) + '</button>';
    }).join('');

    var rolesRows = Object.keys(App.CONFIG.ROLES).map(function (k) {
      var r = App.CONFIG.ROLES[k];
      return (
        '<tr>' +
        '<td><span class="badge ' + App.escapeHtml(r.badgeClass || 'badge-role') + '">' + App.escapeHtml(r.label) + '</span></td>' +
        '<td>' + App.escapeHtml(r.description) + '</td>' +
        '</tr>'
      );
    }).join('');

    var sectorsBadges = (App.CONFIG.SECTORS || []).map(function (s) {
      return '<span class="badge" style="background:' + App.escapeHtml(s.bg) + ';color:' + App.escapeHtml(s.color) + ';">' + App.escapeHtml(s.label) + '</span>';
    }).join(' ');

    var sectionsHtml = sections.map(function (sec) {
      var extraTable = '';
      if (sec.id === 'perfis') {
        extraTable = (
          '<div class="table-wrap" style="margin-top:10px;">' +
          '  <table class="data-table"><thead><tr><th>Perfil</th><th>Âmbito e Permissões</th></tr></thead>' +
          '  <tbody>' + rolesRows + '</tbody></table>' +
          '</div>'
        );
      } else if (sec.id === 'calendarios') {
        extraTable = '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px;"><strong style="font-size:12.5px;color:var(--text-muted);">Sectores disponíveis:</strong> ' + sectorsBadges + '</div>';
      }

      return (
        '<div class="card manual-section" id="manual-sec-' + App.escapeHtml(sec.id) + '">' +
        '  <div class="card-header">' +
        '    <div><h3 class="card-title">' + App.escapeHtml(sec.number + '. ' + sec.title) + '</h3><small style="color:var(--text-light);">' + App.escapeHtml(sec.summary) + '</small></div>' +
        '  </div>' +
        sec.paragraphs.map(function (p) {
          return '<p style="margin:0 0 8px;color:var(--text-muted);font-size:13.5px;line-height:1.55;">' + App.escapeHtml(p) + '</p>';
        }).join('') +
        (sec.bullets && sec.bullets.length ? '<ul class="about-list" style="margin-top:6px;">' + sec.bullets.map(function (b) {
          var idx = b.indexOf(':');
          if (idx > 0 && idx < 42) {
            return '<li><strong>' + App.escapeHtml(b.slice(0, idx + 1)) + '</strong>' + App.escapeHtml(b.slice(idx + 1)) + '</li>';
          }
          return '<li>' + App.escapeHtml(b) + '</li>';
        }).join('') + '</ul>' : '') +
        extraTable +
        (sec.callout ? '<div class="manual-callout">' + App.escapeHtml(sec.callout) + '</div>' : '') +
        '</div>'
      );
    }).join('');

    return (
      '<div class="stack-md">' +
      '  <div class="card">' +
      '    <div class="card-header">' +
      '      <div><h3 class="card-title">Manual de Utilização — Índice Rápido</h3><small style="color:var(--text-light);">Guia prático das funcionalidades, fluxos de aprovação, gestão de internos e exportações</small></div>' +
      '    </div>' +
      '    <div class="manual-toc">' + tocHtml + '</div>' +
      '  </div>' +
      sectionsHtml +
      '</div>'
    );
  }

  function stampManualHeaderAndFooter(doc, footerText) {
    var pageCount = doc.getNumberOfPages();
    var pageW = doc.internal.pageSize.getWidth();
    var pageH = doc.internal.pageSize.getHeight();
    var now = new Date();
    var stamped = D.formatDatePT(D.formatISO(now)) + ' ' + D.pad2(now.getHours()) + ':' + D.pad2(now.getMinutes());

    for (var i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFillColor(15, 118, 110);
      doc.rect(0, 0, pageW, 18, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(safePdfText('Manual de Utilização — ' + App.CONFIG.APP_NAME), 14, 8.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(safePdfText('Guia Completo de Operação · v' + App.CONFIG.APP_VERSION), 14, 13.8);
      doc.setFontSize(8);
      doc.text(safePdfText('Emitido em ' + stamped), pageW - 14, 8.2, { align: 'right' });

      doc.setDrawColor(203, 213, 225);
      doc.line(14, pageH - 11, pageW - 14, pageH - 11);
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(safePdfText(footerText), 14, pageH - 6);
      doc.text('Página ' + i + ' de ' + pageCount, pageW - 14, pageH - 6, { align: 'right' });
    }
  }

  function exportManualPDF() {
    var JsPdfCtor = (global.jspdf && global.jspdf.jsPDF) || global.jsPDF;
    if (!JsPdfCtor) {
      throw new Error('Biblioteca jsPDF não carregada.');
    }
    var doc = new JsPdfCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    if (typeof doc.autoTable !== 'function') {
      throw new Error('Plugin jsPDF-AutoTable não carregado.');
    }

    var footerText = (App.getCopyrightText && App.getCopyrightText()) || '© 2026 Luís Santos Pinheiro - desenvolvido com Antigravity e Claude Code';
    var pageW = doc.internal.pageSize.getWidth();
    var pageH = doc.internal.pageSize.getHeight();
    var marginX = 14;
    var maxW = pageW - (marginX * 2);
    var y = 26;

    function ensureSpace(needed) {
      if (y + needed > pageH - 16) {
        doc.addPage();
        y = 26;
      }
    }

    function writeParagraph(text, opts) {
      opts = opts || {};
      var fontSize = opts.fontSize || 9.2;
      var lineH = opts.lineH || 4.4;
      var indent = opts.indent || 0;
      doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(opts.color ? opts.color[0] : 30, opts.color ? opts.color[1] : 41, opts.color ? opts.color[2] : 59);
      var lines = doc.splitTextToSize(safePdfText(text), maxW - indent);
      lines.forEach(function (line) {
        ensureSpace(lineH + 1);
        doc.text(line, marginX + indent, y);
        y += lineH;
      });
      y += (opts.gapAfter != null ? opts.gapAfter : 2);
    }

    // Bloco inicial de resumo
    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(153, 246, 228);
    doc.roundedRect(marginX, y, maxW, 24, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 118, 110);
    doc.text(safePdfText(App.CONFIG.APP_NAME + ' — Manual do Utilizador (v' + App.CONFIG.APP_VERSION + ')'), marginX + 4, y + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(51, 65, 85);
    var introWrap = doc.splitTextToSize(safePdfText('Documentação operacional das funcionalidades de gestão de equipa, presenças, ausências, aprovações, internos (IFE/IFG), avaliações, análises e importação/exportação.'), maxW - 8);
    doc.text(introWrap, marginX + 4, y + 13);
    y += 30;

    var sections = getSections();

    // Índice resumido em tabela
    doc.autoTable({
      startY: y,
      margin: { top: 24, right: marginX, bottom: 15, left: marginX },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: [15, 23, 42], lineColor: [226, 232, 240], lineWidth: 0.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [['Secção', 'Conteúdo Principal']],
      body: sections.map(function (s) {
        return [safePdfText(s.number + '. ' + s.title), safePdfText(s.summary)];
      }),
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 66 } }
    });
    y = doc.lastAutoTable.finalY + 8;

    sections.forEach(function (sec) {
      ensureSpace(22);

      // Barra de título da secção
      doc.setFillColor(241, 245, 249);
      doc.rect(marginX, y - 4.2, maxW, 7, 'F');
      doc.setFillColor(15, 118, 110);
      doc.rect(marginX, y - 4.2, 2.2, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 118, 110);
      doc.text(safePdfText(sec.number + '. ' + sec.title), marginX + 5, y + 0.6);
      y += 6.5;

      sec.paragraphs.forEach(function (p) {
        writeParagraph(p, { fontSize: 9, lineH: 4.3, gapAfter: 2 });
      });

      (sec.bullets || []).forEach(function (b) {
        writeParagraph('- ' + b, { fontSize: 8.8, lineH: 4.2, indent: 3, gapAfter: 1.6 });
      });

      if (sec.id === 'perfis') {
        ensureSpace(24);
        doc.autoTable({
          startY: y + 1,
          margin: { top: 24, right: marginX, bottom: 15, left: marginX },
          styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: [15, 23, 42], lineColor: [226, 232, 240], lineWidth: 0.2 },
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          head: [['Perfil de Acesso', 'Descrição de Permissões']],
          body: Object.keys(App.CONFIG.ROLES).map(function (k) {
            var r = App.CONFIG.ROLES[k];
            return [safePdfText(r.label), safePdfText(r.description)];
          }),
          columnStyles: { 0: { fontStyle: 'bold', cellWidth: 42 } }
        });
        y = doc.lastAutoTable.finalY + 5;
      }

      if (sec.id === 'calendarios') {
        ensureSpace(20);
        doc.autoTable({
          startY: y + 1,
          margin: { top: 24, right: marginX, bottom: 15, left: marginX },
          styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: [15, 23, 42], lineColor: [226, 232, 240], lineWidth: 0.2 },
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
          head: [['Sectores Configurados', 'Categorias Profissionais', 'Razões de Ausência']],
          body: [[
            safePdfText((App.CONFIG.SECTORS || []).map(function (s) { return s.label; }).join(', ')),
            safePdfText((App.CONFIG.CATEGORIES || []).map(function (c) { return c.label; }).join(', ')),
            safePdfText((App.CONFIG.ABSENCE_REASONS || []).map(function (r) { return r.label; }).join(', '))
          ]]
        });
        y = doc.lastAutoTable.finalY + 5;
      }

      if (sec.id === 'internos') {
        ensureSpace(22);
        doc.autoTable({
          startY: y + 1,
          margin: { top: 24, right: marginX, bottom: 15, left: marginX },
          styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: [15, 23, 42], lineColor: [226, 232, 240], lineWidth: 0.2 },
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
          head: [['Grupo de Internos', 'Tipos de Avaliação', 'Campos Obrigatórios no Registo', 'Campos Opcionais']],
          body: [
            ['IFE Medicina Interna', 'Avaliação Anual; Estágio Externo', 'Data da Avaliação; Ano do Internato (1.º-5.º)', 'Classificação (1,0-20,0), Júri (até 3), Designação, Estágio, Notas'],
            ['IFE Outras Especialidades e IFG', 'Avaliação de Estágio', 'Data da Avaliação', 'Classificação (1,0-20,0), Júri (até 3), Designação, Estágio, Notas']
          ]
        });
        y = doc.lastAutoTable.finalY + 5;
      }

      if (sec.callout) {
        writeParagraph('Nota: ' + sec.callout, { fontSize: 8.5, lineH: 4.1, indent: 2, color: [15, 118, 110], bold: true, gapAfter: 3 });
      }
      y += 2;
    });

    stampManualHeaderAndFooter(doc, footerText);
    doc.save('manual_utilizacao_gestao_pessoas.pdf');
  }

  App.Manual = {
    getSections: getSections,
    renderHtml: renderHtml,
    exportManualPDF: exportManualPDF
  };
})(window);
