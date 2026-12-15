# Multi-Computer Sync Guide (GitHub + Antigravity + Supabase + Windows)

This document explains how to keep **source code**, **Antigravity development**, **PWA web hosting**, **Windows executables**, and **live app data** synchronized across computers for **Gestão de Pessoas**.

## Overview

- **Code Sync (Git + GitHub):** `https://github.com/lspinhia/Gestao-Pessoas-MI` (`main` branch)
- **Live Web App / PWA (GitHub Pages):** `https://lspinhia.github.io/Gestao-Pessoas-MI/` (auto-deployed via `.github/workflows/pages.yml` on every push to `main`)
- **Live Data Sync (Supabase Cloud):** Project **Gestão de Pessoas MI** (`https://oyparuxzpokfucnjznca.supabase.co`), already pre-configured in `js/config.js`
- **Windows Desktop Build:** Electron configuration in `desktop/` (produces NSIS installer `Gestao-de-Pessoas-MI-Setup-1.0.0.exe` and `Gestao-de-Pessoas-MI-Portable.exe` inside `desktop/dist/`)

---

## 1. One-Time Setup on Another Computer

1. **Install Git** (and **Node.js** if you plan to rebuild Windows `.exe` packages on that PC).
2. **Configure your Git identity and defaults** (uses your GitHub noreply email to match GitHub's email privacy protection and avoid `GH007` push rejections):

   ```powershell
   git config --global user.name "Luís Filipe Pereira dos Santos Pinheiro"
   git config --global user.email "289028264+lspinhia@users.noreply.github.com"
   git config --global init.defaultBranch main
   git config --global pull.rebase false
   ```

3. **Clone the repository:**
   - If the other PC still has an old non-Git copy of the folder, rename it to `Planificação Recursos (backup)` first.
   - Open PowerShell in the parent folder and run:

     ```powershell
     git clone https://github.com/lspinhia/Gestao-Pessoas-MI.git "Planificação Recursos"
     ```

   - Sign in to GitHub when **Git Credential Manager** prompts.

---

## 2. Continuing in Antigravity on Another Computer

1. Open the cloned `Planificação Recursos` folder as your workspace in **Antigravity**.
2. *(Optional, recommended)* Install and connect the **Supabase** plugin in that Antigravity instance so the agent can inspect tables, run advisors, and apply database migrations directly on **Gestão Equipas**.
3. Conversation history stays local to each computer, so in a new chat simply tell Antigravity:
   - *"Run `git pull` to make sure the workspace is up to date, and let's continue working on..."*
   - Antigravity will automatically read the current code, `README.md`, `SYNC_GUIDE.md`, and `supabase/schema.sql`.

---

## 3. Everyday Code Sync Routine (Both Computers)

- **Before you start working:**

  ```powershell
  git pull
  ```

- **When you finish working:**

  ```powershell
  git add -A
  git commit -m "Describe your change"
  git push
  ```

Every `git push` to `main` automatically updates the hosted PWA at `https://lspinhia.github.io/Gestao-Pessoas-MI/` via GitHub Actions.

---

## 4. Rebuilding Windows Desktop Executables (`.exe`) on Another Computer

Because `desktop/node_modules/`, `desktop/dist/`, and `desktop/app/` are excluded from Git by `.gitignore`, rebuild the `.exe` packages locally whenever you want updated installers on that PC (requires Node.js):

1. Install desktop dependencies once per PC:

   ```powershell
   npm install --prefix desktop
   ```

2. Build the executables into `desktop/dist/`:
   - **Both NSIS installer + Portable `.exe`:**

     ```powershell
     npm run build:win --prefix desktop
     ```

   - **NSIS installer only (`Gestao-de-Pessoas-MI-Setup-1.0.0.exe`):**

     ```powershell
     npm run build:win:installer --prefix desktop
     ```

   - **Portable executable only (`Gestao-de-Pessoas-MI-Portable.exe`):**

     ```powershell
     npm run build:win:portable --prefix desktop
     ```

---

## 5. Supabase Cloud Live Data & Access Roles

Code sync via GitHub never exposes team member data or personal absences — all real data lives in **Supabase** behind **Row-Level Security (RLS)** and **Auth**:

1. **Signing in:** Open the app (Web/PWA or Windows `.exe`), click **Entrar na Cloud**, and sign in (or use **Criar Conta** with an email registered by the Coordenador in **Equipa**).
2. **Bulk team setup / updates:** Download or fill `templates/modelo_equipa_gestao_pessoas.xlsx` and import it under **Equipa → Importar XLSX** (updates existing members matched by email or name without creating duplicates).
3. **5 RLS-protected access roles:**
   - **Coordenador:** Full control; the **only** role with access to Coordenadores' member records and absences.
   - **Gestor de Sector:** Views non-coordinator team data; manages/approves non-coordinator absences in their own sector.
   - **Membro Plus:** Views all non-coordinator members and absences in **their own sector**; submits/edits/cancels own pending requests.
   - **Membro Clássico:** Views **only their own individual data** plus **anonymous aggregated team totals** (excluding coordinators, via `get_anonymous_aggregates()`); submits/edits/cancels own pending requests.
   - **Consulta:** Read-only across non-coordinator data.

---

## 6. Troubleshooting

- **`GH007: Your push would publish a private email address`:**
  Ensure your commit author email is set to the GitHub noreply address:

  ```powershell
  git config --global user.email "289028264+lspinhia@users.noreply.github.com"
  ```

  If a local commit already contains your personal email, amend it before pushing:

  ```powershell
  git commit --amend --reset-author --no-edit
  ```

- **`fatal: detected dubious ownership in repository` (on external or shared drives):**
  Mark the folder as a safe directory for Git:

  ```powershell
  git config --global --add safe.directory "G:/Pessoais/AI/Apps/Planificação Recursos"
  ```
