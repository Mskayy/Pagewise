# Pagewise — University Exam Preparation

**Live demo:** https://pagewise-8v3.pages.dev

Pagewise (ExamForge) is a web app for university students: upload PDF notes and get AI-generated quizzes — MCQs, True/False and short-answer questions — with a timer, scoring, wrong-question revision with explanations, and progress tracking on a dashboard.

## Features

- **Upload PDF notes** — parsed in the browser with pdf.js
- **AI-generated quizzes** — MCQs, True/False and short-answer questions (Gemini API)
- **Timer per question, scoring and instant feedback**
- **Wrong-question revision** with explanations
- **Progress tracking** — dashboard with study stats, accuracy and practice activity
- **Profile, streaks and leaderboard**
- **Private by design** — your data is encrypted locally in the browser (AES-256-GCM) and never uploaded to any server

## Tech stack

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS + @arclux/arc-ui
- Dexie (IndexedDB) for local storage
- pdf.js for PDF parsing, Zod for schemas
- Vitest for tests

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000

## API key

Pagewise needs a Google AI Studio (Gemini) API key for quiz generation — free tier, no billing card required. Get one at https://aistudio.google.com/apikey and paste it in Settings → Gemini API Key. The key is stored only in your browser.

## Build & test

```bash
npm run build
npm test
```

Deployed on Cloudflare Pages (static export).
