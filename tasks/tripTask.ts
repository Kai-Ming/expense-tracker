// tasks/tripTask.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { getApp, getApps, initializeApp } from "firebase/app";
import {
  addDoc,
  collection,
  getFirestore,
  serverTimestamp,
} from "firebase/firestore";
import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import { Platform } from "react-native";
import "../firebaseConfig";

export const LOCATION_TRACKING_TASK = "background-location-task";
const TRIP_STATE_KEY = "@trip_state";

const MIN_APPEND_DELTA_KM = 0.005;
const MIN_DISTANCE_DELTA_KM = 0.002;
const MAX_ROUTE_POINTS = 2000;
const GAP_KM = 0.3; // FIX 1: a jump bigger than this means we missed points
const MAX_ACCURACY_M = 30; // ignore GPS fixes worse than this

// ---- Persistent trip state shape ----
type TripState = {
  userId: string;
  fromAddress: string;
  toAddress: string;
  destination: { lat: number; lng: number } | null;
  origin: { lat: number; lng: number } | null;
  lastCoords: { lat: number; lng: number } | null;
  totalDistance: number;
  routeCoords: { latitude: number; longitude: number }[];
  fromTime: string | null;
  remark: string;
  toHome: boolean;
  officeCoords: { lat: number; lng: number } | null;
  arrivalDistance: number;
  mileageRate: number;
  mileageRateOutstation: number;
  outstationDistance: number;
  submitted: boolean;
};

console.log("[tripTask] MODULE LOADED");

if (!getApps().length) {
  initializeApp({
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  });
}

export async function getTripState(): Promise<TripState | null> {
  const raw = await AsyncStorage.getItem(TRIP_STATE_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function setTripState(state: TripState | null) {
  if (state === null) await AsyncStorage.removeItem(TRIP_STATE_KEY);
  else await AsyncStorage.setItem(TRIP_STATE_KEY, JSON.stringify(state));
}

export async function patchTripState(patch: Partial<TripState>) {
  const cur = (await getTripState()) ?? ({} as TripState);
  await setTripState({ ...cur, ...patch });
}

// ---- Notification setup ----
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

Notifications.requestPermissionsAsync().catch(() => {});

if (Platform.OS === "android") {
  Notifications.setNotificationChannelAsync("default", {
    name: "default",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
  }).catch(() => {});
}

// ---- Haversine ----
function haversine(
  p1: { lat: number; lng: number },
  p2: { lat: number; lng: number },
) {
  const R = 6371;
  const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
  const dLon = ((p2.lng - p1.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((p1.lat * Math.PI) / 180) *
      Math.cos((p2.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ---- Road distance via Google Routes API ----
async function fetchRoadDistance(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
) {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  const res = await fetch(
    "https://routes.googleapis.com/directions/v2:computeRoutes",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key ?? "",
        "X-Goog-FieldMask": "routes.distanceMeters",
        // If your key is restricted to Android/iOS apps, also send:
        // "X-Android-Package": "com.your.app",
        // "X-Android-Cert": "<SHA-1 fingerprint, no colons>",
        // "X-Ios-Bundle-Identifier": "com.your.app",
      },
      body: JSON.stringify({
        origin: {
          location: { latLng: { latitude: origin.lat, longitude: origin.lng } },
        },
        destination: {
          location: { latLng: { latitude: dest.lat, longitude: dest.lng } },
        },
        travelMode: "DRIVE",
      }),
    },
  );

  // FIX 3: fail loudly instead of silently returning 0 km
  if (!res.ok) {
    throw new Error(`Routes API ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const meters = data.routes?.[0]?.distanceMeters;
  if (!meters) throw new Error("Routes API returned no route");
  return meters / 1000;
}

// ---- Reverse geocode ----
async function reverseGeocode(lat: number, lng: number) {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  try {
    const r = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${key}`,
    );
    const d = await r.json();
    if (d.status === "OK" && d.results?.length) {
      return d.results[0].formatted_address
        .replace(/\b\d{5}\b,?\s*/g, "")
        .trim();
    }
  } catch {}
  const geo = await Location.reverseGeocodeAsync({
    latitude: lat,
    longitude: lng,
  });
  if (geo.length) {
    const g = geo[0];
    return [g.name, g.street, g.city].filter(Boolean).join(", ");
  }
  return "Address not found";
}

// ---- Static map upload ----
function buildStaticMapUrl(coords: { latitude: number; longitude: number }[]) {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!coords.length || !key) return null;
  const MAX = 50;
  const sampled =
    coords.length <= MAX
      ? coords
      : coords.filter(
          (_, i) =>
            i === 0 ||
            i === coords.length - 1 ||
            i % Math.floor(coords.length / MAX) === 0,
        );
  const path = sampled.map((c) => `${c.latitude},${c.longitude}`).join("|");
  const s = coords[0];
  const e = coords[coords.length - 1];
  return (
    `https://maps.googleapis.com/maps/api/staticmap?size=600x300&scale=2&maptype=roadmap` +
    `&path=color:0x2196F3ff|weight:5|${path}` +
    `&markers=color:green|label:A|${s.latitude},${s.longitude}` +
    `&markers=color:red|label:B|${e.latitude},${e.longitude}` +
    `&key=${key}`
  );
}

async function uploadRouteImage(
  coords: { latitude: number; longitude: number }[],
) {
  const url = buildStaticMapUrl(coords);
  if (!url) return "";
  try {
    const blob = await (await fetch(url)).blob();
    const storage = getStorage(getApp());
    const r = ref(storage, `route-images/${Date.now()}.jpg`);
    const up = await uploadBytes(r, blob);
    return await getDownloadURL(up.ref);
  } catch (e) {
    console.error("route image upload failed", e);
    return "";
  }
}

// ---- Notification helper ----
async function safeNotify(title: string, body: string) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true },
      trigger: null,
    });
  } catch (e) {
    console.error("notification failed:", e);
  }
}

