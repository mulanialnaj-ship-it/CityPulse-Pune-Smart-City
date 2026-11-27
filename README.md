# CityPulse — Smart City Intelligence Platform (Pune)

CityPulse answers one practical question for Pune residents and students before stepping out:

> **"What is happening around me, and what should I know before I go out?"**

It brings together live weather and air quality, Pune traffic corridors, citizen civic issue reports, AI-based photo classification, spatial hotspot detection, local event crowd prediction, Near Me discovery, and a Municipal Admin Analytics dashboard into one unified platform.

---

## Technology Adaptation Note (SRS vs. Platform Implementation)

The original Software Requirement Specification (SRS) proposed **Python Flask + MySQL**. Because this cloud runtime provisions a Node.js full-stack container with managed **Firebase Firestore** and **Firebase Authentication**, the architecture was adapted transparently as follows (without misrepresenting Firebase as MySQL or Node.js as Flask):

| Layer | Original SRS Proposal | Implemented Full-Stack Architecture |
|---|---|---|
| Frontend | HTML/CSS/JS + Tailwind | React 19 + TypeScript + Vite + Tailwind CSS v4 |
| Backend | Python Flask REST APIs | Node.js + Express (`server.ts`) |
| Database | MySQL | Firebase Firestore (NoSQL document store with hardened `firestore.rules`) |
| Authentication | Session / Password Hash | Firebase Authentication (Google Sign-In + optional Email/Password) |
| Maps | Leaflet + OpenStreetMap | Leaflet + OpenStreetMap tiles + Overpass API (`Near Me`) |
| Charts | Chart.js | Chart.js (`chart.js` + `react-chartjs-2`) |
| AI Vision & Summary | Python CNN + ML Scripts | Server-side `@google/genai` (`gemini-4-hydrogen`) + modular Python CNN training pipeline (`ml/train_classifier.py`) |
| Analytics & Prediction | Pandas / Scikit-learn | Transparent deterministic TypeScript modules (`src/utils/analytics.ts`, `src/utils/cityPulseScore.ts`) |

---

## Core Modules Implemented

1. **Citizen Dashboard (`src/components/CitizenDashboard.tsx`)**
   - **Your CityPulse Daily Summary** tailored to the user's selected Pune locality (`Katraj`, `Narhe`, `Shivajinagar`, `Kothrud`, etc.).
   - **City Pulse Score (0–100)** with transparent 5-factor formula (`Traffic 30%`, `Civic Health 25%`, `Weather & AQI 20%`, `Resolution Rate 15%`, `Events 10%`) and 7-day trend chart.
   - 6 clickable status cards (Traffic, Weather & AQI, Road Issues, Events, Public Transport, Alerts) clearly distinguishing **Live Data** (`Open-Meteo`, `OpenStreetMap`, `Firestore`) from **Sample Baseline Data**.
2. **Live City Map (`src/components/LiveCityMap.tsx`)**
   - Interactive OpenStreetMap via Leaflet with zoom/pan, category filters, search by ID or locality, GPS centering, marker popups, and hotspot zone overlays.
3. **Citizen Reporting & Tracking (`src/components/ReportIssueForm.tsx`, `src/components/TrackReportsView.tsx`)**
   - Report potholes, garbage accumulation, broken streetlights, water leakage, damaged roads, and traffic signal problems.
   - Upload photos (`/api/upload` with magic-byte verification), drop a map pin or use GPS, generate unique `#CPxxxx` report IDs, persist in Firestore, and track status (`Reported → Assigned → In Progress → Resolved`).
4. **AI Problem Detection (`server.ts` `/api/ai/classify` & `ml/train_classifier.py`)**
   - Classifies uploaded civic images into `Pothole`, `Garbage accumulation`, `Broken streetlight`, or `Other` with user confirmation/override and graceful fallback (`AI-06`) to manual submission if AI is unavailable.
5. **Hotspot Detection & Crowd Prediction (`src/utils/analytics.ts`)**
   - Spatial clustering and area-wise ranking of repeated civic complaints.
   - Multi-factor weighted Crowd Prediction (`Low` / `Medium` / `High`) for Pune events.
6. **Near Me & Local Events (`src/components/NearMeView.tsx`, `src/components/EventsView.tsx`, `src/components/OrganizerDashboard.tsx`)**
   - Real OpenStreetMap Overpass API search across 9 categories with curated Pune fallback.
   - Event discovery + Organizer Studio (add, edit, delete events).
7. **Admin Analytics Dashboard (`src/components/AdminDashboard.tsx`)**
   - Chart.js charts (complaints by category, complaints by area, 24-hour peak complaint distribution), hotspot ranking, report verification/rejection/assignment, municipal alerts manager, user role assignment, and CSV export.

---

## Documentation Index

- [Database Schema & Security Rules](./docs/DATABASE.md)
- [Backend REST API Reference](./docs/API.md)
- [Testing & PBL Viva Demo Guide](./docs/TESTING_AND_DEMO.md)
- [Modular CNN Training Pipeline](./ml/train_classifier.py)
