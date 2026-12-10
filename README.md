# FINDORA — AI-Powered Lost & Found Detective

**Tagline:** *Lost Today. Found Tomorrow.*

FINDORA is a full-stack AI-powered Lost & Found platform that connects people who have lost items with people or transit desks who have found them, using multimodal vision extraction, transparent weighted matching, privacy-preserving ownership verification, and human-confirmed recovery.

---

## Core Architecture

### Four-Agent AI Detective Engine (`server/orchestrator.ts`)
1. **Vision Agent (`server/agents/visionAgent.ts`)**: Uses `@google/genai` (`gemini-3.5-flash-lite`) to extract visible color, shape, material, and brand/type from uploaded item images as structured JSON. Clearly falls back to labeled demo heuristics when `GEMINI_API_KEY` is not set.
2. **Matching Agent (`server/agents/matchingAgent.ts`)**: Combines Gemini semantic comparison with configurable baseline weights (**40% Visual · 30% Description · 20% Location · 10% Date**) to rank lost/found candidates and explain match rationale. Scores are investigative aids—never proof of ownership.
3. **Verification Agent (`server/agents/verificationAgent.ts`)**: Generates private ownership verification questions from undisclosed details without leaking ground-truth answers, evaluates claimant responses conservatively, and escalates uncertain cases for manual human review.
4. **Recovery Agent (`server/agents/recoveryAgent.ts`)**: Manages in-app notifications, tracks the 5-stage recovery lifecycle (`match_detected` → `owner_verification_pending` → `verification_completed` → `recovery_arranged` → `successfully_returned`), and enforces explicit human confirmation before closing any recovery.

### Security & Privacy Safeguards
- **PII & Secret Isolation**: Private contact details and hidden identifying clues are never returned in public `/api/items` or `/api/matches` payloads. In Firestore (`firestore.rules`), private data is strictly isolated in `/items/{itemId}/private/{docId}` with Master Gate ownership checks.
- **Server-Side Gemini API**: `GEMINI_API_KEY` is used exclusively on the Node.js backend—never bundled or exposed to the browser.
- **CORS & Input Validation**: Express enforces origin checks via `ALLOWED_ORIGINS` / `APP_URL`, validates all fields against schema bounds, and restricts uploaded images to JPEG/PNG/WebP under 4 MB.

---

## Local Setup & Run Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Configure environment variables**
   Copy `.env.example` to `.env` and add your `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
3. **Start the full-stack server (Express + Vite)**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.
4. **Run automated unit tests & typecheck**
   ```bash
   npm test
   npm run lint
   ```

---

## Environment Variables

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Server only | Google Gemini API key for Vision, Matching, and Verification agents (optional for Judge Demo Mode). |
| `APP_URL` | Server only | Public application URL used for CORS allowlisting. |
| `ALLOWED_ORIGINS` | Server only | Comma-separated list of allowed frontend origins (e.g., your Vercel domain). |
| `PORT` | Server only | Listening port (`3000` locally, `8080` on Cloud Run). |
| `NODE_ENV` | Server only | `development` or `production`. |

---

## GitHub Setup

```bash
git init
git add .
git commit -m "Initial commit: FINDORA AI Lost & Found Detective"
git branch -M main
git remote add origin https://github.com/<your-username>/findora.git
git push -u origin main
```
*(Ensure `.env` is ignored via `.gitignore` and never committed.)*

---

## Google Cloud Run Deployment (Backend + Full-Stack)

1. Build and push the container using Google Cloud Build:
   ```bash
   gcloud builds submit --tag gcr.io/<YOUR_GCP_PROJECT_ID>/findora-backend
   ```
2. Deploy to Cloud Run with your server-side environment variables:
   ```bash
   gcloud run deploy findora-backend \
     --image gcr.io/<YOUR_GCP_PROJECT_ID>/findora-backend \
     --platform managed \
     --region us-central1 \
     --allow-unauthenticated \
     --set-env-vars "NODE_ENV=production,ALLOWED_ORIGINS=https://your-findora.vercel.app" \
     --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
   ```
3. Copy the resulting `https://findora-backend-*.run.app` service URL.

---

## Vercel Deployment (Frontend)

1. Update `vercel.json` so `/api/(.*)` rewrites to your Cloud Run service URL:
   ```json
   "destination": "https://<YOUR_CLOUD_RUN_SERVICE_URL>/api/$1"
   ```
2. Connect the GitHub repository in Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`) and deploy.
3. Add your Vercel production URL to `ALLOWED_ORIGINS` on Cloud Run.

---

## Firebase Firestore & Storage Notes
- Firestore schema (`firebase-blueprint.json`) and hardened security rules (`firestore.rules`) isolate PII in `/items/{itemId}/private/{docId}` and lock terminal `successfully_returned` matches.
- To enable Firebase Storage uploads for user-submitted photos in production, ensure Firebase Storage is initialized in your Firebase Console and add owner-scoped Storage security rules matching `items/{userId}/{itemId}.jpg`.