// ---- The submission ----
async function submitTrip(
  state: TripState,
  finalCoords: { lat: number; lng: number },
) {
  const db = getFirestore(getApp());

  let finalDistance = state.totalDistance || 0;
  let finalToAddress = state.toAddress;
  let finalToll = 0;

  // FIX 2: a driven path can't be shorter than the straight line.
  // If the GPS total is suspiciously close to (or below) it, points were
  // missed, so use Google's road distance instead.
  if (state.origin) {
    const straight = haversine(state.origin, finalCoords);
    /* if (finalDistance < straight * 1.15) {
      try {
        const road = await fetchRoadDistance(state.origin, finalCoords);
        if (road > finalDistance) finalDistance = road;
        finalDistance = road;
      } catch (e) {
        console.error("[tripTask] sanity-check road distance failed", e);
      }
    } */
    try {
      const road = await fetchRoadDistance(state.origin, finalCoords);
      /* if (road > finalDistance) finalDistance = road; */
      finalDistance = road;
    } catch (e) {
      console.error("[tripTask] sanity-check road distance failed", e);
    }
  }

  if (state.toHome && state.origin && state.officeCoords) {
    try {
      const [toCurrent, toOffice] = await Promise.all([
        fetchRoadDistance(state.origin, finalCoords),
        fetchRoadDistance(state.origin, state.officeCoords),
      ]);
      if (toOffice < toCurrent) {
        finalDistance = toOffice;
        finalToAddress = await reverseGeocode(
          state.officeCoords.lat,
          state.officeCoords.lng,
        );
      } else {
        finalDistance = toCurrent;
      }
    } catch (e) {
      console.error("[tripTask] toHome road distance failed", e);
    }
  }

  const rate =
    finalDistance > state.outstationDistance
      ? state.mileageRateOutstation
      : state.mileageRate;

  const mileage = finalDistance * rate;
  const total = mileage + finalToll;

  const routeImageUrl = await uploadRouteImage(state.routeCoords);

  await addDoc(collection(db, "trips"), {
    user_id: state.userId,
    from_address: state.fromAddress,
    to_address: finalToAddress,
    distance: parseFloat(finalDistance.toFixed(2)),
    toll: parseFloat(finalToll.toFixed(2)),
    mileage: parseFloat(mileage.toFixed(2)),
    total: parseFloat(total.toFixed(2)),
    remark: state.remark,
    from_time: state.fromTime ? new Date(state.fromTime) : null,
    to_time: new Date(),
    to_home: state.toHome,
    route_image_url: routeImageUrl,
    date: new Date().toISOString().split("T")[0],
    platform: 1,
    created_at: serverTimestamp(),
  });

  await safeNotify(
    "Trip Saved ✅",
    `${finalDistance.toFixed(2)} km • RM ${total.toFixed(2)} total`,
  );
}

