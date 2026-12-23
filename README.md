# Gestão de Pessoas MI

Aplicação web e desktop autónoma (HTML5 + CSS3 + JavaScript vanilla, sem build) para gestão de presenças, ausências, aprovações e análises do Serviço de Medicina Interna (quatro áreas, cada uma com as suas enfermarias). Deriva da app Gestão de Pessoas da Área C (versão 1.6.0), que substitui.

> Versão 2.3.0: correcções da auditoria (cópia semanal e estado das ausências para Administradores, histórico de colocações em todas as contagens, coluna Área nas exportações), ecrã de entrada obrigatório na versão web, painel de cobertura por área, gestão de áreas e enfermarias, convite por email, filtros memorizados e textos (manual e privacidade) do Serviço.
>
> **Actualização da base de dados:** quem já tem o projecto Supabase criado deve executar uma vez `supabase/migracoes/2.3.1_vista_servico.sql` no SQL Editor (instalações novas: basta `supabase/schema.sql`).

## Funcionalidades Principais

- **Áreas e enfermarias (setores):** Área A (Med. 3-B, Med. 3-C), Área B (Med. 1-A, Med. 1-B, Med. 1-C), Área C (Med. 1-D, Med. 2-A, Med. 2-C, UCIMI), Área D (Med. 2-B, Med. 2-D, Med. 2-F); cada área tem também um setor `Coordenação`
- **Categorias:** `Especialista`, `Interno Formação Específica`, `Interno Formação Geral`, `Outro`
- **Razões de Ausência:** `Férias`, `Folgas`, `Baixa/Atestado`, `Descanso compensatório`, `Estágio`, `Licença`, `Outro`
- **5 Vistas de Calendário (com botão de remoção de filtros, persistência de preferências e clique em pessoa em qualquer separador para abrir a lista das suas ausências):**
  1. **Anual:** Mapa de calor 12 meses + Linha temporal (Gantt por pessoa), com clique no mês para abrir a vista Mensal
  2. **Mensal:** Grelha Seg–Dom com feriados de Portugal e indicadores de cobertura
  3. **Mensal (Resumo):** Matriz interativa Pessoa × Dias com sub-agrupamentos enroláveis (Sector → Categoria e Categoria → Sector) + matriz numérica anónima (FTE), ambas incluídas no PDF e no XLSX
  4. **Semanal:** Matriz Pessoas × Dias com sub-agrupamentos hierárquicos enroláveis (Sector → Categoria e Categoria → Sector) e resumo diário de presentes por categoria
  5. **Diário:** Presentes vs Ausentes agrupados por Categoria (incluindo meios-dias Manhã/Tarde) e matriz Sector × Categoria
- **Ausências (3 listas):** Todas as Ausências, Ausências Gerais (sem estágios) e Estágios, com filtros por área, enfermaria, categoria, pessoa, razão, estado e datas, e exportação CSV, XLSX, PDF e .ICS.
- **Pesquisa Rápida (`Ctrl+K`) & Avisos Próximos:** salto instantâneo para pessoas, vistas, datas ou ausências + painel retrátil com pedidos pendentes, cobertura (14d) e avaliações (30d)
- **Registo de Auditoria:** histórico de alterações e decisões por utilizador/sector (local + Supabase `audit_logs` com RLS) e exportação CSV
- **Gestão de Internos (IFE e IFG):** Lista com ordenação por coluna, Estágios Externos/Internos (externos sincronizados nos Calendários), Avaliações (agendamento apenas com Data e Ano de Internato obrigatórios + alertas de conflito de data/júri + filtro de estado) e Mapa Temporal (Gantt) com filtro e grupos colapsáveis por Sector
- **Análises:** Por Período, Por Sector, Por Categoria e Por Pessoa (com Plafond Anual de Férias)
- **Aparência e Documentação:** Modo Claro/Escuro, paletas de cores, fontes configuráveis e Manual de Utilização interativo no separador **Acerca** (com download em PDF)
- **Feriados Nacionais de Portugal** calculados automaticamente (incluindo Sexta-Feira Santa, Páscoa e Corpo de Deus) + feriado municipal de Lisboa (13 de Junho) + gestão multi-ano de feriados personalizados/recorrentes
- **Alertas de Cobertura Mínima** configuráveis por Sector e Categoria
- **Acessos Diferenciados (7 Perfis):** `Administrador`, `Coordenador de Área`, `Gestor de Sector`, `Membro Plus`, `Membro Clássico`, `Consulta`, `Sem Acesso`
- **Importação/Exportação Equipa:** Modelo XLSX de 15 colunas (com colunas opcionais de Internos, `UCIMI` e resolução automática de orientadores) + PDF/XLSX/CSV
- **App Desktop Windows & Releases Automáticas:** guarda posição/tamanho da janela, verifica atualizações online com links diretos e botão manual em Acerca, arquiva automaticamente executáveis anteriores em `desktop/dist/Versoes_anteriores/`, gera `SHA256SUMS.txt` e publica Releases via GitHub Actions ao publicar tags `v*`

## Desenvolvimento, Testes e Empacotamento

- **Testes automáticos:** `node scripts/test.js` (ou `npm --prefix desktop test`)
- **Regenerar os manuais PDF:** `node scripts/manual/screens.js` (capturas com dados fictícios) e `node scripts/manual/build-pdf.js` (gera `manuais/*.pdf` a partir de `js/manual-content.js`), com a app servida em `http://localhost:8765/`
- **Gerar executáveis Windows:** `npm --prefix desktop run build:win` (arquiva versões anteriores automaticamente antes de compilar)

---

## Como Usar Imediatamente (Modo Local)

1. Abra o ficheiro `index.html` diretamente no navegador (Chrome, Edge ou Firefox), instale como PWA ou utilize a aplicação desktop Windows.
2. A aplicação inicia limpa (sem dados de demonstração). Adicione os membros na aba **Equipa** ou importe em lote usando o modelo oficial `templates/modelo_equipa_gestao_pessoas.xlsx`.
3. Todas as alterações locais são guardadas automaticamente no dispositivo e pode fazer backup em JSON no separador **Definições & Cloud**.

---

## Como Partilhar com a Equipa na Cloud (Supabase Gratuito)

Para que cada pessoa aceda por link com o seu próprio login e permissões reais protegidas na base de dados:

1. Crie uma conta gratuita em [supabase.com](https://supabase.com) e crie um novo projeto.
2. No menu **SQL Editor** do Supabase, cole e execute o conteúdo completo de `supabase/schema.sql`.
3. Em **Project Settings → API**, copie o **Project URL** e a **anon public key**.
4. Tem duas opções para ligar a aplicação:
   - **Opção A (por utilizador na interface):** Abra a app, vá a **Definições & Cloud**, cole o URL e a Key, clique em **Guardar Configuração Supabase**, crie a primeira conta com o seu email (numa base de dados ainda sem membros, esta primeira conta é promovida automaticamente a **Coordenador**; a partir daí só é possível criar conta com emails registados na aba **Equipa**) e clique em **Enviar Dados Locais para Cloud** se quiser migrar dados guardados localmente.
   - **Opção B (já pré-configurada no link partilhado):** Antes de publicar a pasta, preencha `DEFAULT_SUPABASE.url` e `DEFAULT_SUPABASE.anonKey` em `js/config.js`.
5. **Publicar o link gratuito:** Arraste a pasta do projeto para o [Netlify Drop](https://app.netlify.com/drop) ou publique via **GitHub Pages** / **Vercel**. Partilhe o URL com a equipa; cada membro cria a conta usando o email registado pelo Coordenador na aba **Equipa**.
