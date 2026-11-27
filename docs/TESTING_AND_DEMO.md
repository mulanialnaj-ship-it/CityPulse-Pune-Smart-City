# CityPulse Testing & PBL Viva Demonstration Guide

## 1. Automated Verification Checklist

| Test Area | Verification Method | Location |
|---|---|---|
| TypeScript Static Check | `npm run lint` (`tsc --noEmit`) | Root project |
| Production Bundle | `npm run build` (`vite build`) | `dist/` |
| Firestore Rules ESLint | `npx eslint firestore.rules` | `eslint.config.js` |
| Adversarial Rules Spec | 12 "Dirty Dozen" security cases | `security_spec.md`, `firestore.rules.test.ts` |

---

## 2. Live 5-Minute PBL Viva Demo Script

1. **Citizen Overview (Home Dashboard)**:
   - Open CityPulse (defaults to **Pune / Katraj**).
   - Point out the **City Pulse Score** (0–100 breakdown), **Your CityPulse Daily Summary**, live **Open-Meteo Weather & AQI**, and the 6 status cards clearly distinguishing live data vs. sample baseline data.
   - Switch locality to **Narhe** or **Shivajinagar** in the top bar and show the summary & weather advisory updating.
2. **Interactive Live City Map**:
   - Open **Live City Map**, filter by **Civic Issues**, **Hotspots**, **Traffic**, and **Events**.
   - Click a report marker and a dashed red **Hotspot** zone to show problem clustering.
3. **Citizen Report + AI Photo Detection**:
   - Sign in with Google (`Sign In` button).
   - Open **Report Issue**, upload a road/garbage/streetlight photo, and observe the server-side Gemini Vision classification (`Detected: ...`) with option to confirm or override.
   - Drop a pin on the Pune map and submit -> note the generated `#CPxxxx` ID.
   - Immediately open **Live City Map** and **Track Reports** to prove Firestore persistence.
4. **Near Me & Event Crowd Prediction**:
   - Open **Near Me** and query `Healthcare` or `Public transport` (live OpenStreetMap Overpass query with distance sorting).
   - Open **Local Events** and expand **View crowd prediction factors** on any event.
5. **Admin Analytics & Role Management**:
   - Sign in with the project administrator Google account (`mnimiss08@gmail.com`) or promote a teammate in **Admin Analytics → User Roles**.
   - Click **Seed Pune Dataset to Firestore** (if not yet seeded) to persist all sample records.
   - Inspect Chart.js charts (Complaints by Category, Complaints by Area, Peak Hours), manage a submitted report (`Reported → Assigned → In Progress → Resolved`), verify the citizen receives an in-app notification, and click **Export CSV**.
   - Use the **Viva View Mode** toggle in the sidebar (visible to Admins) to safely demonstrate Citizen, Organizer, and Admin interfaces during evaluation without sharing passwords.
