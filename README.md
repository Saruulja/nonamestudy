# NoNameStudy

NoNameStudy is a greenfield MVP for private friend-group exam prep. It ships with:

- `apps/web`: a Next.js admin and student-facing dashboard with API routes for invite-code join, analytics, and AI-backed answer evaluation
- `apps/mobile`: an Expo React Native app for iOS and Android with student practice and mobile admin monitoring
- `packages/core`: shared domain types, mock data, analytics helpers, and deterministic materials-first grading logic
- `supabase/`: schema, seed data, and an edge-function scaffold for storage-backed ingestion and evaluation

## Stack

- Next.js 16 + React 19
- Expo SDK 54 + React Native 0.81
- Supabase (schema and RLS scaffolding included)
- OpenAI Responses API for optional free-text feedback enhancement in the web app

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and add your Supabase/OpenAI values.

3. Start the web dashboard:

   ```bash
   npm run dev:web
   ```

4. Start the mobile app in another terminal:

   ```bash
   npm run dev:mobile
   ```

## Current behavior

- The UI runs immediately from shared mock data, so you can explore flows before wiring Supabase.
- `POST /api/evaluate` always works via the deterministic materials-first grader in `packages/core`.
- If `OPENAI_API_KEY` is present, the web route additionally refines free-text explanations with the OpenAI Responses API while preserving material-grounded citations from the local retriever.
- The Supabase SQL includes the requested domain tables plus RLS policies for admin/student separation.

## Useful paths

- `C:\Users\zavha\OneDrive\문서\New project\apps\web\src\app\page.tsx`
- `C:\Users\zavha\OneDrive\문서\New project\apps\mobile\App.tsx`
- `C:\Users\zavha\OneDrive\문서\New project\packages\core\src`
- `C:\Users\zavha\OneDrive\문서\New project\supabase\schema.sql`
