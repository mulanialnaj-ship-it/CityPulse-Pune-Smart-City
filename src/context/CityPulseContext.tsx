import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../firebase/config';
import {
  PUNE_AREAS,
  SAMPLE_PUNE_ALERTS,
  SAMPLE_PUNE_EVENTS,
  SAMPLE_PUNE_PLACES,
  SAMPLE_PUNE_REPORTS,
  SAMPLE_PUNE_TRAFFIC,
} from '../data/puneSeedData';
import type {
  AppNotification,
  AppView,
  CityAlert,
  CityEvent,
  CivicReport,
  EventCategory,
  NearbyPlace,
  NotificationPrefs,
  PredictionRecord,
  ReportCategory,
  ReportStatus,
  TrafficCorridor,
  UserProfile,
  UserRole,
  WeatherSnapshot,
} from '../types/citypulse';
import { calculateCityPulseScore, type CityPulseScoreBreakdown } from '../utils/cityPulseScore';
import { detectHotspots, predictEventCrowd, type HotspotCluster } from '../utils/analytics';

interface NewReportInput {
  category: ReportCategory;
  description: string;
  imageUrl: string;
  latitude: number;
  longitude: number;
  area: string;
  address: string;
  aiPredictedCategory: string;
  aiConfidence: number;
  aiModel: string;
  aiConfirmedByUser: boolean;
}

interface EventInput {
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
}

interface CityPulseContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  effectiveRole: UserRole;
  previewRoleOverride: UserRole | null;
  setPreviewRoleOverride: (role: UserRole | null) => void;
  selectedArea: string;
  setSelectedArea: (area: string) => void;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;

  // Core data
  reports: CivicReport[];
  myReports: CivicReport[];
  events: CityEvent[];
  traffic: TrafficCorridor[];
  places: NearbyPlace[];
  alerts: CityAlert[];
  notifications: AppNotification[];
  predictions: PredictionRecord[];
  allUsers: UserProfile[];
  weather: WeatherSnapshot | null;
  weatherLoading: boolean;
  dailySummary: { text: string; source: string; loading: boolean };
  cityScore: CityPulseScoreBreakdown;
  hotspots: HotspotCluster[];
  usingSampleFallback: { reports: boolean; events: boolean; traffic: boolean; places: boolean; alerts: boolean };
  lastUpdatedAt: string;

  // Auth actions
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string, area: string) => Promise<void>;
  logout: () => Promise<void>;

  // Domain actions
  refreshWeather: () => Promise<void>;
  updateUserProfilePrefs: (updates: {
    name?: string;
    area?: string;
    savedLocations?: string[];
    notificationPrefs?: NotificationPrefs;
  }) => Promise<void>;
  submitReport: (input: NewReportInput) => Promise<string>;
  updateReportAdmin: (
    reportId: string,
    updates: {
      status: ReportStatus;
      verified: boolean;
      isPublic: boolean;
      assignedTo: string;
      adminNotes: string;
      category?: ReportCategory;
    }
  ) => Promise<void>;
  createEvent: (input: EventInput) => Promise<string>;
  updateEvent: (eventId: string, input: EventInput) => Promise<void>;
  deleteEvent: (eventId: string) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateUserRoleAdmin: (targetUserId: string, newRole: UserRole, targetEmail: string) => Promise<void>;
  createAlertAdmin: (input: { title: string; message: string; severity: 'Info' | 'Advisory' | 'Severe'; area: string }) => Promise<void>;
  toggleAlertAdmin: (alertId: string, active: boolean) => Promise<void>;
  addPlaceAdmin: (input: { name: string; category: NearbyPlace['category']; area: string; address: string; latitude: number; longitude: number; rating: number }) => Promise<void>;
  seedSampleDataToFirestore: () => Promise<void>;
  seedingInProgress: boolean;
}

const CityPulseContext = createContext<CityPulseContextValue | null>(null);

const DEFAULT_PREFS: NotificationPrefs = {
  nearbyIssues: true,
  reportUpdates: true,
  nearbyEvents: true,
  trafficAlerts: true,
  weatherAlerts: true,
};

