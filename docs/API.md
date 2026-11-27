# CityPulse Backend API Documentation

All endpoints are served by the Node.js Express backend (`server.ts`) on port `3000`. Protected routes require a valid Firebase ID token in the `Authorization: Bearer <token>` header, verified server-side via Google JWKS (`jose`).

---

## `GET /api/health`
Returns server status and whether `GEMINI_API_KEY` is configured on the server.

## `GET /api/weather?lat=18.5204&lng=73.8567`
- **Source**: Live Open-Meteo Forecast & Air Quality APIs (5-minute cache).
- **Fallback**: Clearly tagged `dataSource: "sample-fallback"` if upstream fails.
- **Returns**: `temperatureC`, `humidity`, `windKmh`, `summary`, `status` (`Good | Moderate | Poor`), `aqi`, `pm25`, `recommendation`, `forecast[]`.

## `GET /api/places/nearby?lat=18.5204&lng=73.8567&category=Healthcare&radius=3500`
- **Source**: Live OpenStreetMap Overpass API (10-minute cache).
- **Categories**: `Food`, `Healthcare`, `Parking`, `Shopping`, `Events`, `Emergency services`, `Public transport`, `ATMs`, `Repairs`.
- **Returns**: Distance-sorted list of nearby amenities with `dataSource: "live-osm"` or `"osm-unavailable"` (client falls back to curated Pune dataset).

## `POST /api/upload` *(Authenticated)*
- **Body**: `{ "imageBase64": "data:image/jpeg;base64,..." }` (max 4 MB).
- **Validation**: Inspects JPEG, PNG, and WebP magic bytes and writes using a random UUID filename inside `uploads/`.
- **Returns**: `{ "imageUrl": "/api/uploads/<uuid>.jpg", "mimeType": "image/jpeg", "sizeBytes": 12345 }`.

## `POST /api/ai/classify` *(Authenticated)*
- **Model**: Server-side `@google/genai` (`gemini-4-hydrogen`, `ThinkingLevel.LOW`, JSON `responseSchema`).
- **Returns**: `{ "available": true, "model": "gemini-4-hydrogen", "category": "pothole", "srsClass": "Pothole", "confidence": 92, "severity": "High", "observation": "..." }`.
- **Fallback**: Returns HTTP `503` / `502` with `available: false` if unconfigured or unreachable; frontend permits manual category submission (`AI-06`).

## `POST /api/ai/summary`
- Generates a concise 2–3 sentence "Your CityPulse" daily summary from the user's selected Pune area, weather, traffic, local reports, and events using `gemini-4-hydrogen`, with deterministic rule-based synthesis fallback.
