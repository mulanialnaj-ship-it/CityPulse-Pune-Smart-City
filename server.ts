import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load Firebase projectId safely for server-side ID token verification
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    firebaseProjectId = raw.projectId || '';
  }
} catch {
  firebaseProjectId = '';
}

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
  };
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in first.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || !firebaseProjectId) {
    res.status(401).json({ error: 'Invalid authentication configuration.' });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    if (!uid) {
      res.status(401).json({ error: 'Invalid user token.' });
      return;
    }
    req.authUser = {
      uid,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: payload.email_verified === true,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Uploads directory setup (confined local storage for uploaded civic photos)
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

function detectImageType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

// Weather code lookup (WMO codes from Open-Meteo)
function describeWmoCode(code: number): { label: string; condition: 'Good' | 'Moderate' | 'Poor' } {
  if (code === 0) return { label: 'Clear Sky', condition: 'Good' };
  if (code <= 3) return { label: 'Partly Cloudy', condition: 'Good' };
  if (code === 45 || code === 48) return { label: 'Fog / Mist', condition: 'Moderate' };
  if (code >= 51 && code <= 57) return { label: 'Light Drizzle', condition: 'Moderate' };
  if (code >= 61 && code <= 65) return { label: 'Rain', condition: code >= 65 ? 'Poor' : 'Moderate' };
  if (code >= 80 && code <= 82) return { label: 'Rain Showers', condition: code >= 82 ? 'Poor' : 'Moderate' };
  if (code >= 95) return { label: 'Thunderstorm', condition: 'Poor' };
  return { label: 'Overcast', condition: 'Good' };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// In-memory TTL caches for external Open-Meteo & OpenStreetMap calls
interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}
const weatherCache = new Map<string, CacheEntry<unknown>>();
const placesCache = new Map<string, CacheEntry<unknown>>();

const OSM_CATEGORY_FILTERS: Record<string, string[]> = {
  Food: ['amenity~"restaurant|cafe|fast_food"'],
  Healthcare: ['amenity~"hospital|clinic|pharmacy|doctors"'],
  Parking: ['amenity="parking"'],
  Shopping: ['shop~"supermarket|mall|convenience|department_store"'],
  Events: ['amenity~"theatre|community_centre|arts_centre|cinema"'],
  'Emergency services': ['amenity~"police|fire_station|hospital"'],
  'Public transport': ['highway="bus_stop"', 'railway~"station|subway_entrance"', 'amenity="bus_station"'],
  ATMs: ['amenity~"atm|bank"'],
  Repairs: ['shop~"car_repair|motorcycle_repair|bicycle|electronics"'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // 1. Health Check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'CityPulse API',
      city: 'Pune',
      geminiConfigured: Boolean(getGeminiClient()),
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Live Pune Weather & Air Quality (Open-Meteo, no API key required)
  app.get('/api/weather', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat) || 18.5204;
    const lng = Number(req.query.lng) || 73.8567;
    const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      const [forecastRes, aqiRes] = await Promise.all([
        fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&forecast_days=1&timezone=Asia%2FKolkata`,
          { signal: controller.signal }
        ),
        fetch(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=pm2_5,pm10,us_aqi`,
          { signal: controller.signal }
        ),
      ]);
      clearTimeout(timeout);

      if (!forecastRes.ok) {
        throw new Error(`Open-Meteo HTTP ${forecastRes.status}`);
      }

      const forecastJson = (await forecastRes.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          precipitation?: number;
          rain?: number;
          weather_code?: number;
          wind_speed_10m?: number;
          time?: string;
        };
        hourly?: {
          time?: string[];
          temperature_2m?: number[];
          precipitation_probability?: number[];
          weather_code?: number[];
        };
      };

      let aqiData: { us_aqi?: number; pm2_5?: number; pm10?: number } = {};
      if (aqiRes.ok) {
        const aqiJson = (await aqiRes.json()) as {
          current?: { us_aqi?: number; pm2_5?: number; pm10?: number };
        };
        aqiData = aqiJson.current || {};
      }

      const cur = forecastJson.current || {};
      const wmo = describeWmoCode(cur.weather_code ?? 0);
      const hourlyTimes = forecastJson.hourly?.time || [];
      const hourlyTemps = forecastJson.hourly?.temperature_2m || [];
      const hourlyRainProb = forecastJson.hourly?.precipitation_probability || [];
      const hourlyCodes = forecastJson.hourly?.weather_code || [];

      const nowIsoHour = new Date().toISOString().slice(0, 13);
      const upcomingSlots = hourlyTimes
        .map((t, idx) => ({
          time: t.slice(11, 16),
          iso: t,
          tempC: Math.round(hourlyTemps[idx] ?? 26),
          rainProb: hourlyRainProb[idx] ?? 0,
          condition: describeWmoCode(hourlyCodes[idx] ?? 0).label,
        }))
        .filter((s) => s.iso >= nowIsoHour)
        .slice(0, 6);

      const maxRainProb = upcomingSlots.reduce((m, s) => Math.max(m, s.rainProb), 0);
      const aqiVal = Math.round(aqiData.us_aqi ?? 68);
      const recommendation =
        maxRainProb >= 55 || wmo.condition === 'Poor'
          ? 'Rain expected in upcoming hours: carry rain gear, expect slower traffic near low-lying junctions, and prefer indoor venues.'
          : aqiVal > 150
            ? 'Moderate-to-high particulate levels: limit prolonged outdoor exertion along busy arterial corridors.'
            : 'Clear and comfortable conditions across Pune: suitable for outdoor parks, evening markets, and two-wheeler commutes.';

      const payload = {
        city: 'Pune',
        temperatureC: Math.round((cur.temperature_2m ?? 26) * 10) / 10,
        humidity: Math.round(cur.relative_humidity_2m ?? 52),
        windKmh: Math.round(cur.wind_speed_10m ?? 11),
        rainMm: cur.rain ?? 0,
        weatherCode: cur.weather_code ?? 0,
        summary: wmo.label,
        status: wmo.condition,
        aqi: aqiVal,
        pm25: Math.round((aqiData.pm2_5 ?? 18) * 10) / 10,
        recommendation,
        forecast: upcomingSlots,
        dataSource: 'live-open-meteo',
        updatedAt: new Date().toISOString(),
      };

      weatherCache.set(cacheKey, { data: payload, expiresAt: Date.now() + 5 * 60 * 1000 });
      res.json(payload);
    } catch {
      const fallbackPayload = {
        city: 'Pune',
        temperatureC: 27.4,
        humidity: 48,
        windKmh: 12,
        rainMm: 0,
        weatherCode: 1,
        summary: 'Partly Cloudy',
        status: 'Good' as const,
        aqi: 74,
        pm25: 21.5,
        recommendation:
          'Pleasant Pune weather in sample fallback mode: outdoor parks and evening travel remain unobstructed.',
        forecast: [
          { time: '14:00', tempC: 29, rainProb: 10, condition: 'Partly Cloudy' },
          { time: '16:00', tempC: 28, rainProb: 15, condition: 'Partly Cloudy' },
          { time: '18:00', tempC: 25, rainProb: 20, condition: 'Clear Sky' },
          { time: '20:00', tempC: 23, rainProb: 10, condition: 'Clear Sky' },
        ],
        dataSource: 'sample-fallback',
        updatedAt: new Date().toISOString(),
      };
      res.json(fallbackPayload);
    }
  });

  // 3. Real Nearby Places via OpenStreetMap Overpass API (with graceful Pune dataset fallback)
  app.get('/api/places/nearby', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat) || 18.5204;
    const lng = Number(req.query.lng) || 73.8567;
    const category = typeof req.query.category === 'string' ? req.query.category : 'Healthcare';
    const radius = Math.min(Math.max(Number(req.query.radius) || 3500, 500), 8000);

    const filters = OSM_CATEGORY_FILTERS[category];
    if (!filters) {
      res.status(400).json({ error: 'Unsupported Near Me category.' });
      return;
    }

    const cacheKey = `${category}:${lat.toFixed(2)},${lng.toFixed(2)}:${radius}`;
    const cached = placesCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const around = `(around:${radius},${lat.toFixed(4)},${lng.toFixed(4)})`;
      const clauses = filters.map((f) => `node[${f}]${around};way[${f}]${around};`).join('');
      const overpassQuery = `[out:json][timeout:6];(${clauses});out center 20;`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5500);
      const osmRes = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!osmRes.ok) {
        throw new Error(`Overpass HTTP ${osmRes.status}`);
      }

      const osmJson = (await osmRes.json()) as {
        elements?: Array<{
          id: number;
          type: string;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      };

      const mapped = (osmJson.elements || [])
        .map((el) => {
          const elLat = el.lat ?? el.center?.lat;
          const elLng = el.lon ?? el.center?.lon;
          const name = el.tags?.name || el.tags?.operator || el.tags?.brand;
          if (!elLat || !elLng || !name) return null;
          const dist = haversineKm(lat, lng, elLat, elLng);
          return {
            placeId: `osm_${el.type}_${el.id}`,
            name,
            category,
            area: el.tags?.['addr:suburb'] || el.tags?.['addr:city'] || 'Pune',
            address:
              [el.tags?.['addr:street'], el.tags?.['addr:suburb']].filter(Boolean).join(', ') ||
              'Pune, Maharashtra',
            latitude: elLat,
            longitude: elLng,
            distanceKm: Math.round(dist * 100) / 100,
            rating: null,
            dataSource: 'live-osm',
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 15);

      const responseData = {
        places: mapped,
        dataSource: mapped.length > 0 ? 'live-osm' : 'empty-osm',
        updatedAt: new Date().toISOString(),
      };
      placesCache.set(cacheKey, { data: responseData, expiresAt: Date.now() + 10 * 60 * 1000 });
      res.json(responseData);
    } catch {
      res.json({
        places: [],
        dataSource: 'osm-unavailable',
        updatedAt: new Date().toISOString(),
      });
    }
  });

  // 4. Secure Photo Upload (Authenticated users only, magic-byte verified, confined path)
  app.post('/api/upload', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as { imageBase64?: unknown };
    if (typeof body.imageBase64 !== 'string' || body.imageBase64.length < 30) {
      res.status(400).json({ error: 'Valid base64 image payload is required.' });
      return;
    }

    const stripped = body.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buffer = Buffer.from(stripped, 'base64');

    if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be non-empty and under 4 MB.' });
      return;
    }

    const detected = detectImageType(buffer);
    if (!detected) {
      res.status(400).json({ error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.' });
      return;
    }

    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    const targetPath = path.resolve(uploadsDir, filename);
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({
      imageUrl: `/api/uploads/${filename}`,
      mimeType: detected.mime,
      sizeBytes: buffer.length,
    });
  });

  // Serve uploaded photos safely with traversal protection
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(rawName)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    const targetPath = path.resolve(uploadsDir, rawName);
    if (!targetPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(targetPath);
  });

  // 5. Server-Side AI Civic Problem Image Classification (Gemini Vision)
  app.post('/api/ai/classify', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        available: false,
        error: 'Gemini vision model is not configured on the server. You can select the category manually and submit.',
      });
      return;
    }

    const body = req.body as { imageBase64?: unknown; mimeType?: unknown };
    if (typeof body.imageBase64 !== 'string' || body.imageBase64.length < 30) {
      res.status(400).json({ error: 'Image data is required for classification.' });
      return;
    }

    const stripped = body.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buffer = Buffer.from(stripped, 'base64');
    const detected = detectImageType(buffer);
    if (!detected || buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Valid JPEG, PNG, or WebP image under 4 MB is required.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: detected.mime,
                data: stripped,
              },
            },
            {
              text:
                'Classify this civic issue photograph from Pune into one report category: pothole, garbage, streetlight, water_leakage, damaged_road, traffic_signal, or other. Also map to the SRS top-level class: Pothole, Garbage accumulation, Broken streetlight, or Other. Estimate your visual classification confidence from 0 to 100 based strictly on visual clarity, and give a 1-sentence factual observation.',
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: {
                type: Type.STRING,
                enum: ['pothole', 'garbage', 'streetlight', 'water_leakage', 'damaged_road', 'traffic_signal', 'other'],
              },
              srsClass: {
                type: Type.STRING,
                enum: ['Pothole', 'Garbage accumulation', 'Broken streetlight', 'Other'],
              },
              confidence: {
                type: Type.INTEGER,
                description: 'Visual certainty percentage between 0 and 100.',
              },
              severity: {
                type: Type.STRING,
                enum: ['Low', 'Medium', 'High'],
              },
              observation: {
                type: Type.STRING,
              },
            },
            required: ['category', 'srsClass', 'confidence', 'severity', 'observation'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        category?: string;
        srsClass?: string;
        confidence?: number;
        severity?: string;
        observation?: string;
      };

      res.json({
        available: true,
        model: 'gemini-4-hydrogen',
        category: parsed.category || 'other',
        srsClass: parsed.srsClass || 'Other',
        confidence: typeof parsed.confidence === 'number' ? Math.min(100, Math.max(0, parsed.confidence)) : null,
        severity: parsed.severity || 'Medium',
        observation: parsed.observation || 'Visual inspection completed.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vision classification failed.';
      res.status(502).json({
        available: false,
        error: `AI classification unavailable (${msg}). Please select the issue category manually.`,
      });
    }
  });

  // 6. Server-Side "Your CityPulse" Daily Summary
  app.post('/api/ai/summary', async (req: Request, res: Response) => {
    const body = req.body as {
      area?: string;
      weatherSummary?: string;
      temperatureC?: number;
      rainProb?: number;
      trafficSummary?: string;
      nearbyIssueCount?: number;
      upcomingEventName?: string;
      cityScore?: number;
    };

    const area = typeof body.area === 'string' && body.area.trim() ? body.area.trim() : 'Pune';
    const weatherSummary = body.weatherSummary || 'Clear';
    const temp = typeof body.temperatureC === 'number' ? `${body.temperatureC}°C` : '';
    const issueCount = typeof body.nearbyIssueCount === 'number' ? body.nearbyIssueCount : 0;
    const trafficText = body.trafficSummary || 'Moderate traffic on major arterial roads';
    const eventText = body.upcomingEventName
      ? `${body.upcomingEventName} is scheduled nearby.`
      : 'No major crowd disruptions scheduled nearby.';

    const deterministicSummary = `${trafficText} around ${area}. Current weather is ${weatherSummary}${temp ? ` (${temp})` : ''}${(body.rainProb ?? 0) >= 50 ? ' with rain expected later' : ''}. ${issueCount} active civic ${issueCount === 1 ? 'report is' : 'reports are'} logged near ${area}. ${eventText}`;

    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        summary: deterministicSummary,
        source: 'rule-based-synthesis',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write a crisp, factual 2-3 sentence "Your CityPulse" daily commuter briefing for a citizen in ${area}, Pune based ONLY on these facts (do not invent extra events or roads):
- City Pulse Score: ${body.cityScore ?? 70}/100
- Weather: ${weatherSummary} ${temp}, peak rain probability ${body.rainProb ?? 0}%
- Traffic: ${trafficText}
- Civic road/garbage reports near ${area}: ${issueCount}
- Upcoming event: ${body.upcomingEventName || 'None listed'}
Keep it plain, practical, and under 55 words.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const text = (response.text ?? '').trim();
      res.json({
        summary: text || deterministicSummary,
        source: text ? 'gemini-ai' : 'rule-based-synthesis',
      });
    } catch {
      res.json({
        summary: deterministicSummary,
        source: 'rule-based-synthesis',
      });
    }
  });

  // Vite dev middleware vs static production serving
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CityPulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CityPulse server:', err);
  process.exit(1);
});
