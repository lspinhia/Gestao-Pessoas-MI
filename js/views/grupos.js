/*
 * Páginas de entrada dos grupos do menu «Ausências» e «Pessoas» (v3.2.0): o que o grupo faz e um botão por secção,
 * com o número de registos ou de pessoas que o utilizador pode consultar.
 */
(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  function people(list) { return list.filter(function (m) { return m.active !== false; }).length; }
  function counted(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function records(route) { return function () { return counted(App.Views.Absences.countAll(route), 'registo', 'registos'); }; }

  var GROUPS = {
    'grupo-ausencias': {
      nav: 'ausencias',
      intro: 'Aqui consulta quem está ou vai estar ausente, porquê e durante quanto tempo.\nCada lista tem filtros por área, pessoa, razão e datas, e pode ser exportada para Excel, PDF ou calendário.',
      items: [
        { route: 'ausencias', text: 'Férias, folgas, baixas, licenças, comissões e estágios, numa só lista.', count: records('ausencias') },
        { route: 'ausencias-gerais', text: 'A mesma lista, sem os estágios.', count: records('ausencias-gerais') },
        { route: 'ausencias-estagios', text: 'Só os estágios externos, com o nome e o local.', count: records('ausencias-estagios') }
      ]
    },
    'grupo-pessoas': {
      nav: 'pessoas',
      intro: 'Aqui encontra as pessoas do Serviço:\nem que enfermaria estão colocadas, que perfil têm na app e, para internos e alunos, os estágios, as avaliações e o mapa temporal.',
      items: [
        { route: 'equipa', text: 'Fichas, enfermarias, colocações por período, categorias e dias de férias.',
          count: function () { return counted(people(App.Views.Team.visibleMembers()), 'pessoa', 'pessoas'); } },
        { route: 'internos', text: 'Internos (IFE e IFG): orientador, estágios, avaliações e mapa temporal.',
          count: function () { return counted(people(App.Store.getInterns()), 'interno', 'internos'); } },
        { route: 'alunos', text: 'Alunos: faculdade, tutor, avaliações e mapa temporal.',
          count: function () { return counted(people(App.Store.getStudents()), 'aluno', 'alunos'); } }
      ]
    }
  };

  var route = 'grupo-ausencias';

  // O nome, o ícone e a visibilidade de cada secção vêm do próprio menu, para nunca divergirem.
  function navButton(r) { return document.querySelector('#sidebar-nav .nav-item[data-route="' + r + '"]'); }

  function render() {
    var group = GROUPS[route];
    var groupIcon = document.querySelector('#sidebar-nav [data-nav-group="' + group.nav + '"] .nav-group-toggle svg');
    return '<div class="stack-md"><div class="card group-intro"><p>' + App.escapeHtml(group.intro) + '</p></div><div class="group-grid">' +
      group.items.map(function (it) {
        var nav = navButton(it.route);
        if (!nav || nav.classList.contains('hidden')) return '';
        return '<button type="button" class="card group-btn" data-group-route="' + it.route + '">' +
          '<span class="group-btn-icon" aria-hidden="true">' + (nav.querySelector('svg') || groupIcon).outerHTML + '</span>' +
          '<span class="group-btn-text"><strong>' + App.escapeHtml(App.Router.label(it.route)) + '</strong>' +
          '<span>' + App.escapeHtml(it.text) + '</span><small>' + App.escapeHtml(it.count()) + '</small></span></button>';
      }).join('') + '</div></div>';
  }

  function bind(container) {
    container.querySelectorAll('[data-group-route]').forEach(function (btn) {
      btn.addEventListener('click', function () { App.Router.navigate(btn.getAttribute('data-group-route')); });
    });
  }

  App.Views = App.Views || {};
  App.Views.Groups = { GROUPS: GROUPS, setRoute: function (r) { route = r; }, render: render, bind: bind };
})(window);