// In-process mutex (see earlier notes on its scope).
let isSubmitting = false;

// ---- The handler (was the body of defineTask) ----
async function handleLocations({ data, error }: any) {
  console.log("[tripTask] FIRED", {
    error: error?.message,
    locations: data?.locations?.length ?? 0,
    timestamps: (data?.locations ?? []).map((l: any) => l.timestamp),
  });
  if (error) {
    console.error("Background task error:", error);
    return;
  }
  const locations = data?.locations ?? [];
  if (!locations.length) return;

  const state = await getTripState();
  if (!state || state.submitted) return;
  if (typeof state.totalDistance !== "number") state.totalDistance = 0;
  if (!Array.isArray(state.routeCoords)) state.routeCoords = [];

  for (const loc of locations) {
    if ((loc.coords.accuracy ?? 999) > MAX_ACCURACY_M) continue;

    const curr = { lat: loc.coords.latitude, lng: loc.coords.longitude };

    // FIX 1: accumulate distance; fill big gaps with road distance.
    // lastCoords only moves when a segment is counted.
    if (!state.lastCoords) {
      state.lastCoords = curr;
    } else {
      const delta = haversine(state.lastCoords, curr);
      if (delta >= MIN_DISTANCE_DELTA_KM) {
        if (delta > GAP_KM) {
          const road = await fetchRoadDistance(state.lastCoords, curr).catch(
            () => 0,
          );
          state.totalDistance += road > delta ? road : delta;
        } else {
          state.totalDistance += delta;
        }
        state.lastCoords = curr;
      }
    }

    // Route points for the map image (single push; duplicate block removed)
    const last = state.routeCoords[state.routeCoords.length - 1];
    const movedEnough =
      !last ||
      haversine({ lat: last.latitude, lng: last.longitude }, curr) >=
        MIN_APPEND_DELTA_KM;

    if (movedEnough) {
      if (state.routeCoords.length >= MAX_ROUTE_POINTS) {
        state.routeCoords = state.routeCoords.filter((_, i) => i % 2 === 0);
      }
      state.routeCoords.push({ latitude: curr.lat, longitude: curr.lng });
    }

    // Arrival check
    if (state.destination) {
      const d = haversine(curr, state.destination);
      if (d <= state.arrivalDistance) {
        if (isSubmitting) return;
        isSubmitting = true;

        try {
          state.submitted = true;
          await setTripState(state);

          await submitTrip(state, curr);

          await setTripState(null);
          await Location.stopLocationUpdatesAsync(LOCATION_TRACKING_TASK);
          return;
        } catch (e) {
          console.error("background submit failed", e);
          state.submitted = false;
          await setTripState(state);
          await safeNotify(
            "Trip Auto-Submit Failed",
            "Will retry when you move again, or open the app to submit manually.",
          );
          return;
        } finally {
          isSubmitting = false;
        }
      }
    }
  }

  // Persist progress for the next invocation
  await setTripState(state);
}

// FIX 4: serialise invocations so overlapping batches can't overwrite
// each other's distance (read → await → write races).
let queue: Promise<void> = Promise.resolve();

TaskManager.defineTask(LOCATION_TRACKING_TASK, (body: any) => {
  queue = queue
    .then(() => handleLocations(body))
    .catch((e) => console.error("[tripTask] handler error", e));
  return queue;
});
