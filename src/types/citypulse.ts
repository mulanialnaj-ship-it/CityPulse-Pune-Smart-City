export type UserRole = 'citizen' | 'admin' | 'organizer';

export type ReportCategory =
  | 'pothole'
  | 'garbage'
  | 'streetlight'
  | 'water_leakage'
  | 'damaged_road'
  | 'traffic_signal'
  | 'other';

export type ReportStatus = 'Reported' | 'Assigned' | 'In Progress' | 'Resolved' | 'Rejected';

export type EventCategory =
  | 'college'
  | 'exhibition'
  | 'sports'
  | 'workshop'
  | 'concert'
  | 'festival'
  | 'market';

export type CrowdLevel = 'Low' | 'Medium' | 'High';
export type TrafficLevel = 'Light' | 'Moderate' | 'Heavy';

export type PlaceCategory =
  | 'Food'
  | 'Healthcare'
  | 'Parking'
  | 'Shopping'
  | 'Events'
  | 'Emergency services'
  | 'Public transport'
  | 'ATMs'
  | 'Repairs';

export interface NotificationPrefs {
  nearbyIssues: boolean;
  reportUpdates: boolean;
  nearbyEvents: boolean;
  trafficAlerts: boolean;
  weatherAlerts: boolean;
}

export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  city: string;
  area: string;
  savedLocations: string[];
  notificationPrefs: NotificationPrefs;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CivicReport {
  reportId: string;
  userId: string;
  reporterName: string;
  category: ReportCategory;
  description: string;
  imageUrl: string;
  latitude: number;
  longitude: number;
  area: string;
  address: string;
  status: ReportStatus;
  verified: boolean;
  isPublic: boolean;
  assignedTo: string;
  adminNotes: string;
  aiPredictedCategory: string;
  aiConfidence: number;
  aiModel: string;
  aiConfirmedByUser: boolean;
  createdAt: unknown;
  updatedAt: unknown;
  resolvedAt?: unknown;
  dataSource?: 'live-firestore' | 'sample';
}

export interface CityEvent {
  eventId: string;
  organizerId: string;
  organizerName: string;
  name: string;
  category: EventCategory;
  description: string;
  location: string;
  area: string;
  latitude: number;
  longitude: number;
  date: string;
  time: string;
  entryFee: string;
  expectedCrowd: CrowdLevel;
  crowdScore: number;
  venueTraffic: TrafficLevel;
  isPublished: boolean;
  dataSource: 'user' | 'sample';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface NearbyPlace {
  placeId: string;
  city: string;
  name: string;
  category: PlaceCategory;
  area: string;
  address: string;
  latitude: number;
  longitude: number;
  rating: number | null;
  distanceKm?: number;
  dataSource: string;
  createdAt?: unknown;
}

export interface TrafficCorridor {
  trafficId: string;
  city: string;
  corridor: string;
  area: string;
  latitude: number;
  longitude: number;
  trafficLevel: TrafficLevel;
  reason: string;
  expectedDuration: string;
  alternativeRoute: string;
  peakHours: string;
  predictedNextHour: TrafficLevel;
  dataSource: string;
  updatedAt: unknown;
}

export interface AppNotification {
  notificationId: string;
  userId: string;
  type: 'report_update' | 'nearby_issue' | 'nearby_event' | 'traffic_alert' | 'weather_alert';
  title: string;
  message: string;
  relatedId: string;
  status: 'unread' | 'read';
  createdAt: unknown;
}

export interface PredictionRecord {
  predictionId: string;
  city: string;
  location: string;
  category: string;
  prediction: string;
  confidence: number;
  modelName: string;
  relatedReportId: string;
  createdBy: string;
  createdAt: unknown;
}

export interface CityAlert {
  alertId: string;
  city: string;
  title: string;
  message: string;
  severity: 'Info' | 'Advisory' | 'Severe';
  area: string;
  active: boolean;
  createdBy: string;
  createdAt: unknown;
}

export interface WeatherSnapshot {
  city: string;
  temperatureC: number;
  humidity: number;
  windKmh: number;
  rainMm: number;
  weatherCode: number;
  summary: string;
  status: 'Good' | 'Moderate' | 'Poor';
  aqi: number;
  pm25: number;
  recommendation: string;
  forecast: Array<{
    time: string;
    tempC: number;
    rainProb: number;
    condition: string;
  }>;
  dataSource: 'live-open-meteo' | 'sample-fallback';
  updatedAt: string;
}

export type AppView =
  | 'dashboard'
  | 'map'
  | 'report'
  | 'my-reports'
  | 'near-me'
  | 'events'
  | 'notifications'
  | 'admin'
  | 'organizer'
  | 'profile';