export function CityPulseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [previewRoleOverride, setPreviewRoleOverride] = useState<UserRole | null>(null);
  const [selectedArea, setSelectedAreaState] = useState<string>('Katraj');
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [fsReports, setFsReports] = useState<CivicReport[]>([]);
  const [fsMyReports, setFsMyReports] = useState<CivicReport[]>([]);
  const [fsEvents, setFsEvents] = useState<CityEvent[]>([]);
  const [fsTraffic, setFsTraffic] = useState<TrafficCorridor[]>([]);
  const [fsPlaces, setFsPlaces] = useState<NearbyPlace[]>([]);
  const [fsAlerts, setFsAlerts] = useState<CityAlert[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);

  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [dailySummary, setDailySummary] = useState({
    text: 'Loading your Pune daily intelligence briefing...',
    source: 'rule-based-synthesis',
    loading: true,
  });
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(new Date().toISOString());
  const [seedingInProgress, setSeedingInProgress] = useState(false);

  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener & User Profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setPreviewRoleOverride(null);
        setNotifications([]);
        setFsMyReports([]);
        setAllUsers([]);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setUserProfile(data);
          if (data.area) setSelectedAreaState(data.area);
        } else {
          const isBootAdmin =
            user.email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified === true;
          const newProfile: UserProfile = {
            userId: user.uid,
            name: user.displayName || user.email?.split('@')[0] || 'Pune Citizen',
            email: user.email || '',
            role: isBootAdmin ? 'admin' : 'citizen',
            city: 'Pune',
            area: selectedArea || 'Katraj',
            savedLocations: [selectedArea || 'Katraj', 'Shivajinagar'],
            notificationPrefs: DEFAULT_PREFS,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
          setUserProfile({ ...newProfile, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        }
      } catch (err) {
        console.error('User profile bootstrap note:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const isActualAdmin =
    userProfile?.role === 'admin' ||
    (firebaseUser?.email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser?.emailVerified === true);

  const effectiveRole: UserRole =
    isActualAdmin && previewRoleOverride ? previewRoleOverride : userProfile?.role || 'citizen';

  // Firestore real-time subscriptions
  useEffect(() => {
    if (!authReady) return;

    // 1. Public Reports (or all reports if bootstrap admin)
    const reportsQuery =
      firebaseUser?.email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser?.emailVerified
        ? collection(db, 'reports')
        : query(collection(db, 'reports'), where('isPublic', '==', true));

    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          ...(d.data() as CivicReport),
          dataSource: 'live-firestore' as const,
        }));
        setFsReports(rows);
        setLastUpdatedAt(new Date().toISOString());
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    // 2. Published Events
    const eventsQuery =
      firebaseUser?.email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser?.emailVerified
        ? collection(db, 'events')
        : query(collection(db, 'events'), where('isPublished', '==', true));

    const unsubEvents = onSnapshot(
      eventsQuery,
      (snap) => {
        setFsEvents(snap.docs.map((d) => d.data() as CityEvent));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'events')
    );

    // 3. Traffic Corridors
    const unsubTraffic = onSnapshot(
      query(collection(db, 'traffic'), where('city', '==', 'Pune')),
      (snap) => {
        setFsTraffic(snap.docs.map((d) => d.data() as TrafficCorridor));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'traffic')
    );

    // 4. Curated Places
    const unsubPlaces = onSnapshot(
      query(collection(db, 'places'), where('city', '==', 'Pune')),
      (snap) => {
        setFsPlaces(snap.docs.map((d) => d.data() as NearbyPlace));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'places')
    );

    // 5. Active Alerts
    const unsubAlerts = onSnapshot(
      query(collection(db, 'alerts'), where('active', '==', true)),
      (snap) => {
        setFsAlerts(snap.docs.map((d) => d.data() as CityAlert));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'alerts')
    );

    // 6. Predictions
    const unsubPredictions = onSnapshot(
      query(collection(db, 'predictions'), where('city', '==', 'Pune')),
      (snap) => {
        setPredictions(snap.docs.map((d) => d.data() as PredictionRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'predictions')
    );

    return () => {
      unsubReports();
      unsubEvents();
      unsubTraffic();
      unsubPlaces();
      unsubAlerts();
      unsubPredictions();
    };
  }, [authReady, firebaseUser?.email, firebaseUser?.emailVerified]);

  // Authenticated-only user-scoped listeners (My Reports, Notifications, Admin Users)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const unsubMyReports = onSnapshot(
      query(collection(db, 'reports'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        setFsMyReports(
          snap.docs.map((d) => ({
            ...(d.data() as CivicReport),
            dataSource: 'live-firestore' as const,
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports (mine)')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as AppNotification);
        list.sort((a, b) => {
          const am = typeof a.createdAt === 'object' && a.createdAt && 'toMillis' in a.createdAt ? (a.createdAt as { toMillis: () => number }).toMillis() : 0;
          const bm = typeof b.createdAt === 'object' && b.createdAt && 'toMillis' in b.createdAt ? (b.createdAt as { toMillis: () => number }).toMillis() : 0;
          return bm - am;
        });
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    let unsubUsers: (() => void) | undefined;
    if (firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified) {
      unsubUsers = onSnapshot(
        collection(db, 'users'),
        (snap) => {
          setAllUsers(snap.docs.map((d) => d.data() as UserProfile));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      );
    }

    return () => {
      unsubMyReports();
      unsubNotifs();
      if (unsubUsers) unsubUsers();
    };
  }, [authReady, firebaseUser]);

  // Merge live Firestore data with clearly labeled Pune baseline if Firestore is not yet seeded
  const reports = useMemo(
    () => (fsReports.length > 0 ? fsReports : SAMPLE_PUNE_REPORTS),
    [fsReports]
  );
  const myReports = useMemo(() => fsMyReports, [fsMyReports]);
  const events = useMemo(
    () => (fsEvents.length > 0 ? fsEvents : SAMPLE_PUNE_EVENTS),
    [fsEvents]
  );
  const traffic = useMemo(
    () => (fsTraffic.length > 0 ? fsTraffic : SAMPLE_PUNE_TRAFFIC),
    [fsTraffic]
  );
  const places = useMemo(
    () => (fsPlaces.length > 0 ? fsPlaces : SAMPLE_PUNE_PLACES),
    [fsPlaces]
  );
  const alerts = useMemo(
    () => (fsAlerts.length > 0 ? fsAlerts : SAMPLE_PUNE_ALERTS),
    [fsAlerts]
  );

  const usingSampleFallback = useMemo(
    () => ({
      reports: fsReports.length === 0,
      events: fsEvents.length === 0,
      traffic: fsTraffic.length === 0,
      places: fsPlaces.length === 0,
      alerts: fsAlerts.length === 0,
    }),
    [fsReports.length, fsEvents.length, fsTraffic.length, fsPlaces.length, fsAlerts.length]
  );

  const refreshWeather = useCallback(async () => {
    setWeatherLoading(true);
    const areaObj = PUNE_AREAS.find((a) => a.name === selectedArea) || PUNE_AREAS[0];
    try {
      const res = await fetch(`/api/weather?lat=${areaObj.lat}&lng=${areaObj.lng}`);
      if (res.ok) {
        const data = (await res.json()) as WeatherSnapshot;
        setWeather(data);
        setLastUpdatedAt(new Date().toISOString());
      }
    } catch (err) {
      console.error('Weather fetch failed:', err);
    } finally {
      setWeatherLoading(false);
    }
  }, [selectedArea]);

  useEffect(() => {
    void refreshWeather();
  }, [refreshWeather]);

  const cityScore = useMemo(
    () => calculateCityPulseScore({ reports, traffic, events, weather }),
    [reports, traffic, events, weather]
  );

  const hotspots = useMemo(() => detectHotspots(reports), [reports]);

  // Daily Summary synthesis
  useEffect(() => {
    let cancelled = false;
    async function loadSummary() {
      const localIssues = reports.filter(
        (r) => r.area === selectedArea && r.status !== 'Resolved' && r.status !== 'Rejected'
      );
      const localTraffic =
        traffic.find((t) => t.area === selectedArea) || traffic[0];
      const localEvent =
        events.find((e) => e.area === selectedArea) || events[0];
      const maxRain = weather?.forecast?.reduce((m, f) => Math.max(m, f.rainProb), 0) ?? 0;

      try {
        const res = await fetch('/api/ai/summary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            area: selectedArea,
            weatherSummary: weather?.summary || 'Clear',
            temperatureC: weather?.temperatureC,
            rainProb: maxRain,
            trafficSummary: localTraffic
              ? `${localTraffic.trafficLevel} traffic near ${localTraffic.corridor}`
              : 'Moderate traffic across Pune',
            nearbyIssueCount: localIssues.length,
            upcomingEventName: localEvent ? `${localEvent.name} at ${localEvent.location} (${localEvent.time})` : '',
            cityScore: cityScore.totalScore,
          }),
        });
        if (res.ok && !cancelled) {
          const json = (await res.json()) as { summary: string; source: string };
          setDailySummary({ text: json.summary, source: json.source, loading: false });
        }
      } catch {
        if (!cancelled) {
          setDailySummary({
            text: `${localTraffic?.trafficLevel || 'Moderate'} traffic near ${selectedArea}. ${localIssues.length} active civic reports logged in your locality.`,
            source: 'rule-based-synthesis',
            loading: false,
          });
        }
      }
    }
    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [selectedArea, weather, reports.length, traffic.length, events.length, cityScore.totalScore]);

  const setSelectedArea = useCallback(
    (area: string) => {
      setSelectedAreaState(area);
      if (firebaseUser && userProfile) {
        const ref = doc(db, 'users', firebaseUser.uid);
        updateDoc(ref, { area, updatedAt: serverTimestamp() })
          .then(() => {
            setUserProfile((prev) => (prev ? { ...prev, area } : prev));
          })
          .catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`));
      }
    },
    [firebaseUser, userProfile]
  );

  // Auth Actions
  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
    setAuthModalOpen(false);
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
    setAuthModalOpen(false);
  }, []);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string, area: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      setSelectedAreaState(area);
      setAuthModalOpen(false);
    },
    []
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setActiveView('dashboard');
  }, []);

  // Profile Preferences Update
  const updateUserProfilePrefs = useCallback(
    async (updates: {
      name?: string;
      area?: string;
      savedLocations?: string[];
      notificationPrefs?: NotificationPrefs;
    }) => {
      if (!firebaseUser || !userProfile) throw new Error('Sign in required.');
      const ref = doc(db, 'users', firebaseUser.uid);
      const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 100);
      if (updates.area !== undefined) payload.area = updates.area;
      if (updates.savedLocations !== undefined) payload.savedLocations = updates.savedLocations.slice(0, 5);
      if (updates.notificationPrefs !== undefined) payload.notificationPrefs = updates.notificationPrefs;

      try {
        await updateDoc(ref, payload);
        setUserProfile((prev) => (prev ? { ...prev, ...updates } : prev));
        if (updates.area) setSelectedAreaState(updates.area);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
    },
    [firebaseUser, userProfile]
  );

  // Submit Civic Report
  const submitReport = useCallback(
    async (input: NewReportInput): Promise<string> => {
      if (!firebaseUser) throw new Error('Please sign in to submit a civic report.');
      const reportId = `CP${Math.floor(1000 + Math.random() * 9000)}_${Date.now().toString().slice(-4)}`;
      const reporterName = (userProfile?.name || firebaseUser.displayName || 'Pune Citizen').slice(0, 100);

      const reportPayload = {
        reportId,
        userId: firebaseUser.uid,
        reporterName,
        category: input.category,
        description: input.description.trim().slice(0, 1000),
        imageUrl: (input.imageUrl || '').slice(0, 500),
        latitude: input.latitude,
        longitude: input.longitude,
        area: input.area.slice(0, 80),
        address: (input.address || `${input.area}, Pune`).slice(0, 200),
        status: 'Reported' as ReportStatus,
        verified: false,
        isPublic: true,
        assignedTo: '',
        adminNotes: '',
        aiPredictedCategory: input.aiPredictedCategory.slice(0, 60),
        aiConfidence: input.aiConfidence,
        aiModel: input.aiModel.slice(0, 80),
        aiConfirmedByUser: input.aiConfirmedByUser,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'reports', reportId), reportPayload);

        // Save prediction audit record if AI ran
        if (input.aiPredictedCategory && input.aiModel !== 'Manual') {
          const predictionId = `pred_${reportId}`;
          await setDoc(doc(db, 'predictions', predictionId), {
            predictionId,
            city: 'Pune',
            location: input.area.slice(0, 120),
            category: input.category,
            prediction: input.aiPredictedCategory.slice(0, 120),
            confidence: input.aiConfidence,
            modelName: input.aiModel.slice(0, 80),
            relatedReportId: reportId,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }

        // Send user confirmation notification
        const notifId = `notif_${reportId}_created`;
        await setDoc(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          userId: firebaseUser.uid,
          type: 'report_update',
          title: `Report #${reportId} Received`,
          message: `Your ${input.category.replace('_', ' ')} report in ${input.area} is logged and visible on the Pune map.`,
          relatedId: reportId,
          status: 'unread',
          createdAt: serverTimestamp(),
        });

        return reportId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
      }
    },
    [firebaseUser, userProfile]
  );

  // Admin: Verify, Assign, Update Status, Reject Report
  const updateReportAdmin = useCallback(
    async (
      reportId: string,
      updates: {
        status: ReportStatus;
        verified: boolean;
        isPublic: boolean;
        assignedTo: string;
        adminNotes: string;
        category?: ReportCategory;
      }
    ) => {
      if (!firebaseUser) throw new Error('Admin sign in required.');
      const targetReport = reports.find((r) => r.reportId === reportId);
      const ref = doc(db, 'reports', reportId);

      // Ensure sample reports aren't directly updated if not yet in Firestore
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        throw new Error('This sample baseline report is not stored in Firestore yet. Click "Seed Pune Dataset" in Admin to persist sample records first.');
      }

      const payload: Record<string, unknown> = {
        status: updates.status,
        verified: updates.verified,
        isPublic: updates.isPublic,
        assignedTo: updates.assignedTo.slice(0, 120),
        adminNotes: updates.adminNotes.slice(0, 500),
        updatedAt: serverTimestamp(),
      };
      if (updates.category) payload.category = updates.category;
      if (updates.status === 'Resolved') {
        payload.resolvedAt = serverTimestamp();
      } else {
        payload.resolvedAt = null;
      }

      try {
        await updateDoc(ref, payload);

        if (targetReport && targetReport.userId && targetReport.userId !== 'sample_citizen_1') {
          const notifId = `notif_${reportId}_${Date.now()}`;
          await setDoc(doc(db, 'notifications', notifId), {
            notificationId: notifId,
            userId: targetReport.userId,
            type: 'report_update',
            title: `Report #${reportId} → ${updates.status}`,
            message: `Municipal team updated your ${targetReport.area} report to "${updates.status}"${updates.assignedTo ? ` (${updates.assignedTo})` : ''}.`,
            relatedId: reportId,
            status: 'unread',
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
      }
    },
    [firebaseUser, reports]
  );

  // Organizer / Admin: Create Event with Crowd Prediction
  const createEvent = useCallback(
    async (input: EventInput): Promise<string> => {
      if (!firebaseUser) throw new Error('Sign in required.');
      const eventId = `ev_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`;
      const prediction = predictEventCrowd({
        category: input.category,
        area: input.area,
        date: input.date,
        time: input.time,
        entryFee: input.entryFee,
      });

      const payload = {
        eventId,
        organizerId: firebaseUser.uid,
        organizerName: (userProfile?.name || firebaseUser.displayName || 'Pune Organizer').slice(0, 100),
        name: input.name.trim().slice(0, 140),
        category: input.category,
        description: input.description.trim().slice(0, 1000),
        location: input.location.trim().slice(0, 160),
        area: input.area.slice(0, 80),
        latitude: input.latitude,
        longitude: input.longitude,
        date: input.date,
        time: input.time,
        entryFee: (input.entryFee || 'Free').slice(0, 40),
        expectedCrowd: prediction.expectedCrowd,
        crowdScore: prediction.score,
        venueTraffic: prediction.venueTraffic,
        isPublished: true,
        dataSource: 'user' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'events', eventId), payload);
        return eventId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `events/${eventId}`);
      }
    },
    [firebaseUser, userProfile]
  );

  const updateEvent = useCallback(
    async (eventId: string, input: EventInput) => {
      if (!firebaseUser) throw new Error('Sign in required.');
      const prediction = predictEventCrowd({
        category: input.category,
        area: input.area,
        date: input.date,
        time: input.time,
        entryFee: input.entryFee,
      });
      try {
        await updateDoc(doc(db, 'events', eventId), {
          name: input.name.trim().slice(0, 140),
          category: input.category,
          description: input.description.trim().slice(0, 1000),
          location: input.location.trim().slice(0, 160),
          area: input.area.slice(0, 80),
          latitude: input.latitude,
          longitude: input.longitude,
          date: input.date,
          time: input.time,
          entryFee: (input.entryFee || 'Free').slice(0, 40),
          expectedCrowd: prediction.expectedCrowd,
          crowdScore: prediction.score,
          venueTraffic: prediction.venueTraffic,
          isPublished: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `events/${eventId}`);
      }
    },
    [firebaseUser]
  );

  const deleteEvent = useCallback(async (eventId: string) => {
    try {
      await deleteDoc(doc(db, 'events', eventId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `events/${eventId}`);
    }
  }, []);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notificationId), { status: 'read' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => n.status === 'unread');
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const n of unread) {
        batch.update(doc(db, 'notifications', n.notificationId), { status: 'read' });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications (batch)');
    }
  }, [notifications]);

  const updateUserRoleAdmin = useCallback(
    async (targetUserId: string, newRole: UserRole, targetEmail: string) => {
      if (!firebaseUser) throw new Error('Admin sign in required.');
      try {
        await updateDoc(doc(db, 'users', targetUserId), {
          role: newRole,
          updatedAt: serverTimestamp(),
        });
        if (newRole === 'admin') {
          await setDoc(doc(db, 'admins', targetUserId), {
            userId: targetUserId,
            email: targetEmail,
            grantedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
      }
    },
    [firebaseUser]
  );

  const createAlertAdmin = useCallback(
    async (input: { title: string; message: string; severity: 'Info' | 'Advisory' | 'Severe'; area: string }) => {
      if (!firebaseUser) throw new Error('Admin sign in required.');
      const alertId = `al_${Date.now()}`;
      try {
        await setDoc(doc(db, 'alerts', alertId), {
          alertId,
          city: 'Pune',
          title: input.title.trim().slice(0, 140),
          message: input.message.trim().slice(0, 500),
          severity: input.severity,
          area: input.area.slice(0, 80),
          active: true,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `alerts/${alertId}`);
      }
    },
    [firebaseUser]
  );

  const toggleAlertAdmin = useCallback(async (alertId: string, active: boolean) => {
    try {
      await updateDoc(doc(db, 'alerts', alertId), { active });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `alerts/${alertId}`);
    }
  }, []);

  const addPlaceAdmin = useCallback(
    async (input: {
      name: string;
      category: NearbyPlace['category'];
      area: string;
      address: string;
      latitude: number;
      longitude: number;
      rating: number;
    }) => {
      const placeId = `pl_${Date.now()}`;
      try {
        await setDoc(doc(db, 'places', placeId), {
          placeId,
          city: 'Pune',
          name: input.name.trim().slice(0, 140),
          category: input.category,
          area: input.area.slice(0, 80),
          address: input.address.trim().slice(0, 200),
          latitude: input.latitude,
          longitude: input.longitude,
          rating: Math.min(5, Math.max(0, input.rating)),
          dataSource: 'admin-curated',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `places/${placeId}`);
      }
    },
    []
  );

  // Admin-only one-click seeding of the Pune Sample Dataset into Firestore
  const seedSampleDataToFirestore = useCallback(async () => {
    if (!firebaseUser || !isActualAdmin) {
      throw new Error('Only administrators can seed the Pune dataset into Firestore.');
    }
    setSeedingInProgress(true);
    try {
      const batch = writeBatch(db);
      const existingReports = await getDocs(collection(db, 'reports'));
      const existingIds = new Set(existingReports.docs.map((d) => d.id));

      for (const r of SAMPLE_PUNE_REPORTS) {
        if (!existingIds.has(r.reportId)) {
          batch.set(doc(db, 'reports', r.reportId), {
            reportId: r.reportId,
            userId: firebaseUser.uid,
            reporterName: r.reporterName,
            category: r.category,
            description: r.description,
            imageUrl: '',
            latitude: r.latitude,
            longitude: r.longitude,
            area: r.area,
            address: r.address,
            status: r.status,
            verified: r.verified,
            isPublic: r.isPublic,
            assignedTo: r.assignedTo,
            adminNotes: r.adminNotes,
            aiPredictedCategory: r.aiPredictedCategory,
            aiConfidence: r.aiConfidence,
            aiModel: r.aiModel,
            aiConfirmedByUser: r.aiConfirmedByUser,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            ...(r.status === 'Resolved' ? { resolvedAt: serverTimestamp() } : {}),
          });
        }
      }

      for (const ev of SAMPLE_PUNE_EVENTS) {
        batch.set(doc(db, 'events', ev.eventId), {
          eventId: ev.eventId,
          organizerId: firebaseUser.uid,
          organizerName: ev.organizerName,
          name: ev.name,
          category: ev.category,
          description: ev.description,
          location: ev.location,
          area: ev.area,
          latitude: ev.latitude,
          longitude: ev.longitude,
          date: ev.date,
          time: ev.time,
          entryFee: ev.entryFee,
          expectedCrowd: ev.expectedCrowd,
          crowdScore: ev.crowdScore,
          venueTraffic: ev.venueTraffic,
          isPublished: true,
          dataSource: 'sample',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const tr of SAMPLE_PUNE_TRAFFIC) {
        batch.set(doc(db, 'traffic', tr.trafficId), {
          trafficId: tr.trafficId,
          city: 'Pune',
          corridor: tr.corridor,
          area: tr.area,
          latitude: tr.latitude,
          longitude: tr.longitude,
          trafficLevel: tr.trafficLevel,
          reason: tr.reason,
          expectedDuration: tr.expectedDuration,
          alternativeRoute: tr.alternativeRoute,
          peakHours: tr.peakHours,
          predictedNextHour: tr.predictedNextHour,
          dataSource: 'sample-pune-traffic',
          updatedAt: serverTimestamp(),
        });
      }

      for (const pl of SAMPLE_PUNE_PLACES) {
        batch.set(doc(db, 'places', pl.placeId), {
          placeId: pl.placeId,
          city: 'Pune',
          name: pl.name,
          category: pl.category,
          area: pl.area,
          address: pl.address,
          latitude: pl.latitude,
          longitude: pl.longitude,
          rating: pl.rating ?? 4.2,
          dataSource: 'sample-pune',
          createdAt: serverTimestamp(),
        });
      }

      for (const al of SAMPLE_PUNE_ALERTS) {
        batch.set(doc(db, 'alerts', al.alertId), {
          alertId: al.alertId,
          city: 'Pune',
          title: al.title,
          message: al.message,
          severity: al.severity,
          area: al.area,
          active: true,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch-seed');
    } finally {
      setSeedingInProgress(false);
    }
  }, [firebaseUser, isActualAdmin]);

  const value: CityPulseContextValue = {
    authReady,
    firebaseUser,
    userProfile,
    effectiveRole,
    previewRoleOverride,
    setPreviewRoleOverride,
    selectedArea,
    setSelectedArea,
    activeView,
    setActiveView,
    authModalOpen,
    setAuthModalOpen,
    reports,
    myReports,
    events,
    traffic,
    places,
    alerts,
    notifications,
    predictions,
    allUsers,
    weather,
    weatherLoading,
    dailySummary,
    cityScore,
    hotspots,
    usingSampleFallback,
    lastUpdatedAt,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    logout,
    refreshWeather,
    updateUserProfilePrefs,
    submitReport,
    updateReportAdmin,
    createEvent,
    updateEvent,
    deleteEvent,
    markNotificationRead,
    markAllNotificationsRead,
    updateUserRoleAdmin,
    createAlertAdmin,
    toggleAlertAdmin,
    addPlaceAdmin,
    seedSampleDataToFirestore,
    seedingInProgress,
  };

  return <CityPulseContext.Provider value={value}>{children}</CityPulseContext.Provider>;
}

export function useCityPulse(): CityPulseContextValue {
  const ctx = useContext(CityPulseContext);
  if (!ctx) throw new Error('useCityPulse must be used within CityPulseProvider');
  return ctx;
}
