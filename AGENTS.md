# Regras do Projeto — Gestão de Pessoas MI

## Versionamento Semântico (`MAJOR.MINOR.PATCH`)

A aplicação encontra-se na versão base `1.0.0`. A partir desta versão, qualquer conjunto de alterações que modifique a aplicação (Web/PWA, esquema ou comportamento Supabase, templates/manual ou empacotamento Desktop Windows) deve fazer evoluir o número de versão de acordo com a extensão e profundidade das mudanças:

- **PATCH (`x.y.Z`)**: correções de erros, pequenos ajustes visuais/de texto ou manutenção ligeira.
- **MINOR (`x.Y.0`)**: novas funcionalidades, melhorias funcionais ou de UX relevantes, novos relatórios/exportações ou evoluções de esquema/comportamento retrocompatíveis.
- **MAJOR (`X.0.0`)**: alterações estruturais profundas, mudanças de arquitetura/esquema incompatíveis ou redesenhos profundos.

### Locais a atualizar de forma sincronizada

Sempre que a versão evoluir, atualizar obrigatoriamente em conjunto:

1. `js/config.js` → `APP_VERSION` (usado na interface, separador *Acerca* e exportações/manual PDF) e `APP_RELEASE_DATE` (data de publicação `AAAA-MM-DD`; o ano do copyright é derivado automaticamente desta data).
2. `desktop/package.json` → `"version"` (usado pelo `electron-builder` no nome do instalador `Gestao-de-Pessoas-MI-Setup-<version>.exe` e nos metadados PE `FileVersion`/`ProductVersion` gravados por `desktop/after-pack.js`).
3. `sw.js` → `CACHE_NAME` (incrementar `gestao-pessoas-mi-v<N>` sempre que houver alterações nos ficheiros Web/PWA para garantir atualização automática dos clientes).

*(Alterações exclusivamente a ficheiros de metadados/regras do repositório, como este `AGENTS.md`, não exigem incremento da versão da aplicação.)*

## Arquivo de Executáveis de Versões Anteriores (`desktop/dist/Versoes_anteriores`)

- Antes de gerar novos executáveis Windows (`npm --prefix desktop run build:win`, `build:win:installer` ou `build:win:portable`), o script `desktop/archive-previous-dist.js` move automaticamente os executáveis de versões anteriores presentes em `desktop/dist/` para `desktop/dist/Versoes_anteriores/v<versao>/` (renomeando `Gestao-de-Pessoas-MI-Portable.exe` para `Gestao-de-Pessoas-MI-Portable-<versao>.exe`).
- Nunca apagar manualmente os executáveis de versões anteriores em `desktop/dist/` antes de compilar uma nova versão.
- Recompilações da mesma versão mantêm os executáveis atuais em `desktop/dist/`.
