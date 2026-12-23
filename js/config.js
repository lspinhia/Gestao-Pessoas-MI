(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  App.CONFIG = {
    APP_NAME: 'Gestão de Pessoas MI',
    APP_VERSION: '3.1.0',
    // Data de publicação da versão atual (AAAA-MM-DD). O ano do copyright é derivado automaticamente desta data.
    APP_RELEASE_DATE: '2026-12-23',
    GITHUB_REPO: 'lspinhia/Gestao-Pessoas-MI',
    // Endereço público da versão Web: destino do link de confirmação de conta
    // quando a app corre a partir de ficheiro local (App Windows / file://).
    PUBLIC_WEB_URL: 'https://lspinhia.github.io/Gestao-Pessoas-MI/',
    AUTHOR: 'Luís Santos Pinheiro',
    COPYRIGHT_CREDIT: 'desenvolvido com Antigravity e Claude Code',
    DEFAULT_MUNICIPAL_HOLIDAYS: [
      { monthDay: '06-13', name: 'Dia de Santo António (Lisboa)' }
    ],
    STORAGE_KEY: 'gpmi_dados_v1',
    CLOUD_CFG_KEY: 'gpmi_supabase_v1',
    THEME_KEY: 'gpmi_theme_v1',
    PALETTE_KEY: 'gpmi_palette_v1',
    FONT_KEY: 'gpmi_font_v1',
    CALENDAR_PREFS_KEY: 'gpmi_cal_prefs_v1',
    DEFAULT_SPECIALTY: 'Medicina Interna',
    DEFAULT_MEDICAL_SCHOOL: 'FMUL',
    DEFAULT_STUDENT_YEAR: '6.º Ano',
    STUDENT_CURRICULAR_YEARS: ['1.º Ano', '2.º Ano', '3.º Ano', '4.º Ano', '5.º Ano', '6.º Ano', 'Outro'],
    MEDICAL_SCHOOLS: ['FMUL', 'NMS|FCM', 'FMUP', 'ICBAS', 'FMUC', 'EM-UMinho', 'FCS-UBI', 'FMC-UAlg', 'FM-UCP'],
    MEDICAL_CATEGORIES: ['Especialista', 'Interno Formação Específica', 'Interno Formação Geral'],

    COLOR_THEMES: [
      { id: 'teal', label: 'Verde-Água Clínico', description: 'Tema principal hospitalar', swatchPrimary: '#0f766e', swatchSidebar: '#0f172a', swatchAccent: '#0284c7' },
      { id: 'ocean', label: 'Azul Hospitalar', description: 'Azul profundo e ciano', swatchPrimary: '#1d4ed8', swatchSidebar: '#0b1f3a', swatchAccent: '#0284c7' },
      { id: 'indigo', label: 'Índigo Executivo', description: 'Índigo e violeta suave', swatchPrimary: '#4f46e5', swatchSidebar: '#1e1b4b', swatchAccent: '#7c3aed' },
      { id: 'emerald', label: 'Esmeralda Natural', description: 'Verde botânico equilibrado', swatchPrimary: '#047857', swatchSidebar: '#062c22', swatchAccent: '#10b981' },
      { id: 'amber', label: 'Âmbar & Terracota', description: 'Tons quentes de contraste', swatchPrimary: '#b45309', swatchSidebar: '#292018', swatchAccent: '#d97706' },
      { id: 'rose', label: 'Borgonha Clínico', description: 'Carmim elegante e discreto', swatchPrimary: '#be123c', swatchSidebar: '#2a121b', swatchAccent: '#e11d48' },
      { id: 'slate', label: 'Grafite Minimalista', description: 'Neutro monocromático', swatchPrimary: '#334155', swatchSidebar: '#111827', swatchAccent: '#475569' }
    ],

    FONT_THEMES: [
      { id: 'system', label: 'Sistema (Predefinição)', sample: 'Aa Bb · 123', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
      { id: 'humanist', label: 'Humanista Moderna', sample: 'Aa Bb · 123', stack: '"Segoe UI Variable", Calibri, Candara, "Trebuchet MS", sans-serif' },
      { id: 'clean', label: 'Geométrica Limpa', sample: 'Aa Bb · 123', stack: 'Verdana, Tahoma, Geneva, sans-serif' },
      { id: 'classic', label: 'Editorial Clássica', sample: 'Aa Bb · 123', stack: 'Georgia, Cambria, "Times New Roman", serif' },
      { id: 'compact', label: 'Compacta Técnica', sample: 'Aa Bb · 123', stack: 'Bahnschrift, "Arial Narrow", Arial, sans-serif' },
      { id: 'mono', label: 'Monoespaçada', sample: 'Aa Bb · 123', stack: '"Cascadia Mono", Consolas, "Courier New", monospace' }
    ],

    TITLES: ['', 'Dr.', 'Dr.ª', 'Prof.', 'Prof.ª', 'Enf.º', 'Enf.ª', 'Aluno(a)', 'Outro(a)'],

    INTERN_CATEGORIES: ['Interno Formação Específica', 'Interno Formação Geral'],
    INTERN_YEARS: ['', 'IFG', '1.º Ano', '2.º Ano', '3.º Ano', '4.º Ano', '5.º Ano'],
    EVALUATION_YEARS: ['1.º Ano', '2.º Ano', '3.º Ano', '4.º Ano', '5.º Ano'],
    EVALUATION_TYPES: {
      anual: {
        id: 'anual',
        label: 'Avaliação Anual',
        short: 'Anual',
        color: '#4f46e5',
        bg: '#e0e7ff',
        text: '#3730a3'
      },
      estagio_externo: {
        id: 'estagio_externo',
        label: 'Avaliação de Estágio Externo',
        short: 'Estágio Externo',
        color: '#d97706',
        bg: '#fef3c7',
        text: '#92400e'
      },
      estagio: {
        id: 'estagio',
        label: 'Avaliação de Estágio',
        short: 'Estágio',
        color: '#0f766e',
        bg: '#ccfbf1',
        text: '#0f766e'
      }
    },
    ROTATION_TYPES: {
      externo: {
        id: 'externo',
        label: 'Estágio Externo (cria ausência nos Calendários)',
        short: 'Externo',
        color: '#d97706',
        bg: '#fef3c7',
        text: '#92400e'
      },
      interno: {
        id: 'interno',
        label: 'Estágio Interno (no sector, sem ausência)',
        short: 'Interno',
        color: '#0284c7',
        bg: '#e0f2fe',
        text: '#075985'
      }
    },

    MEDICAL_SPECIALTIES: [
      'Anatomia Patológica',
      'Anestesiologia',
      'Angiologia e Cirurgia Vascular',
      'Cardiologia',
      'Cardiologia Pediátrica',
      'Cirurgia Cardíaca',
      'Cirurgia Cardiotorácica',
      'Cirurgia Geral',
      'Cirurgia Maxilo-Facial',
      'Cirurgia Pediátrica',
      'Cirurgia Plástica, Reconstrutiva e Estética',
      'Cirurgia Torácica',
      'Dermato-Venereologia',
      'Doenças Infecciosas',
      'Endocrinologia e Nutrição',
      'Estomatologia',
      'Farmacologia Clínica',
      'Gastrenterologia',
      'Genética Médica',
      'Ginecologia/Obstetrícia',
      'Hematologia Clínica',
      'Imunoalergologia',
      'Imuno-hemoterapia',
      'Medicina de Urgência e Emergência',
      'Medicina Desportiva e do Movimento',
      'Medicina do Trabalho',
      'Medicina Física e de Reabilitação',
      'Medicina Geral e Familiar',
      'Medicina Intensiva',
      'Medicina Interna',
      'Medicina Legal',
      'Medicina Nuclear',
      'Medicina Tropical',
      'Nefrologia',
      'Neurocirurgia',
      'Neurologia',
      'Neurorradiologia',
      'Oftalmologia',
      'Oncologia Médica',
      'Ortopedia',
      'Otorrinolaringologia',
      'Patologia Clínica',
      'Pediatria',
      'Pneumologia',
      'Psiquiatria',
      'Psiquiatria da Infância e da Adolescência',
      'Radiologia',
      'Radioncologia',
      'Reumatologia',
      'Saúde Pública',
      'Urologia',
      'Não aplicável / Outra'
    ],

    // Para publicar a app já ligada ao Supabase da equipa, preencha url e anonKey abaixo
    // (ou configure diretamente no separador "Definições & Cloud" na própria app).
    DEFAULT_SUPABASE: {
      url: 'https://oyparuxzpokfucnjznca.supabase.co',
      anonKey: 'sb_publishable_KD4kAlpubhG3vXwTCBZzSQ_JDrf2vuB'
    },

    // Áreas do Serviço (valores por omissão; em modo Cloud são substituídos pela tabela public.areas)
    AREAS: [
      { id: 'A', name: 'Área A', color: '#2f7fd0', badge: 'icons/areas/area-A.png' },
      { id: 'B', name: 'Área B', color: '#78bee9', badge: 'icons/areas/area-B.png' },
      { id: 'C', name: 'Área C', color: '#17908c', badge: 'icons/areas/area-C.png' },
      { id: 'D', name: 'Área D', color: '#2cba85', badge: 'icons/areas/area-D.png' }
    ],

    // Enfermarias (setores) e respectiva área (em modo Cloud: tabela public.sectors). areaId null = Direção do Serviço.
    SECTORS: [
      { id: 'Direção', areaId: null, label: 'Direção do Serviço', color: '#0f172a', bg: '#e2e8f0', isCoordination: true },
      { id: 'Coord. A', areaId: 'A', label: 'Coordenação A', color: '#1d4ed8', bg: '#dbeafe', isCoordination: true },
      { id: 'Med. 3-B', areaId: 'A', label: 'Med. 3-B', color: '#2563eb', bg: '#dbeafe' },
      { id: 'Med. 3-C', areaId: 'A', label: 'Med. 3-C', color: '#1e40af', bg: '#e0e7ff' },
      { id: 'Coord. B', areaId: 'B', label: 'Coordenação B', color: '#0369a1', bg: '#e0f2fe', isCoordination: true },
      { id: 'Med. 1-A', areaId: 'B', label: 'Med. 1-A', color: '#0284c7', bg: '#e0f2fe' },
      { id: 'Med. 1-B', areaId: 'B', label: 'Med. 1-B', color: '#0891b2', bg: '#cffafe' },
      { id: 'Med. 1-C', areaId: 'B', label: 'Med. 1-C', color: '#0e7490', bg: '#cffafe' },
      { id: 'Coord. C', areaId: 'C', label: 'Coordenação C', color: '#b45309', bg: '#fef3c7', isCoordination: true },
      { id: 'Med. 1-D', areaId: 'C', label: 'Med. 1-D', color: '#0284c7', bg: '#e0f2fe' },
      { id: 'Med. 2-A', areaId: 'C', label: 'Med. 2-A', color: '#0f766e', bg: '#ccfbf1' },
      { id: 'Med. 2-C', areaId: 'C', label: 'Med. 2-C', color: '#7c3aed', bg: '#ede9fe' },
      { id: 'UCIMI', areaId: 'C', label: 'UCIMI', color: '#be123c', bg: '#ffe4e6' },
      { id: 'Coord. D', areaId: 'D', label: 'Coordenação D', color: '#047857', bg: '#d1fae5', isCoordination: true },
      { id: 'Med. 2-B', areaId: 'D', label: 'Med. 2-B', color: '#059669', bg: '#d1fae5' },
      { id: 'Med. 2-D', areaId: 'D', label: 'Med. 2-D', color: '#15803d', bg: '#dcfce7' },
      { id: 'Med. 2-F', areaId: 'D', label: 'Med. 2-F', color: '#4d7c0f', bg: '#ecfccb' }
    ],

    CATEGORIES: [
      { id: 'Especialista', label: 'Especialista', short: 'Esp.', color: '#0f766e', bg: '#ccfbf1' },
      { id: 'Interno Formação Específica', label: 'Interno Formação Específica', short: 'IFE', color: '#0284c7', bg: '#e0f2fe' },
      { id: 'Interno Formação Geral', label: 'Interno Formação Geral', short: 'IFG', color: '#7c3aed', bg: '#ede9fe' },
      { id: 'Aluno', label: 'Aluno', short: 'Aluno', color: '#d97706', bg: '#fef3c7' },
      { id: 'Outro', label: 'Outro', short: 'Outro', color: '#475569', bg: '#f1f5f9' }
    ],

    ABSENCE_REASONS: [
      { id: 'Férias', label: 'Férias', color: '#0284c7', bg: '#e0f2fe', text: '#075985', consumesQuota: true },
      { id: 'Folgas', label: 'Folgas', color: '#16a34a', bg: '#dcfce7', text: '#166534', consumesQuota: false },
      { id: 'Baixa/Atestado', label: 'Baixa/Atestado', color: '#dc2626', bg: '#fee2e2', text: '#991b1b', consumesQuota: false },
      { id: 'Descanso compensatório', label: 'Descanso compensatório', color: '#7c3aed', bg: '#ede9fe', text: '#5b21b6', consumesQuota: false },
      { id: 'Estágio', label: 'Estágio', color: '#d97706', bg: '#fef3c7', text: '#92400e', consumesQuota: false },
      { id: 'Licença', label: 'Licença', color: '#db2777', bg: '#fce7f3', text: '#9d174d', consumesQuota: false },
      { id: 'Comissão Gratuita - Formação', label: 'Comissão Gratuita - Formação', color: '#0f766e', bg: '#ccfbf1', text: '#115e59', consumesQuota: false },
      { id: 'Outro', label: 'Outro', color: '#475569', bg: '#f1f5f9', text: '#334155', consumesQuota: false }
    ],

    // Motivos contados na taxa de absentismo por doença (Análises).
    SICKNESS_REASONS: ['Baixa/Atestado'],

    PERIODS: {
      full: { id: 'full', label: 'Dia completo', short: '', factor: 1 },
      morning: { id: 'morning', label: 'Manhã', short: 'M', factor: 0.5 },
      afternoon: { id: 'afternoon', label: 'Tarde', short: 'T', factor: 0.5 }
    },

    STATUSES: {
      aprovada: { id: 'aprovada', label: 'Aprovada' },
      pendente: { id: 'pendente', label: 'Pendente' },
      rejeitada: { id: 'rejeitada', label: 'Rejeitada' }
    },

    ROLES: {
      administrador: {
        id: 'administrador',
        label: 'Administrador',
        color: '#0f172a',
        bg: '#e2e8f0',
        badgeClass: 'badge-role-administrador',
        description: 'Acesso total a todo o Serviço: pessoas, ausências, aprovações, regras, áreas, enfermarias, feriados e perfis (incluindo atribuir o perfil de Administrador).'
      },
      coordenador: {
        id: 'coordenador',
        label: 'Coordenador de Área',
        color: '#6d28d9',
        bg: '#ede9fe',
        badgeClass: 'badge-role-coordenador',
        description: 'Gere a sua área: pessoas, colocações, ausências, aprovações, estágios, avaliações e regras de cobertura. Consulta, sem poder alterar, toda a informação das outras áreas.'
      },
      gestor_sector: {
        id: 'gestor_sector',
        label: 'Gestor de Sector',
        color: '#0f766e',
        bg: '#ccfbf1',
        badgeClass: 'badge-role-gestor_sector',
        description: 'Acrescenta, altera e remove as pessoas do seu sector (membros, internos e alunos, com perfil até Membro Plus) e gere e aprova as respetivas ausências, estágios e avaliações; consulta apenas o seu sector (exceto coordenadores).'
      },
      membro_plus: {
        id: 'membro_plus',
        label: 'Membro Plus',
        color: '#0369a1',
        bg: '#e0f2fe',
        badgeClass: 'badge-role-membro_plus',
        description: 'Vê os nomes das pessoas do seu sector (sem os detalhes), os estágios dos internos e as respetivas ausências nos períodos em que lá estiveram, com o motivo mas sem as notas, exceto as dos coordenadores e administradores; submete pedidos de ausência próprios.'
      },
      membro: {
        id: 'membro',
        label: 'Membro Clássico',
        color: '#1d4ed8',
        bg: '#dbeafe',
        badgeClass: 'badge-role-membro',
        description: 'Vê apenas os seus próprios dados e, nos calendários, os números de presenças e ausências do seu sector, sem nomes; submete pedidos de ausência próprios.'
      },
      consulta: {
        id: 'consulta',
        label: 'Consulta',
        color: '#b45309',
        bg: '#fef3c7',
        badgeClass: 'badge-role-consulta',
        description: 'Acesso apenas de leitura a calendários, ausências (com o motivo, sem as notas) e análises do seu sector (exceto coordenadores).'
      },
      sem_acesso: {
        id: 'sem_acesso',
        label: 'Sem Acesso',
        color: '#64748b',
        bg: '#f1f5f9',
        badgeClass: 'badge-role-sem_acesso',
        description: 'Sem qualquer acesso à aplicação (nem consulta). Atribuído por defeito a Alunos.'
      }
    }
  };

  // Tamanho mínimo das palavras-passe novas (v2.21.0; as existentes continuam válidas).
  App.MIN_PASSWORD = 10;

  // Estado de uma ausência para mostrar ao utilizador (v2.22.0): distingue as canceladas e as que têm um pedido por decidir.
  App.absenceStatus = function (absence) {
    var st = App.CONFIG.STATUSES;
    if (absence.status === 'rejeitada' && absence.cancelledAt) return { id: 'rejeitada', label: 'Cancelada' };
    if (absence.status === 'aprovada' && absence.change) {
      return { id: 'aprovada', label: absence.change.type === 'cancelar' ? 'Aprovada (cancelamento pedido)' : 'Aprovada (alteração pedida)' };
    }
    return st[absence.status] || st.pendente;
  };

  // Marca das férias que excedem o saldo (v2.22.0). Com «iso», só se esse dia estiver em excesso; sem «text», um símbolo em HTML.
  App.overMark = function (absence, iso, text) {
    if (!App.Store.isOverBalance(absence, iso)) return '';
    return text !== undefined ? text : '<span class="over-mark" aria-label="Excede o saldo de férias">⚠</span>';
  };
  App.absenceClass = function (absence, iso, from, to) {
    return (absence.status === 'pendente' ? ' pending' : '') + (App.Store.isOverBalance(absence, iso, from, to) ? ' over' : '');
  };

  App.isMemberRole = function (role) {
    return role === 'membro' || role === 'membro_plus';
  };

  // Perfis de gestão acima da enfermaria (não visíveis a gestores/membros de setor)
  App.isLeadershipRole = function (role) {
    return role === 'administrador' || role === 'coordenador';
  };

  // Enfermaria provisória de quem já tem estágio marcado mas ainda não tem enfermaria (v2.29.0).
  // É criada na primeira importação que dela precise e trata-se como qualquer outra área do Serviço.
  App.UNASSIGNED = { areaId: 'PA', sectorId: 'Por atribuir', name: 'Por atribuir', color: '#a16207', bg: '#fef9c3' };

  App.getSectorArea = function (sectorId) {
    var s = (App.CONFIG.SECTORS || []).find(function (x) { return x.id === sectorId; });
    return s ? (s.areaId || null) : null;
  };

  // Nome da área de uma enfermaria ('Área A' … ou 'Direção do Serviço'), para exportações e listas.
  App.getSectorAreaLabel = function (sectorId) {
    if (!sectorId) return '';
    var areaId = App.getSectorArea(sectorId);
    return areaId ? App.getAreaMeta(areaId).name : 'Direção do Serviço';
  };

  App.getAreaMeta = function (areaId) {
    return (App.CONFIG.AREAS || []).find(function (a) { return a.id === areaId; }) ||
      (App.CONFIG.AREAS_INACTIVE || []).find(function (a) { return a.id === areaId; }) ||
      { id: areaId || '', name: areaId ? 'Área ' + areaId : 'Direção do Serviço', color: '#475569', badge: '' };
  };

  // Emblemas desenhados das áreas A–D; uma área criada depois recebe um emblema simples gerado com a sua cor e código.
  App.AREA_BADGES = {
    A: 'icons/areas/area-A.png',
    B: 'icons/areas/area-B.png',
    C: 'icons/areas/area-C.png',
    D: 'icons/areas/area-D.png'
  };

  App.getAreaBadge = function (areaId, color) {
    if (App.AREA_BADGES[areaId]) return App.AREA_BADGES[areaId];
    var c = /^#[0-9a-fA-F]{6}$/.test(String(color || '')) ? color : '#475569';
    var code = String(areaId || '?').slice(0, 3);
    var size = code.length > 1 ? 30 : 46;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
      '<polygon points="50,3 93,27 93,73 50,97 7,73 7,27" fill="#06121f" stroke="' + c + '" stroke-width="6"/>' +
      '<text x="50" y="50" dy="0.35em" text-anchor="middle" font-family="Saira, Arial, sans-serif" font-weight="700" font-size="' + size + '" fill="' + c + '">' +
      code.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  // Grupo de um sector para os botões de área: 'A'..'D', ou 'DIR' para coordenações e Direção.
  App.getSectorGroupKey = function (sectorId) {
    var meta = (App.CONFIG.SECTORS || []).find(function (s) { return s.id === sectorId; });
    if (!meta || meta.isCoordination || !meta.areaId) return 'DIR';
    return meta.areaId;
  };

  // Minutos sem atividade até a sessão Cloud terminar (v2.18.0; 0 = nunca; por omissão 30).
  App.IDLE_LOGOUT_DEFAULT_MINUTES = 30;
  App.idleLogoutMinutes = function (settings) {
    var v = settings && settings.idleLogoutMinutes;
    if (v === null || v === undefined || v === '') return App.IDLE_LOGOUT_DEFAULT_MINUTES;
    var n = Math.round(Number(v));
    if (!isFinite(n) || n < 0) return App.IDLE_LOGOUT_DEFAULT_MINUTES;
    return Math.min(n, 480);
  };

  // Enfermaria do grupo «Direção e Coordenações»?
  App.isDirSector = function (sectorId) {
    return App.getSectorGroupKey(sectorId) === 'DIR';
  };

  // Botões de área (só os grupos com sectores na lista dada).
  App.getAreaGroupButtons = function (sectors) {
    var keys = {};
    (sectors || []).forEach(function (s) { keys[App.getSectorGroupKey(s.id)] = true; });
    var list = (App.CONFIG.AREAS || []).filter(function (a) { return keys[a.id]; })
      .map(function (a) { return { id: a.id, label: a.name, color: a.color }; });
    if (keys.DIR) list.push({ id: 'DIR', label: 'Coordenação/Direção', color: '#475569' });
    return list;
  };

  App.getAreaSectors = function (areaId) {
    return (App.CONFIG.SECTORS || []).filter(function (s) { return s.areaId === areaId; });
  };

  // Pesquisa por nome (sem acentos nem maiúsculas); também aceita n.º mecanográfico, de aluno ou de Ordem.
  // Filtros de escolha múltipla: o valor de um filtro é 'ALL' (sem restrição), um id isolado
  // (compatibilidade) ou uma lista de ids. Uma lista vazia equivale a 'ALL'.
  App.Flt = {
    isAll: function (val) {
      return val === undefined || val === null || val === '' || val === 'ALL' || (Array.isArray(val) && val.length === 0);
    },
    list: function (val) {
      if (App.Flt.isAll(val)) return [];
      return Array.isArray(val) ? val.slice() : [val];
    },
    has: function (val, id) {
      if (App.Flt.isAll(val)) return false;
      return Array.isArray(val) ? val.indexOf(id) >= 0 : val === id;
    },
    match: function (val, x) {
      if (App.Flt.isAll(val)) return true;
      return Array.isArray(val) ? val.indexOf(x) >= 0 : val === x;
    },
    // Texto para resumos/exportações: «Todas» ou «A, B, C».
    label: function (val, allLabel, labelOf) {
      if (App.Flt.isAll(val)) return allLabel || 'Todos';
      return App.Flt.list(val).map(function (x) { return labelOf ? labelOf(x) : x; }).join(', ');
    },
    // Normaliza o que vem de um <select multiple>: nenhuma escolha => 'ALL'.
    // Filtro de estado activo/inactivo ('active' | 'inactive').
    matchActive: function (val, member) {
      return App.Flt.match(val, member && member.active === false ? 'inactive' : 'active');
    },
    // Filtro de ano (AAAA): algum dos anos escolhidos intersecta o intervalo [start, end]?
    matchYearRange: function (val, start, end) {
      if (App.Flt.isAll(val)) return true;
      return App.Flt.list(val).some(function (y) {
        y = String(y);
        return !(end < y + '-01-01' || start > y + '-12-31');
      });
    },
    // Filtro de avaliações: 'scheduled' (sem nota) | 'graded' (classificadas).
    matchEvalStatus: function (val, ev) {
      if (App.Flt.isAll(val)) return true;
      var hasScore = ev.score !== null && ev.score !== undefined && ev.score !== '' && !isNaN(Number(ev.score));
      return App.Flt.match(val, hasScore ? 'graded' : 'scheduled');
    },
    fromList: function (arr) {
      arr = (arr || []).filter(function (x) { return x !== 'ALL' && x !== ''; });
      return arr.length ? arr : 'ALL';
    }
  };

  // Atributo «selected» para opções de uma lista múltipla.
  App.msSel = function (current, id) {
    return App.Flt.has(current, id) ? ' selected' : '';
  };

  // Lê o valor de uma lista de filtro (múltipla quando melhorada por App.MultiSelect).
  App.readFilter = function (sel) {
    if (!sel) return 'ALL';
    if (App.MultiSelect) return App.MultiSelect.value(sel);
    return sel.value || 'ALL';
  };

  App.statusFilterLabel = function (val) {
    return App.Flt.label(val, 'Todos', function (x) { return x === 'active' ? 'Ativos' : x === 'inactive' ? 'Inativos' : x === 'scheduled' ? 'Agendadas' : x === 'graded' ? 'Classificadas' : x; });
  };

  App.normalizeSearch = function (txt) {
    return String(txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  };

  App.matchesMemberSearch = function (member, query) {
    var q = App.normalizeSearch(query);
    if (!q) return true;
    if (!member) return false;
    var hay = App.normalizeSearch([App.formatMemberName(member), member.name, member.mecanografico, member.studentNumber, member.omNumber].join(' '));
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  };

  // Caixa de pesquisa reutilizável (Internos, Alunos). Mantém o foco e o cursor depois de cada nova pesquisa.
  App.renderSearchBox = function (id, value, placeholder) {
    return '<input type="search" class="input" id="' + id + '" placeholder="' + App.escapeHtml(placeholder) + '" aria-label="' + App.escapeHtml(placeholder) + '" value="' + App.escapeHtml(value || '') + '" style="min-width:240px;">';
  };

  App.bindSearchBox = function (container, id, onChange) {
    var el = container.querySelector('#' + id);
    if (!el) return;
    var timer = null;
    el.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        onChange(el.value);
        var again = document.getElementById(id);
        if (again) { again.focus(); var n = again.value.length; try { again.setSelectionRange(n, n); } catch (e) {} }
      }, 250);
    });
  };

  App.isInternCategory = function (cat) {
    return cat === 'Interno Formação Específica' || cat === 'Interno Formação Geral';
  };

  App.isInternMember = function (member) {
    return !!(member && App.isInternCategory(member.category));
  };

  App.isInternalMedicineIFE = function (member) {
    if (!member || member.category !== 'Interno Formação Específica') return false;
    var spec = member.specialty || App.CONFIG.DEFAULT_SPECIALTY;
    return spec === 'Medicina Interna';
  };

  App.isMedicalCategory = function (cat) {
    return (App.CONFIG.MEDICAL_CATEGORIES || []).indexOf(cat) >= 0;
  };

  App.isStudentCategory = function (cat) {
    return cat === 'Aluno';
  };

  App.isNoAccessRole = function (role) {
    return role === 'sem_acesso';
  };

  App.isStudentMember = function (member) {
    return !!(member && App.isStudentCategory(member.category));
  };

  App.isStudentTutorEligible = function (member) {
    return !!(member && (member.category === 'Especialista' || member.category === 'Interno Formação Específica'));
  };

  App.formatMemberIdentification = function (member) {
    if (!member) return '';
    if (App.isMedicalCategory(member.category)) {
      var medParts = [];
      if (member.mecanografico) medParts.push('Mec.: ' + String(member.mecanografico).trim());
      if (member.omNumber) medParts.push('OM: ' + String(member.omNumber).trim());
      return medParts.join(' · ');
    }
    if (App.isStudentCategory(member.category)) {
      var stuParts = [];
      var school = (member.medicalSchool || '').trim() || App.CONFIG.DEFAULT_MEDICAL_SCHOOL;
      var year = (member.curricularYear || '').trim();
      if (school) stuParts.push(school);
      if (year) stuParts.push(year);
      if (member.studentNumber) stuParts.push('Nº ' + String(member.studentNumber).trim());
      return stuParts.join(' · ');
    }
    return '';
  };

  App.formatScorePT = function (score) {
    if (score === null || score === undefined || score === '') return '-';
    var num = Number(score);
    if (isNaN(num)) return '-';
    return num.toFixed(1).replace('.', ',');
  };

  App.getSectorMeta = function (sectorId) {
    return App.CONFIG.SECTORS.find(function (s) { return s.id === sectorId; }) ||
      { id: sectorId, label: sectorId, color: '#475569', bg: '#f1f5f9' };
  };

  App.getCategoryMeta = function (catId) {
    return App.CONFIG.CATEGORIES.find(function (c) { return c.id === catId; }) ||
      { id: catId, label: catId, short: catId, color: '#475569', bg: '#f1f5f9' };
  };

  // «Ausência»: motivo oculto (vista Serviço, totais do Membro Clássico).
  var MASKED_REASON = { id: 'Ausência', label: 'Ausência', color: '#64748b', bg: '#f1f5f9', text: '#334155', consumesQuota: false };
  // Quem saiu de uma noite de urgência não conta como presente no dia útil seguinte (v3.1.0). Não é um motivo que se possa registar.
  var NIGHT_REST = { id: 'Descanso após a noite', label: 'Descanso após a noite', color: '#475569', bg: '#e2e8f0', text: '#1e293b', consumesQuota: false };
  App.getReasonMeta = function (reasonId) {
    if (reasonId === 'Ausência') return MASKED_REASON;
    if (reasonId === NIGHT_REST.id) return NIGHT_REST;
    return App.CONFIG.ABSENCE_REASONS.find(function (r) { return r.id === reasonId; }) ||
      App.CONFIG.ABSENCE_REASONS[App.CONFIG.ABSENCE_REASONS.length - 1];
  };

  App.formatMemberName = function (member) {
    if (!member) return '';
    var name = (member.name || '').trim();
    var title = (member.title || '').trim();
    if (!title || title === 'Outro(a)') return name;
    if (name.indexOf(title + ' ') === 0) return name;
    return title + ' ' + name;
  };

  App.renderMemberLink = function (member) {
    if (!member) return '';
    var displayName = App.formatMemberName(member);
    // O Membro Clássico só tem lista das suas ausências; o Membro Plus, também das dos colegas da enfermaria (v3.0.1).
    if (!App.Views.Absences.canOpenMember(member.id)) return App.escapeHtml(displayName);
    return (
      '<button type="button" class="member-name-link" data-jump-member="' + App.escapeHtml(member.id) + '" ' +
      'title="' + App.escapeHtml('Ver lista de ausências de ' + displayName) + '">' +
      App.escapeHtml(displayName) +
      '</button>'
    );
  };

  App.escapeHtml = function (str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // Ano do copyright = ano da data de publicação da versão atual (APP_RELEASE_DATE).
  App.CONFIG.COPYRIGHT_YEAR = (function () {
    var y = parseInt(String(App.CONFIG.APP_RELEASE_DATE || '').slice(0, 4), 10);
    return isFinite(y) && y > 2000 ? y : new Date().getFullYear();
  })();
  App.CONFIG.COPYRIGHT_TEXT = '© ' + App.CONFIG.COPYRIGHT_YEAR + ' ' + App.CONFIG.AUTHOR + ' - ' + App.CONFIG.COPYRIGHT_CREDIT;

  App.getCopyrightText = function () {
    return App.CONFIG.COPYRIGHT_TEXT;
  };

  App.uuid = function () {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  };
})(window);
