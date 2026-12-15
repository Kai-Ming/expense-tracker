import PlacesInput from "@/components/PlacesInput";
import { Text, View } from "@/components/Themed";
import { Loader } from "@googlemaps/js-api-loader";
import * as Location from "expo-location";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
} from "react-native";
import { db, storage } from "../firebaseConfig";
import { useGoogleMapsDistance } from "./DistanceCalculator";
import FavouritesPicker, { Favourite } from "./FavouritesPicker";

interface Expense {
  id: string;
  distance: number;
  date?: string;
  trip_ids: string[];
  purpose: string;
  from_time?: string;
  to_time?: string;
  duration?: string;
  company: string;
  name: string;
  trip_report?: string;
  contact_number: string;
  email: string;
  customers: any[];
  parking: number;
  toll: number;
  mileage: number;
  expense: number;
  expense_purpose: string;
  vendor: string;
  cost: number;
  user_id: string;
  user_name?: string;
  business_card_url?: string;
  route_image_url?: string;
  receipt_urls?: string[];
  approval_status: number;
  type: number;
  created_at: any;
}

interface Customer {
  id?: string;
  _id?: string;
  name?: string;
  fullName?: string;
  customerName?: string;
  email?: string;
  emailId?: string;
  phone?: string;
  mobile?: string;
  contactNumber?: string;
  company?: string;
  companyName?: string;
  created_at?: any; // Added
  expense_type?: string; // Added
  [key: string]: any;
}

export default function MileageForm() {
  const [homeCoords, setHomeCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [distance, setDistance] = useState<string>("0.00");
  const [formPurpose, setFormPurpose] = useState<string>("");
  const [formDate, setFormDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [formCompany, setFormCompany] = useState<string>("");
  const [formName, setFormName] = useState<string>("");
  const [formContactNumber, setFormContactNumber] = useState<string>("");
  const [formEmail, setFormEmail] = useState<string>("");
  const [formFromTime, setFormFromTime] = useState<string>("");
  const [formToTime, setFormToTime] = useState<string>("");
  const [formParking, setFormParking] = useState<string>("0.00");
  const [formToll, setFormToll] = useState<string>("0.00");
  const [formOtherExpense, setFormOtherExpense] = useState<string>("0.00");
  const [formOtherExpenseType, setFormOtherExpenseType] = useState<string>("");
  const [formVendor, setFormVendor] = useState<string>("");
  const [formTripReport, setFormTripReport] = useState<string>("");
  const [formCustomers, setFormCustomers] = useState([
    { name: "", company: "", email: "", number: "", time: "", address: "" },
  ]);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [customerIndex, setCustomerIndex] = useState<number>(0);
  const [businessCardFiles, setBusinessCardFiles] = useState<File[]>([]);
  const [receiptFiles, setReceiptFiles] = useState<File[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState<string>("");
  const [mileageRate, setMileageRate] = useState<number>(0.8);
  const [mileageRateOutstation, setMileageRateOutstation] =
    useState<number>(0.7);
  const [mileageRateBike, setMileageRateBike] = useState<number>(0.35);
  const [outStationDistance, setOutstationDistance] = useState<number>(50);
  const [officeCoords, setOfficeCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [officeLocations, setOfficeLocations] = useState<
    | [
        {
          lat: number;
          lng: number;
        },
      ]
    | []
  >([]);
  const [formMileageRate, setFormMileageRate] = useState<number>(0.8);
  const [allUserTrips, setAllUserTrips] = useState<any[]>([]);
  const [tripsForSelectedDate, setTripsForSelectedDate] = useState<any[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [addedTrips, setAddedTrips] = useState<any[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const skipDateResetRef = useRef(false);

  const [showTripModal, setShowTripModal] = useState(false);
  const [fromAddress, setFromAddress] = useState<string>("");
  const [toAddress, setToAddress] = useState<string>("");
  const [formFromHome, setFormFromHome] = useState<boolean>(false);
  const [formGoingHome, setFormGoingHome] = useState<boolean>(false);
  const [formTripFromTime, setFormTripFromTime] = useState<Date | null>(null);
  const [formTripToTime, setFormTripToTime] = useState<Date | null>(null);
  const [formRemark, setFormRemark] = useState<string>("");
  const [formVehicle, setFormVehicle] = useState<string>("");
  const [originCoord, setOriginCoord] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [destCoord, setDestCoord] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [formFromDefault, setFormFromDefault] = useState<number>(0);
  const [formGoingDefault, setFormGoingDefault] = useState<number>(0);
  const [selectedFromIndex, setSelectedFromIndex] = useState<number>(0);
  const [selectedGoingIndex, setSelectedGoingIndex] = useState<number>(0);

  const [allMileage, setAllMileage] = useState<Expense[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);

  const [showFromFavModal, setShowFromFavModal] = useState(false);
  const [showToFavModal, setShowToFavModal] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [editingMileage, setEditingMileage] = useState(false);
  const [editMileageId, setEditMileageId] = useState<string>("");

  const { calculateDistance, getRouteImageUrl, sdkLoaded } =
    useGoogleMapsDistance();

  const locations = [
    { lat: 3.0409332, lng: 101.5453218 },
    {
      lat: 5.333704064834522,
      lng: 100.29405526266623,
    },
  ];

  const { width: screenWidth } = useWindowDimensions();
  const maxWidth = Math.min(screenWidth * 0.9, 1200);

  const noAddress = [
    "Eydo0UoXD1fyyI7hr5pL8oCMhQ22",
    "fh5YgOEdhmPcs0isuS505MwnB0K3",
    "7vFkURLn0XXfgVuGgjS4qrQGC722",
  ];

  // Fetch all user trips
  useEffect(() => {
    if (!userId) return;
    const q = query(
      collection(db, "trips"),
      where("user_id", "==", userId),
      orderBy("created_at", "desc"),
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const trips = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setAllUserTrips(trips);
    });
    return () => unsubscribe();
  }, [userId]);

  // Effect 1: Filter trips when allUserTrips or formDate changes (without resetting addedTrips)
  useEffect(() => {
    const selectedDateStr = formDate;
    const filtered = allUserTrips.filter((trip) => {
      if (!trip.created_at) return false;
      const tripDate = trip.created_at.toDate
        ? trip.created_at.toDate()
        : new Date(trip.created_at);
      const tripDateStr = tripDate.toISOString().split("T")[0];
      return tripDateStr === selectedDateStr;
    });
    setTripsForSelectedDate(filtered);
    setSelectedTripId("");
    // Do NOT reset addedTrips here
  }, [allUserTrips, formDate]);

  // Effect 2: When date changes, clear the added trips list (since they belong to a different day)
  useEffect(() => {
    if (skipDateResetRef.current) {
      skipDateResetRef.current = false;
      return;
    }
    setAddedTrips([]);
    setDistance("0.00");
  }, [formDate]);

  // Total distance from added trips
  useEffect(() => {
    const totalDist = addedTrips.reduce(
      (sum, trip) => sum + (parseFloat(trip.distance) || 0),
      0,
    );
    setDistance(totalDist.toFixed(2));
  }, [addedTrips]);

  useEffect(() => {
    if (mileageRate !== undefined) setFormMileageRate(mileageRate);
  }, [mileageRate]);

  useEffect(() => {
    const configId = process.env.EXPO_PUBLIC_FIREBASE_CONFIG_ID;
    if (!configId) return;
    const unsubscribe = onSnapshot(doc(db, "config", configId), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.mileage_rate) setMileageRate(data.mileage_rate);
        if (data.mileage_rate_bike) setMileageRateBike(data.mileage_rate_bike);
        if (data.mileage_rate_outstation)
          setMileageRateOutstation(data.mileage_rate_oustation);
        if (data.outstation_distance)
          setOutstationDistance(data.outstation_distance);
        /* if (data.office_coordinates) {
          setOfficeCoords({
            lat: data.office_coordinates.latitude,
            lng: data.office_coordinates.longitude,
          });
        } */
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const auth = getAuth();
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUserId(user.uid);
        try {
          const userDocRef = doc(db, "users", user.uid);
          const userDoc = await getDoc(userDocRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            const displayName =
              userData.name || userData.username || user.displayName || "User";
            setUsername(displayName);
            const homeCoord = userData.home_coordinates;

            if (homeCoord) {
              setHomeCoords({
                lat: homeCoord.latitude,
                lng: homeCoord.longitude,
              });
            }

            const officeLocation = userData.office;

            if (officeLocation === 0) {
              setOfficeCoords(locations[0]);
            } else {
              setOfficeCoords(locations[1]);
            }
          } else {
            setUsername(user.displayName || "User");
          }
        } catch (error) {
          console.error("Error fetching user doc:", error);
          setUsername("");
        }
      } else {
        setUserId("");
        setUsername("");
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;

    const q = query(
      collection(db, "expenses"),
      where("user_id", "==", userId),
      orderBy("created_at", "desc"),
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const expenseData: Expense[] = [];
      /* querySnapshot.forEach((doc) =>
            expensesData.push({ id: doc.id, ...doc.data() } as Expense),
          ); */
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.type === 1) {
          expenseData.push({
            id: doc.id,
            ...data,
          } as Expense);
        }
      });
      setAllMileage(expenseData);
    });

    return () => unsubscribe();
  }, [userId]);

  useEffect(() => {
    const { fromTime, toTime } = getOverallTimes();
    setFormFromTime(fromTime);
    setFormToTime(toTime);
  }, [addedTrips]);

  const handleAddTrip = (tripId?: string) => {
    console.log("Handle add trip");
    console.log(tripId);
    const idToAdd = tripId || selectedTripId;
    if (!idToAdd) {
      console.log(idToAdd);
      console.log("No Trip");
      return;
    }
    const tripToAdd = tripsForSelectedDate.find((t) => t.id === idToAdd);
    console.log(tripToAdd);
    if (tripToAdd && !addedTrips.some((t) => t.id === tripToAdd.id)) {
      console.log(tripToAdd);
      console.log("Adding trip");
      setAddedTrips((prev) => [...prev, tripToAdd]);
      setSelectedTripId("");
    } else if (tripToAdd) {
      alert("This trip has already been added.");
    }
  };

  useEffect(() => {
    if (formFromHome) {
      return;
    }
    if (!originCoord) {
      return;
    }
    if (!homeCoords) {
      return;
    }
    const dist = getHaversineDistance(originCoord, homeCoords);
    if (dist <= 1) {
      selectDefault(3, 0);
      alert("Address close to home, using home address");
    }
  }, [originCoord, homeCoords, formFromHome]);

  useEffect(() => {
    if (formGoingHome) {
      return;
    }
    if (!destCoord) {
      return;
    }
    if (!homeCoords) {
      return;
    }
    const dist = getHaversineDistance(destCoord, homeCoords);
    if (dist <= 1) {
      selectDefault(3, 1);
      alert("Address close to home, using home address");
    }
  }, [destCoord, homeCoords, formGoingHome]);

  const recentTrips = useMemo(() => {
    return [...allUserTrips]
      .sort((a, b) => {
        const aTime = a.created_at;
        const bTime = b.created_at;
        if (!aTime || !bTime) return 0;
        if (bTime.seconds !== aTime.seconds) {
          return bTime.seconds - aTime.seconds;
        }
        return bTime.nanoseconds - aTime.nanoseconds;
      })
      .slice(0, 5);
  }, [allUserTrips]);

  /* const allCustomers: Customer[] = extractAllCustomers({
    allMileage
  }); */

  const handleRemoveTrip = (tripId: string) => {
    setAddedTrips((prev) => prev.filter((t) => t.id !== tripId));
  };

  const getDistanceValue = () =>
    parseFloat(distance.replace(/[^0-9.]/g, "")) || 0;

  const getTotalMileage = () => {
    return addedTrips.reduce(
      (sum, trip) => sum + (parseFloat(trip.mileage) || 0),
      0,
    );
  };

  const calculateMileage = () => getTotalMileage().toFixed(2);

  const getTotalToll = () => {
    return addedTrips.reduce(
      (sum, trip) => sum + (parseFloat(trip.toll) || 0),
      0,
    );
  };

  const calculateToll = () => getTotalToll().toFixed(2);

  const calculateCost = () => {
    const travelCost = getTotalMileage();
    const parking = parseFloat(formParking) || 0;
    //const toll = getTotalToll();
    const toll = parseFloat(formToll);
    const expense = parseFloat(formOtherExpense) || 0;
    return (travelCost + parking + toll + expense).toFixed(2);
  };

  const toTimeString = (value: any): string | null => {
    if (!value) return null;
    // If it's a Firestore Timestamp (has toDate method)
    if (typeof value.toDate === "function") {
      const date = value.toDate();
      const hours = date.getHours().toString().padStart(2, "0");
      const minutes = date.getMinutes().toString().padStart(2, "0");
      return `${hours}:${minutes}`;
    }
    // If it's a string in HH:MM format
    if (typeof value === "string" && value.match(/^\d{2}:\d{2}$/)) {
      return value;
    }
    // If it's a Date object
    if (value instanceof Date) {
      const hours = value.getHours().toString().padStart(2, "0");
      const minutes = value.getMinutes().toString().padStart(2, "0");
      return `${hours}:${minutes}`;
    }
    return null;
  };

  const to12HourTime = (time24: string): string => {
    if (!time24) return "";
    const [hours, minutes] = time24.split(":").map(Number);
    const period = hours >= 12 ? "PM" : "AM";
    let hour12 = hours % 12;
    if (hour12 === 0) hour12 = 12;
    return `${hour12}:${minutes.toString().padStart(2, "0")} ${period}`;
  };
  const timeStringToDate = (timeString: string): Date | null => {
    if (!formDate || !timeString) return null;
    const [year, month, day] = formDate.split("-").map(Number);
    const [hours, minutes] = timeString.split(":").map(Number);
    return new Date(year, month - 1, day, hours, minutes, 0);
  };

  // Convert Date object to time string "HH:MM" for the input value
  const dateToTimeString = (date: Date | null): string => {
    if (!date) return "";
    const hours = date.getHours().toString().padStart(2, "0");
    const minutes = date.getMinutes().toString().padStart(2, "0");
    return `${hours}:${minutes}`;
  };

  const formatDisplayTime = (date: Date | null) => {
    if (!date) return "Select time";
    const time24 = toTimeString(date) ?? "";
    return to12HourTime(time24);
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return dateString.split("-").reverse().join("/");
  };

  const formatTripTime = (timestamp: any): string => {
    if (!timestamp) return "--:--";

    let date: Date;

    // 1. Check if it's a Firestore-style Timestamp object (your 2nd case)
    if (typeof timestamp.toDate === "function") {
      date = timestamp.toDate();
    }
    // 2. Check if it's an object with seconds/nanoseconds (raw Firestore data)
    else if (typeof timestamp.seconds === "number") {
      date = new Date(timestamp.seconds * 1000);
    }
    // 3. Handle Date objects or Date strings (your 1st case, e.g., "Mon Jun 22 2026...")
    else {
      date = new Date(timestamp);
    }

    // Fallback if the date turns out to be invalid
    if (isNaN(date.getTime())) {
      return "--:--";
    }

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const getOverallTimes = () => {
    if (addedTrips.length === 0) {
      return { fromTime: "", toTime: "" };
    }
    let minFromTime = "23:59";
    let maxToTime = "00:00";
    let hasValidTimes = false;

    for (const trip of addedTrips) {
      const fromStr = toTimeString(trip.from_time);
      const toStr = toTimeString(trip.to_time);

      if (fromStr) {
        if (fromStr < minFromTime) minFromTime = fromStr;
        hasValidTimes = true;
      }
      if (toStr) {
        if (toStr > maxToTime) maxToTime = toStr;
        hasValidTimes = true;
      }
    }

    if (!hasValidTimes) {
      return { fromTime: "", toTime: "" };
    }
    return { fromTime: minFromTime, toTime: maxToTime };
  };

  const calculateDuration = () => {
    const { fromTime, toTime } = getOverallTimes();
    if (!fromTime || !toTime) return "0h 0m";
    const [h1, m1] = fromTime.split(":").map(Number);
    const [h2, m2] = toTime.split(":").map(Number);
    let diff = h2 * 60 + m2 - (h1 * 60 + m1);
    if (diff < 0) diff += 1440;
    return `${Math.floor(diff / 60)}h ${diff % 60}m`;
  };

  const updateMileageRate = async () => {
    const configId = process.env.EXPO_PUBLIC_FIREBASE_CONFIG_ID;
    if (!configId) return;
    const docRef = doc(db, "config", configId);
    try {
      await updateDoc(docRef, { mileage_rate: formMileageRate });
      alert("Rate updated successfully!");
    } catch (error) {
      console.error(error);
    }
  };

  // Add a new empty customer row
  const addCustomerRow = () => {
    setFormCustomers([
      ...formCustomers,
      { name: "", company: "", email: "", number: "", time: "", address: "" },
    ]);
  };

  // Remove a specific row by index
  const removeCustomerRow = (index: number) => {
    if (formCustomers.length === 1) {
      // Keep at least one row, just reset it
      setFormCustomers([
        { name: "", company: "", email: "", number: "", time: "", address: "" },
      ]);
    } else {
      setFormCustomers(formCustomers.filter((_, i) => i !== index));
    }
  };

  // Update a specific field for a specific customer row
  const handleCustomerChange = (
    index: number,
    field: string,
    value: string,
  ) => {
    const updatedCustomers = [...formCustomers];
    updatedCustomers[index][field] = value;
    setFormCustomers(updatedCustomers);
  };

  /* const getRouteImageUrl = async (origin, destination) => {
    const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
    const directionsUrl = `https://maps.googleapis.com/maps/api/directions/json?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&key=${apiKey}`;

    const response = await fetch(directionsUrl);
    const data = await response.json();

    if (data.status !== "OK" || !data.routes[0]) {
      throw new Error("Failed to fetch route data");
    }

    const routePolyline = data.routes[0].overview_polyline.points;
    const staticMapUrl = `https://maps.googleapis.com/maps/api/staticmap?size=600x300&maptype=roadmap&path=enc:${routePolyline}&markers=color:green|label:S|${origin.lat},${origin.lng}&markers=color:red|label:E|${destination.lat},${destination.lng}&key=${apiKey}`;

    return staticMapUrl;
  }; */

  function getHaversineDistance(
    p1: { lat: number; lng: number },
    p2: { lat: number; lng: number },
  ) {
    const R = 6371;
    const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
    const dLon = ((p2.lng - p1.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((p1.lat * Math.PI) / 180) *
        Math.cos((p2.lat * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  const getAddressFromCoords = async (
    lat: number,
    lng: number,
  ): Promise<string> => {
    const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
      console.error("EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is undefined");
      const geo = await Location.reverseGeocodeAsync({
        latitude: lat,
        longitude: lng,
      });
      if (geo.length > 0) {
        const g = geo[0];
        return [g.name, g.street, g.city].filter(Boolean).join(", ");
      }
      return "Address not found";
    }

    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.status === "OK" && data.results.length > 0) {
        return data.results[0].formatted_address
          .replace(/\b\d{5}\b,?\s*/g, "")
          .trim();
      }

      // ── Fallback to native if Google fails ────────────────────────
      console.warn(
        "Google geocoding failed, falling back to native:",
        data.status,
      );
      const geo = await Location.reverseGeocodeAsync({
        latitude: lat,
        longitude: lng,
      });
      if (geo.length > 0) {
        const g = geo[0];
        return [g.name, g.street, g.city].filter(Boolean).join(", ");
      }

      return "Address not found";
    } catch (error) {
      console.error("Geocoding fetch error:", error);
      // ── Fallback to native on network error ───────────────────────
      try {
        const geo = await Location.reverseGeocodeAsync({
          latitude: lat,
          longitude: lng,
        });
        if (geo.length > 0) {
          const g = geo[0];
          return [g.name, g.street, g.city].filter(Boolean).join(", ");
        }
      } catch (nativeError) {
        console.error("Native geocoding also failed:", nativeError);
      }
      return "Address not found";
    }
  };

  const getDrivingDistance = async (
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number },
  ) => {
    try {
      const data = await calculateDistance(origin, destination);
      console.log(":Type of data");
      console.log(typeof data);
      return data || 0;
    } catch (error) {
      console.log(error);
      alert("Error calculating distance");
      return 0;
    }
  };

  const fetchTollCost = async (
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number },
  ) => {
    return 0;
  };

  const getDrivingDistanced = async (
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number },
  ): Promise<{ km: number; text: string; duration: string } | null> => {
    const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      console.error("Missing Google Maps API key");
      return null;
    }

    try {
      // 1. Initialize the Google Maps Loader
      const loader = new Loader({
        apiKey: apiKey,
        version: "weekly",
      });

      // 2. Load the Google Maps core
      await loader.load();

      // 3. Import the new 'routes' library dynamically
      const { RouteMatrix } = (await google.maps.importLibrary(
        "routes",
      )) as google.maps.RoutesLibrary;

      // 4. Construct the request body for computeRouteMatrix
      const request: google.maps.routes.ComputeRouteMatrixRequest = {
        origins: [
          {
            waypoint: {
              location: {
                latLng: { latitude: origin.lat, longitude: origin.lng },
              },
            },
          },
        ],
        destinations: [
          {
            waypoint: {
              location: {
                latLng: {
                  latitude: destination.lat,
                  longitude: destination.lng,
                },
              },
            },
          },
        ],
        travelMode: google.maps.routes.RouteTravelMode.DRIVING,
      };

      // 5. Execute the Route Matrix request
      const response = await RouteMatrix.computeRouteMatrix(request);

      // 6. Process the response array
      if (response && response.length > 0) {
        const element = response[0];

        // Check if the individual routing element was successful
        if (element.status?.code === 0 || !element.status) {
          const distanceMeters = element.distanceMeters ?? 0;
          const durationSeconds = parseInt(
            element.duration?.replace("s", "") ?? "0",
            10,
          );

          // Format duration nicely (e.g., "15 mins")
          const durationMinutes = Math.round(durationSeconds / 60);
          const durationText =
            durationMinutes >= 60
              ? `${Math.floor(durationMinutes / 60)} hours ${durationMinutes % 60} mins`
              : `${durationMinutes} mins`;

          return {
            km: distanceMeters / 1000,
            text: `${(distanceMeters / 1000).toFixed(1)} km`,
            duration: durationText,
          };
        } else {
          console.warn(
            "Route element failed with status:",
            element.status.message,
          );
        }
      }

      return null;
    } catch (error) {
      console.error("Error fetching distance via Routes SDK:", error);
      return null;
    }
  };

  const handleUpdateHome = async (home: boolean) => {
    setFormGoingHome(home);
    if (home) {
      if (homeCoords) {
        let homeAddress = await getAddressFromCoords(
          homeCoords.lat,
          homeCoords.lng,
        );
        setToAddress(homeAddress);
        setDestCoord(homeCoords);
      }
    } else {
      setToAddress("");
    }
  };

  const saveRouteImageToFirebase = async (origin, destination) => {
    try {
      // 1. Get the Google Static Map URL with the polyline
      const googleMapUrl = await getRouteImageUrl(origin, destination);

      // 2. Fetch the actual image data as a Blob (binary data)
      // NOTE: Ensure your Google Cloud Console allows your domain to fetch Static Map blobs
      const response = await fetch(googleMapUrl);
      const blob = (await response.json)
        ? await response.blob()
        : await response.blob();

      // 3. Initialize Firebase Storage and create a unique file path
      const storage = getStorage();
      const fileName = `route-images/trip_${Date.now()}.png`;
      const storageRef = ref(storage, fileName);

      // 4. Upload the raw blob to Firebase Storage
      const uploadResult = await uploadBytes(storageRef, blob, {
        contentType: "image/png",
      });

      // 5. Grab the secure Firebase download URL (No Google API keys inside this!)
      const firebaseDownloadUrl = await getDownloadURL(uploadResult.ref);

      return firebaseDownloadUrl;
    } catch (error) {
      console.error(
        "Failed to process and save route image to Firebase:",
        error,
      );
      throw error;
    }
  };

  const clearAddress = (direction: number) => {
    if (direction === 0) {
      setFromAddress("");
      setOriginCoord(null);
    } else if (direction === 1) {
      setToAddress("");
      setDestCoord(null);
    }
  };

  const selectDefault = async (index: number, direction: number) => {
    if (index === 0) {
      return;
    }

    /* if (officeLocation === 0) {
      setOfficeCoords({ lat: 3.0409332, lng: 101.5453218 });
    } else {
      setOfficeCoords({
        lat: 5.4144228421944005,
        lng: 100.31619126878057,
      });
    } */

    if (direction === 0) {
      setFormFromHome(false);
      if (selectedFromIndex === index) {
        setSelectedFromIndex(0);
        clearAddress(0);
      } else if (index === 1) {
        setSelectedFromIndex(index);
        const location = locations[0];
        let address = await getAddressFromCoords(location.lat, location.lng);
        setFromAddress(address);
        setOriginCoord(location);
      } else if (index === 2) {
        setSelectedFromIndex(index);
        const location = locations[1];
        let address = await getAddressFromCoords(location.lat, location.lng);

        setFromAddress(address);
        setOriginCoord(location);
      } else if (index === 3) {
        setFormFromHome(true);
        setSelectedFromIndex(index);
        const location = locations[1];
        let homeAddress = await getAddressFromCoords(
          homeCoords.lat,
          homeCoords.lng,
        );
        setFromAddress(homeAddress);
        setOriginCoord(homeCoords);
      }
    } else if (direction === 1) {
      setFormGoingHome(false);
      if (selectedGoingIndex === index) {
        setSelectedGoingIndex(0);
        clearAddress(1);
      } else if (index === 1) {
        setSelectedGoingIndex(index);
        const location = locations[0];
        let address = await getAddressFromCoords(location.lat, location.lng);
        setToAddress(address);
        setDestCoord(location);
      } else if (index === 2) {
        setSelectedGoingIndex(index);
        const location = locations[1];
        let address = await getAddressFromCoords(location.lat, location.lng);

        setToAddress(address);
        setDestCoord(location);
      } else if (index === 3) {
        setFormGoingHome(true);
        setSelectedGoingIndex(index);
        let homeAddress = await getAddressFromCoords(
          homeCoords.lat,
          homeCoords.lng,
        );
        setToAddress(homeAddress);
        setDestCoord(homeCoords);
      }
    }
  };

  const saveTrip = async () => {
    if (!fromAddress.trim() || !toAddress.trim()) {
      alert("Please fill in both 'From' and 'To' addresses.");
      return;
    }
    if (!originCoord || !destCoord) {
      alert("Please select valid locations from the suggestions.");
      return;
    }
    if (!formRemark.trim()) {
      alert("Please fill in a remark.");
      return;
    }
    if (!formTripFromTime || !formTripToTime) {
      alert("Please fill in both 'Departure' and 'Arrival' times.");
      return;
    }
    if (!formVehicle) {
      alert("Please select a vehicle type.");
      return;
    }
    if (!userId) {
      alert("You must be logged in.");
      return;
    }

    setIsSaving(true);

    try {
      let subFromAddress = fromAddress;
      let subToAddress = toAddress;
      const distanceResult = await getDrivingDistance(originCoord, destCoord);
      let subDistance = 0;
      if (distanceResult) {
        subDistance = parseFloat(distanceResult.toFixed(2));
      }
      let subToll = await fetchTollCost(originCoord, destCoord);
      if (formGoingHome) {
        const distToCurrent = await getDrivingDistance(originCoord, destCoord);
        const distToOffice = await getDrivingDistance(
          originCoord,
          officeCoords || { lat: 0, lng: 0 },
        );
        console.log(distToOffice);
        console.log(distToCurrent);

        if (distToOffice > distToCurrent) {
          console.log(`Route Comparison: Using Current.`);
        } else {
          console.log(`Route Comparison: Using Office.`);
          const distanceValue = await distToOffice;
          if (distanceValue !== undefined) {
            console.log("updating subdistance");
            console.log(distanceValue);
            console.log(distanceValue.toFixed(2));
            subDistance = parseFloat(distanceValue.toFixed(2));
            console.log("subdistance");
            console.log(subDistance);
          }
          subToll = await fetchTollCost(
            originCoord,
            officeCoords || { lat: 0, lng: 0 },
          );
          if (officeCoords) {
            subToAddress = await getAddressFromCoords(
              officeCoords.lat,
              officeCoords.lng,
            );
            /* if (currentLocation) {
              finalToll = await fetchTollCost(currentLocation, officeCoords);
            } */
          }

          console.log(subToAddress);
        }
      } else if (formFromHome) {
        const distToCurrent = await getDrivingDistance(originCoord, destCoord);
        const distToOffice = await getDrivingDistance(
          officeCoords || { lat: 0, lng: 0 },
          destCoord,
        );
        console.log(distToOffice);
        console.log(distToCurrent);

        if (distToOffice > distToCurrent) {
          console.log(`Route Comparison: Using Current.`);
        } else {
          console.log(`Route Comparison: Using Office.`);
          const distanceValue = await distToOffice;
          if (distanceValue !== undefined) {
            console.log("updating subdistance");
            console.log(distanceValue);
            console.log(distanceValue.toFixed(2));
            subDistance = parseFloat(distanceValue.toFixed(2));
            console.log("subdistance");
            console.log(subDistance);
          }
          subToll = await fetchTollCost(
            originCoord,
            officeCoords || { lat: 0, lng: 0 },
          );
          if (officeCoords) {
            subFromAddress = await getAddressFromCoords(
              officeCoords.lat,
              officeCoords.lng,
            );
            /* if (currentLocation) {
              finalToll = await fetchTollCost(currentLocation, officeCoords);
            } */
          }

          console.log(subToAddress);
        }
      }
      //const distanceData = getDrivingDistance(originCoord, destCoord);
      if (!subDistance) {
        console.log("from", originCoord, "to", destCoord);
        console.log("from", fromAddress, "to", toAddress);
        alert("Could not calculate driving distance. Please try again.");
        return;
      }

      let routeImageUrl = "";
      try {
        routeImageUrl = await saveRouteImageToFirebase(originCoord, destCoord);
      } catch (imageError) {
        console.error("Error generating route image:", imageError);
      }

      let mileageRateTemp = mileageRate;

      if (formVehicle === "Motorbike") {
        mileageRateTemp = mileageRateBike;
      } else if (subDistance > outStationDistance) {
        mileageRateTemp = mileageRateOutstation;
      }

      let mileage = (subDistance ?? 0) * mileageRateTemp;

      console.log("distance");
      console.log(subDistance);
      console.log(subToAddress);
      console.log(mileage);
      console.log(mileageRateTemp);

      const tripToSave = {
        user_id: userId,
        from_address: subFromAddress,
        to_address: subToAddress,
        distance: parseFloat(subDistance.toFixed(2)),
        mileage: parseFloat(mileage.toFixed(2)),
        toll: parseFloat(subToll.toFixed(2)),
        total: (mileage + subToll).toFixed(2),
        vehicle: formVehicle,
        remark: formRemark.trim() || "",
        from_time: formTripFromTime,
        to_time: formTripToTime,
        from_home: formFromHome,
        to_home: formGoingHome,
        route_image_url: routeImageUrl,
        date: formDate,
        platform: 2,
        created_at: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, "trips"), tripToSave);
      console.log("Trip saved with ID:", docRef.id);
      console.log(tripToSave);

      const newTrip = {
        id: docRef.id,
        ...tripToSave,
        created_at: new Date(),
      };

      console.log("new trip");
      console.log(newTrip);

      // Add to addedTrips directly
      setAddedTrips((prev) => [...prev, newTrip]);

      // Reset the trip form and close modal
      resetTripForm();
      setShowTripModal(false);
    } catch (error) {
      console.error("Save error:", error);
      console.log(error);
      alert("Failed to save trip.");
    } finally {
      setIsSaving(false);
    }
  };

  const resetTripForm = () => {
    setFromAddress("");
    setToAddress("");
    setFormRemark("");
    setFormTripFromTime(null);
    setFormTripToTime(null);
    setFormFromHome(false);
    setFormGoingHome(false);
    setOriginCoord(null);
    setDestCoord(null);
    setSelectedFromIndex(0);
    setSelectedGoingIndex(0);
    setFormVehicle("");
  };

  const saveTravel = async () => {
    console.log("saveTravelToFirestore");
    resetTravelForm();
  };

  const resetTravelForm = () => {
    console.log("resetTravelForm");
  };

  const handleSubmit = async () => {
    const dist = getDistanceValue();

    const otherExpenseValidation = !(
      (parseFloat(formOtherExpense) !== 0 &&
        formOtherExpenseType &&
        formVendor) ||
      (!parseFloat(formOtherExpense) && !formOtherExpenseType && !formVendor)
    );

    if (parseFloat(formOtherExpense) === 0) {
      setFormOtherExpenseType("");
    }

    const otherExpensePurpose =
      parseFloat(formOtherExpense) === 0 ? "" : formOtherExpenseType;

    const isAddressRequired =
      !noAddress.includes(userId || "") && addedTrips.length != 0;

    const isCustomersFormValid =
      formCustomers.every(
        (customer) =>
          customer.name.trim() !== "" &&
          customer.company.trim() !== "" &&
          customer.email.trim() !== "" &&
          customer.number.trim() !== "" &&
          customer.time.trim() !== "",
      ) &&
      (isAddressRequired
        ? formCustomers.some(
            (customer) => customer.address && customer.address.trim() !== "",
          )
        : true);

    if (
      !formPurpose.trim() ||
      !formDate ||
      !formTripReport ||
      !isCustomersFormValid ||
      otherExpenseValidation
    ) {
      // Individual validation checks
      if (!formPurpose.trim()) {
        alert("Please select a Purpose.");
        console.log("Purpose is missing");
      } else if (!formDate) {
        alert("Please select a Date.");
        console.log("Date is missing");
      } else if (!formTripReport) {
        alert("Please enter Trip Report.");
        console.log("Trip Report is missing");
      } else if (!isCustomersFormValid) {
        // Check which customer fields are missing
        const invalidCustomers = formCustomers.filter(
          (customer) =>
            customer.name.trim() === "" ||
            customer.company.trim() === "" ||
            customer.email.trim() === "" ||
            customer.number.trim() === "" ||
            customer.time.trim() === "",
        );

        if (invalidCustomers.length > 0) {
          alert(
            "Please ensure all customer fields (Name, Company, Email, Number, Time) are filled for all customers.",
          );
          console.log("Customer fields are incomplete", invalidCustomers);
        } else if (isAddressRequired) {
          const customersMissingAddress = formCustomers.filter(
            (customer) => !customer.address || customer.address.trim() === "",
          );
          if (customersMissingAddress.length > 0) {
            alert("Please enter an address for a customers.");
            console.log(
              "Address is missing for some customers",
              customersMissingAddress,
            );
          }
        }
      } else if (otherExpenseValidation) {
        // Check other expense validation
        const expenseAmount = parseFloat(formOtherExpense);
        if (expenseAmount !== 0 && (!formOtherExpenseType || !formVendor)) {
          alert(
            "Please fill in both Other Expense Type and Vendor when Other Expense amount is entered.",
          );
          console.log("Other Expense fields are incomplete");
        } else if (
          expenseAmount === 0 &&
          (formOtherExpenseType || formVendor)
        ) {
          alert(
            "Please remove Other Expense Type and Vendor when Other Expense amount is 0.",
          );
          console.log("Other Expense fields should be empty when amount is 0");
        } else {
          alert("Please ensure Other Expense fields are correctly filled.");
          console.log("Other Expense validation failed");
        }
      }
      return;
    }

    // If all validations pass
    console.log("All validations passed");

    try {
      const businessCardUrls: string[] = [];
      for (const file of businessCardFiles) {
        const storageRef = ref(
          storage,
          `business-cards/${userId}/${Date.now()}_${file.name}`,
        );
        const uploadResult = await uploadBytes(storageRef, file);
        const url = await getDownloadURL(uploadResult.ref);
        businessCardUrls.push(url);
      }

      const { fromTime, toTime } = getOverallTimes();
      const encodedReport = formTripReport.replace(/\n/g, "\\n");

      await addDoc(collection(db, "expenses"), {
        user_id: userId,
        user_name: username,
        date: formDate,
        purpose: formPurpose,
        from_time: fromTime,
        to_time: toTime,
        duration: calculateDuration(),
        distance: dist,
        trip_report: encodedReport,
        business_card_urls: businessCardUrls,
        parking: parseFloat(formParking),
        toll: parseFloat(formToll),
        mileage: parseFloat(calculateMileage()),
        expense: parseFloat(formOtherExpense),
        expense_purpose: otherExpensePurpose,
        vendor: formVendor,
        customers: formCustomers,
        cost: parseFloat(calculateCost()),
        type: 1, // 1 mileage, 2 general, 3 outstation
        approval_status: 0,
        created_at: serverTimestamp(),
        trip_ids: addedTrips.map((trip) => trip.id),
      });
      resetForm();
      alert("Expense submitted successfully!");
    } catch (e) {
      console.error(e);
      alert("Failed to save expense.");
    }
  };

  const handleEdit = async () => {
    const dist = getDistanceValue();

    const otherExpenseValidation = !(
      (parseFloat(formOtherExpense) !== 0 &&
        formOtherExpenseType &&
        formVendor) ||
      (!parseFloat(formOtherExpense) && !formOtherExpenseType && !formVendor)
    );

    if (parseFloat(formOtherExpense) === 0) {
      setFormOtherExpenseType("");
    }

    const otherExpensePurpose =
      parseFloat(formOtherExpense) === 0 ? "" : formOtherExpenseType;

    const isAddressRequired = !noAddress.includes(userId || "");

    const isCustomersFormValid =
      formCustomers.every(
        (customer) =>
          customer.name.trim() !== "" &&
          customer.company.trim() !== "" &&
          customer.email.trim() !== "" &&
          customer.number.trim() !== "" &&
          customer.time.trim() !== "",
      ) &&
      (isAddressRequired
        ? formCustomers.some(
            (customer) => customer.address && customer.address.trim() !== "",
          )
        : true);

    if (
      !formPurpose.trim() ||
      !formDate ||
      !formTripReport ||
      !isCustomersFormValid ||
      otherExpenseValidation
    ) {
      alert("Please ensure all required fields are filled.");
      return;
    }

    try {
      const businessCardUrls: string[] = [];
      for (const file of businessCardFiles) {
        const storageRef = ref(
          storage,
          `business-cards/${userId}/${Date.now()}_${file.name}`,
        );
        const uploadResult = await uploadBytes(storageRef, file);
        const url = await getDownloadURL(uploadResult.ref);
        businessCardUrls.push(url);
      }
      const { fromTime, toTime } = getOverallTimes();
      const docRef = doc(db, "expenses", editMileageId);
      const encodedReport = formTripReport.replace(/\n/g, "\\n");
      const expense = {
        date: formDate,
        purpose: formPurpose,
        from_time: fromTime,
        to_time: toTime,
        duration: calculateDuration(),
        distance: dist,
        trip_report: encodedReport,
        business_card_urls: businessCardUrls,
        parking: parseFloat(formParking),
        toll: parseFloat(formToll),
        mileage: parseFloat(calculateMileage()),
        expense: parseFloat(formOtherExpense),
        expense_purpose: otherExpensePurpose,
        vendor: formVendor,
        customers: formCustomers,
        cost: parseFloat(calculateCost()),
        trip_ids: addedTrips.map((trip) => trip.id),
      } as any;

      if (businessCardUrls && businessCardUrls.length > 0) {
        expense.business_card_urls = businessCardUrls;
      }

      await updateDoc(docRef, expense);

      resetForm();
    } catch (e) {
      console.error(e);
      alert("Failed to save expense.");
    }
  };

  const resetForm = () => {
    setFormDate(new Date().toISOString().split("T")[0]);
    setFormPurpose("");
    setFormCompany("");
    setFormName("");
    setFormContactNumber("");
    setFormTripReport("");
    setFormParking("0.00");
    setAddedTrips([]);
    setFormParking("0.00");
    setFormToll("0.00");
    setFormOtherExpense("0.00");
    setFormOtherExpenseType("");
    setFormVendor("");
    setBusinessCardFiles([]);
    setReceiptFiles([]);
    setFormEmail("");
    setFormCustomers([
      { name: "", company: "", email: "", number: "", time: "", address: "" },
    ]);
    setCustomerIndex(0);
    setEditingMileage(false);
  };

  const getDisplayText = (item: any) => {
    const company = item.company || item.customers?.[0]?.company || "";
    const name = item.name || item.customers?.[0]?.name || "";

    if (company && name) {
      return `${company} • ${name}`;
    }
    return company || name;
  };

  const setEditMileage = (id: string) => {
    if (!id) {
      console.log("Not a valid expense");
      return;
    }
    setEditingMileage(true);
    setEditMileageId(id.trim());

    const selectedMileage = allMileage.find((e) => e.id === id);

    if (selectedMileage) {
      skipDateResetRef.current = true;
      const formatCurrency = (value: any): string => {
        // Handle null, undefined, or non-numeric values
        const num = typeof value === "number" ? value : parseFloat(value);
        // Check if it's a valid number
        if (isNaN(num) || num === undefined || num === null) {
          return "0.00";
        }
        return num.toFixed(2);
      };

      setFormDate(
        selectedMileage.date || new Date().toISOString().split("T")[0],
      );

      const tripIds = selectedMileage.trip_ids || [];
      const tripIdSet = new Set(tripIds);

      const seen = new Set();
      const matchingTrips = allUserTrips.filter((trip) => {
        if (!tripIdSet.has(trip.id) || seen.has(trip.id)) return false;
        seen.add(trip.id);
        return true;
      });
      console.log(
        allUserTrips
          .filter((t) => tripIdSet.has(t.id))
          .map((t) => `${typeof t.id}: ${String(t.id)}`),
      );
      console.log(matchingTrips);
      setAddedTrips(matchingTrips);

      setFormTripReport(
        (selectedMileage.trip_report || "")
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, ""),
      );
      setFormParking(formatCurrency(selectedMileage.parking));
      setFormToll(formatCurrency(selectedMileage.toll));
      setFormOtherExpense(formatCurrency(selectedMileage.expense));
      setFormOtherExpenseType(selectedMileage.expense_purpose || "");
      setFormVendor(selectedMileage.vendor || "");
      setCustomerIndex(0);

      setFormPurpose(selectedMileage.purpose);

      setFormCustomers(
        selectedMileage.customers?.length > 0
          ? selectedMileage.customers
          : [
              {
                name: "",
                company: "",
                email: "",
                number: "",
                time: "",
                address: "",
              },
            ],
      );
      //addTripsByIds(selectedMileage.trip_ids || []);
    }
  };

  const addTripsByIds = (tripIds: string[]) => {
    const tripsToAdd = allUserTrips.filter(
      (trip) =>
        tripIds.includes(trip.id) &&
        !addedTrips.some((added) => added.id === trip.id),
    );
    setAddedTrips((prev) => [...prev, ...tripsToAdd]);
  };

  const handleSelectFromFav = (fav: Favourite) => {
    setFromAddress(fav.address);
    setOriginCoord(fav.coords ?? null);

    setShowFromFavModal(false);
  };

  const handleSelectToFav = (fav: Favourite) => {
    setToAddress(fav.address);
    setDestCoord(fav.coords ?? null);

    setShowToFavModal(false);
  };

  const renderTripModal = () => (
    <Modal
      visible={isDropdownOpen}
      transparent={true}
      animationType="fade"
      onRequestClose={() => setIsDropdownOpen(false)}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={() => setIsDropdownOpen(false)}
      >
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Select a Trip from {formatDate(formDate)}
            </Text>
            <TouchableOpacity onPress={() => setIsDropdownOpen(false)}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalList}>
            {tripsForSelectedDate.length === 0 && (
              <Text style={styles.noTripsText}>
                No trips found for {formDate.split("-").reverse().join("/")}
              </Text>
            )}
            {tripsForSelectedDate.map((trip) => {
              const isAdded = addedTrips.some((added) => added.id === trip.id);

              return (
                <TouchableOpacity
                  key={trip.id}
                  style={[
                    styles.modalTripItem,
                    isAdded && styles.disabledTripItem,
                  ]}
                  onPress={() => {
                    if (isAdded) return;
                    setSelectedTripId(trip.id);
                    setIsDropdownOpen(false);
                    handleAddTrip(trip.id);
                  }}
                >
                  <Text
                    style={[styles.timeText, isAdded && styles.disabledText]}
                  >
                    {formatTripTime(trip.from_time)} -{" "}
                    {formatTripTime(trip.to_time)}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>Platform: </Text>
                    {trip?.platform === 2 ? "Web" : "Mobile"}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>Remark: </Text>
                    {trip.remark || "No Remark"}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>From: </Text>
                    {trip.from_address}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>To: </Text>
                    {trip.to_address}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  const renderTripAddressModal = () => (
    <Modal
      visible={showAddressModal}
      transparent={true}
      animationType="fade"
      onRequestClose={() => setShowAddressModal(false)}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={() => setShowAddressModal(false)}
      >
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Select a Trip from {formatDate(formDate)}
            </Text>
            <TouchableOpacity onPress={() => setShowAddressModal(false)}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalList}>
            {tripsForSelectedDate.length === 0 && (
              <Text style={styles.noTripsText}>No trips added</Text>
            )}
            {addedTrips.map((trip) => {
              //const isAdded = addedTrips.some(  (added) => added.id === trip.id);
              const isAdded = false;
              return (
                <TouchableOpacity
                  key={trip.id}
                  style={[
                    styles.modalTripItem,
                    isAdded && styles.disabledTripItem,
                  ]}
                  onPress={() => {
                    if (isAdded) return;
                    setShowAddressModal(false);
                    console.log(trip.to_address);
                    handleCustomerChange(
                      customerIndex,
                      "address",
                      trip.to_address,
                    );
                  }}
                >
                  <Text
                    style={[styles.timeText, isAdded && styles.disabledText]}
                  >
                    {formatTripTime(trip.from_time)} -{" "}
                    {formatTripTime(trip.to_time)}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>Platform: </Text>
                    {trip?.platform === 2 ? "Web" : "Mobile"}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>Remark: </Text>
                    {trip.remark || "No Remark"}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>From: </Text>
                    {trip.from_address}
                  </Text>
                  <Text
                    style={[styles.addressText, isAdded && styles.disabledText]}
                  >
                    <Text style={styles.boldLabel}>To: </Text>
                    {trip.to_address}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  const renderEditModal = () => {
    return (
      <Modal
        visible={showEditModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowEditModal(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select an Expense</Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <Text style={styles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalList}>
              {allMileage.length === 0 && (
                <Text style={styles.noTripsText}>No expense found</Text>
              )}
              {allMileage.map((mileage) => {
                return (
                  <TouchableOpacity
                    key={mileage.id}
                    style={[styles.modalTripItem]}
                    onPress={() => {
                      setShowEditModal(false);
                      setEditMileage(mileage.id);
                    }}
                  >
                    <Text style={[styles.tripRemark]}>{mileage?.purpose}</Text>
                    <Text style={{ fontSize: 12, color: "#666" }}>
                      {getDisplayText(mileage)}
                    </Text>
                    <Text style={[styles.addressText]}>
                      RM {mileage.cost.toFixed(2)}
                    </Text>
                    <Text style={[styles.timeText]}>
                      {formatDate(mileage?.date || "")}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  const fieldMessage = (
    <Text
      style={[{ fontSize: 14, fontWeight: "600", marginTop: 10, width: 500 }]}
    >
      Required fields in <Text style={{ color: "#2196F3" }}>blue</Text>.
    </Text>
  );

  return (
    <View style={styles.container}>
      <View style={styles.detailsContainer}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.wrapper}>
            <ScrollView
              horizontal={true}
              showsHorizontalScrollIndicator={true}
              style={styles.horizontalScrollView}
              contentContainerStyle={styles.horizontalContent}
            >
              <View style={styles.formContainer}>
                <Text style={styles.formLabel}>
                  {editingMileage
                    ? "Edit Mileage Expense"
                    : "Submit Mileage Expense"}
                </Text>

                <View
                  style={{ flexDirection: "row", marginBottom: 10, gap: 15 }}
                >
                  <TouchableOpacity
                    onPress={() => {
                      setShowEditModal(true);
                      console.log(allUserTrips);
                      console.log(recentTrips);
                    }}
                    style={[styles.button, { backgroundColor: "#FFA500" }]}
                    disabled={isSaving}
                  >
                    <Text style={styles.buttonText}>Edit Mileage Expense</Text>
                  </TouchableOpacity>
                  {editingMileage && (
                    <TouchableOpacity
                      onPress={() => {
                        setEditingMileage(false);
                        resetForm();
                      }}
                      style={styles.button}
                      disabled={isSaving}
                    >
                      <Text style={styles.buttonText}>Cancel Edit</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {renderEditModal()}

                {fieldMessage}
                <View style={[styles.inputRow, { marginTop: 10 }]}>
                  <Text style={styles.fieldLabel}>Date:</Text>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    style={htmlInputStyle}
                  />
                  {/* <Text style={styles.fieldLabel}>Select Trips:</Text> */}
                  <TouchableOpacity
                    style={[
                      styles.dropdownInput,
                      {
                        opacity: tripsForSelectedDate.length > 0 ? 1 : 0.5,
                      },
                    ]}
                    onPress={() => {
                      setIsDropdownOpen(true);

                      console.log(addedTrips);
                    }}
                    disabled={tripsForSelectedDate.length === 0}
                  >
                    <Text style={styles.buttonText}>
                      {selectedTripId
                        ? (() => {
                            const selected = tripsForSelectedDate.find(
                              (t) => t.id === selectedTripId,
                            );
                            return selected
                              ? `${selected.remark || "No Remark"} (${(parseFloat(selected.distance) || 0).toFixed(2)} km)`
                              : "Select Trips";
                          })()
                        : tripsForSelectedDate.length > 0
                          ? "Select Trips"
                          : "No Trips"}
                    </Text>
                  </TouchableOpacity>
                  {renderTripModal()}

                  <TouchableOpacity
                    onPress={() => {
                      setShowTripModal(true);
                      //console.log(addedTrips);
                    }}
                    style={[styles.dropdownInput, { marginLeft: 10 }]}
                  >
                    <Text style={styles.buttonText}>Add Trip</Text>
                  </TouchableOpacity>
                  <Modal
                    animationType="fade"
                    transparent={true}
                    visible={showTripModal}
                    statusBarTranslucent={true}
                    onRequestClose={() => !isSaving && setShowTripModal(false)}
                  >
                    <View style={styles.screenOverlay}>
                      <KeyboardAvoidingView
                        behavior={Platform.OS === "ios" ? "padding" : "height"}
                        style={styles.keyboardContainer}
                      >
                        <ScrollView
                          style={styles.modalScrollWrapper}
                          contentContainerStyle={styles.modalScrollContent}
                          keyboardShouldPersistTaps="handled"
                          showsVerticalScrollIndicator={false}
                        >
                          <View style={styles.modalView}>
                            <Text style={styles.modalTitle}>Add Trip</Text>

                            <View style={styles.formGroup}>
                              <Text
                                style={[
                                  styles.modalSubtitle,
                                  styles.fieldLabelMandatory,
                                ]}
                              >
                                From (Starting location):
                              </Text>
                              <PlacesInput
                                value={fromAddress}
                                placeholder="Search starting location"
                                onPlaceSelected={(address, location) => {
                                  setFromAddress(address);
                                  setOriginCoord(location);
                                }}
                                disabled={selectedFromIndex !== 0}
                                history={recentTrips.map(
                                  (trip) => trip.from_address,
                                )}
                              />
                              <View
                                style={[{ flexDirection: "row", marginTop: 5 }]}
                              >
                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    selectedFromIndex === 1
                                      ? styles.submitButtonActive
                                      : styles.submitButton,
                                    { marginLeft: 0 },
                                  ]}
                                  onPress={() => {
                                    selectDefault(1, 0);
                                  }}
                                >
                                  <Text
                                    style={[
                                      selectedFromIndex === 1
                                        ? styles.textStyleActive
                                        : styles.textStyle,
                                      { fontWeight: "normal" },
                                    ]}
                                  >
                                    HQ
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    selectedFromIndex === 2
                                      ? styles.submitButtonActive
                                      : styles.submitButton,
                                    { marginLeft: 15 },
                                  ]}
                                  onPress={() => {
                                    selectDefault(2, 0);
                                  }}
                                >
                                  <Text
                                    style={[
                                      selectedFromIndex === 2
                                        ? styles.textStyleActive
                                        : styles.textStyle,
                                      { fontWeight: "normal" },
                                    ]}
                                  >
                                    Penang
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    selectedFromIndex === 3
                                      ? styles.submitButtonActive
                                      : styles.submitButton,
                                    { marginLeft: 15 },
                                  ]}
                                  onPress={() => {
                                    selectDefault(3, 0);
                                  }}
                                >
                                  <Text
                                    style={[
                                      selectedFromIndex === 3
                                        ? styles.textStyleActive
                                        : styles.textStyle,
                                      { fontWeight: "normal" },
                                    ]}
                                  >
                                    Home
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    styles.submitButton,
                                    {
                                      marginLeft: 15,
                                      paddingVertical: 12,
                                      borderRadius: 8,
                                      flex: 0.35,
                                      alignItems: "center",
                                    },
                                  ]}
                                  onPress={() => {
                                    console.log("open favourite list");
                                    setShowFromFavModal(true);
                                  }}
                                >
                                  <Text
                                    style={[
                                      styles.textStyle,
                                      {
                                        fontWeight: "normal",
                                        paddingHorizontal: 15,
                                      },
                                    ]}
                                  >
                                    ⭐
                                  </Text>
                                </TouchableOpacity>
                              </View>
                              <FavouritesPicker
                                visible={showFromFavModal}
                                onClose={() => setShowFromFavModal(false)}
                                onSelect={handleSelectFromFav}
                              />
                              <Text
                                style={[
                                  styles.modalSubtitle,
                                  styles.fieldLabelMandatory,
                                  { marginTop: 10 },
                                ]}
                              >
                                To (Destination):
                              </Text>
                              <PlacesInput
                                value={toAddress}
                                placeholder="Search destination…"
                                onPlaceSelected={(address, location) => {
                                  setToAddress(address);
                                  setDestCoord(location);
                                }}
                                disabled={selectedGoingIndex !== 0}
                                history={recentTrips.map(
                                  (trip) => trip.to_address,
                                )}
                              />
                              <View
                                style={[{ flexDirection: "row", marginTop: 5 }]}
                              >
                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    selectedGoingIndex === 1
                                      ? styles.submitButtonActive
                                      : styles.submitButton,
                                    { marginLeft: 0 },
                                  ]}
                                  onPress={() => {
                                    selectDefault(1, 1);
                                  }}
                                >
                                  <Text
                                    style={[
                                      selectedGoingIndex === 1
                                        ? styles.textStyleActive
                                        : styles.textStyle,
                                      { fontWeight: "normal" },
                                    ]}
                                  >
                                    HQ
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    selectedGoingIndex === 2
                                      ? styles.submitButtonActive
                                      : styles.submitButton,
                                    { marginLeft: 15 },
                                  ]}
                                  onPress={() => {
                                    selectDefault(2, 1);
                                  }}
                                >
                                  <Text
                                    style={[
                                      selectedGoingIndex === 2
                                        ? styles.textStyleActive
                                        : styles.textStyle,
                                      { fontWeight: "normal" },
                                    ]}
                                  >
                                    Penang
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    selectedGoingIndex === 3
                                      ? styles.submitButtonActive
                                      : styles.submitButton,
                                    { marginLeft: 15 },
                                  ]}
                                  onPress={() => {
                                    selectDefault(3, 1);
                                  }}
                                >
                                  <Text
                                    style={[
                                      selectedGoingIndex === 3
                                        ? styles.textStyleActive
                                        : styles.textStyle,
                                      { fontWeight: "normal" },
                                    ]}
                                  >
                                    Home
                                  </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={[
                                    styles.dialogButton,
                                    styles.submitButton,
                                    { marginLeft: 15 },
                                  ]}
                                  onPress={() => {
                                    console.log("open favourite list");
                                    setShowToFavModal(true);
                                  }}
                                >
                                  <Text
                                    style={[
                                      styles.textStyle,
                                      {
                                        fontWeight: "normal",
                                        paddingHorizontal: 15,
                                      },
                                    ]}
                                  >
                                    Favourites
                                  </Text>
                                </TouchableOpacity>
                              </View>
                              <FavouritesPicker
                                visible={showToFavModal}
                                onClose={() => setShowToFavModal(false)}
                                onSelect={handleSelectToFav}
                              />
                              <Text
                                style={[
                                  styles.modalSubtitle,
                                  styles.fieldLabelMandatory,
                                  { marginTop: 10 },
                                ]}
                              >
                                Vehicle:
                              </Text>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                }}
                              >
                                <TouchableOpacity
                                  style={styles.radioContainer}
                                  onPress={() => setFormVehicle("Car")}
                                >
                                  <View
                                    style={[
                                      styles.radioOuter,
                                      formVehicle === "Car" &&
                                        styles.radioOuterSelected,
                                    ]}
                                  >
                                    {formVehicle === "Car" && (
                                      <View style={styles.radioInner} />
                                    )}
                                  </View>
                                  <Text style={styles.radioText}>Car</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={styles.radioContainer}
                                  onPress={() => setFormVehicle("Motorbike")}
                                >
                                  <View
                                    style={[
                                      styles.radioOuter,
                                      formVehicle === "Motorbike" &&
                                        styles.radioOuterSelected,
                                    ]}
                                  >
                                    {formVehicle === "Motorbike" && (
                                      <View style={styles.radioInner} />
                                    )}
                                  </View>
                                  <Text style={styles.radioText}>
                                    Motorbike
                                  </Text>
                                </TouchableOpacity>
                              </View>

                              <Text
                                style={[
                                  styles.modalSubtitle,
                                  styles.fieldLabelMandatory,
                                  { marginTop: 10 },
                                ]}
                              >
                                Departure Time:
                              </Text>
                              <input
                                type="time"
                                value={dateToTimeString(formTripFromTime)}
                                onChange={(e) =>
                                  setFormTripFromTime(
                                    timeStringToDate(e.target.value),
                                  )
                                }
                                style={styles.timeInput}
                                disabled={isSaving}
                              />

                              <Text
                                style={[
                                  styles.modalSubtitle,
                                  styles.fieldLabelMandatory,
                                ]}
                              >
                                Arrival Time:
                              </Text>
                              <input
                                type="time"
                                value={dateToTimeString(formTripToTime)}
                                onChange={(e) =>
                                  setFormTripToTime(
                                    timeStringToDate(e.target.value),
                                  )
                                }
                                style={styles.timeInput}
                                disabled={isSaving}
                              />

                              {/* <Text style={styles.modalSubtitle}>Going Home:</Text>
                          <Switch
                            trackColor={{ false: "#767577", true: "#81b0ff" }}
                            thumbColor="#2196F3"
                            ios_backgroundColor="#3e3e3e"
                            value={formGoingHome}
                            onValueChange={(newValue) =>
                              handleUpdateHome(newValue)
                            }
                          /> */}
                              <Text
                                style={[
                                  styles.modalSubtitle,
                                  styles.fieldLabelMandatory,
                                ]}
                              >
                                Remark:
                              </Text>
                              <TextInput
                                style={[
                                  styles.input,
                                  { minHeight: 80, textAlignVertical: "top" },
                                ]}
                                placeholder="Trip Remark..."
                                placeholderTextColor="#999999"
                                value={formRemark}
                                onChangeText={setFormRemark}
                                editable={!isSaving}
                                keyboardType="default"
                                multiline
                                numberOfLines={3}
                              />
                            </View>

                            <View style={styles.buttonRow}>
                              <TouchableOpacity
                                style={[
                                  styles.dialogButton,
                                  styles.cancelButton,
                                ]}
                                onPress={() => {
                                  setShowTripModal(false);
                                  resetTripForm();
                                }}
                                disabled={isSaving}
                              >
                                <Text style={styles.textStyle}>Cancel</Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={[
                                  styles.dialogButton,
                                  styles.submitButton,
                                  isSaving && { opacity: 0.7 },
                                ]}
                                onPress={() => {
                                  saveTrip();
                                }}
                                disabled={isSaving}
                              >
                                {isSaving ? (
                                  <ActivityIndicator
                                    color="#fff"
                                    size="small"
                                  />
                                ) : (
                                  <Text style={styles.textStyle}>Submit</Text>
                                )}
                              </TouchableOpacity>
                            </View>
                          </View>
                        </ScrollView>
                      </KeyboardAvoidingView>
                    </View>
                  </Modal>
                </View>
                {addedTrips.length > 0 && (
                  <View style={styles.addedTripsContainer}>
                    <Text style={styles.subsectionTitle}>Selected Trips:</Text>
                    {addedTrips.map((trip) => (
                      <View key={trip.id} style={styles.addedTripItem}>
                        <View style={styles.addedTripDetails}>
                          <Text style={styles.timeText}>
                            {formatTripTime(trip.from_time)} -{" "}
                            {formatTripTime(trip.to_time)}
                          </Text>
                          {/* <Text style={styles.tripRemark}>
                        {trip.id || "No Remark"} (
                        {parseFloat(trip.distance || 0).toFixed(2)} km)
                      </Text> */}
                          <Text style={styles.tripRemark}>
                            {trip.remark || "No Remark"} (
                            {parseFloat(trip.distance || 0).toFixed(2)} km)
                          </Text>
                          <Text style={styles.tripAddress} numberOfLines={1}>
                            {trip.from_address} → {trip.to_address}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => handleRemoveTrip(trip.id)}
                          style={styles.removeButton}
                        >
                          <Text style={styles.removeButtonText}>Remove</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                    <View style={styles.totalSummary}>
                      <Text style={styles.summaryText}>
                        Total Distance: {getDistanceValue().toFixed(2)} km
                      </Text>
                      <Text style={styles.summaryText}>
                        Total Mileage: RM {calculateMileage()}
                      </Text>
                    </View>
                  </View>
                )}
                {/* <View style={[styles.inputRow, { marginTop: 10 }]}>
              <TouchableOpacity
                onPress={() => setShowTravelModal(true)}
                style={[styles.dropdownInput, { marginLeft: 10 }]}
              >
                <Text style={styles.buttonText}>Add Travel</Text>
              </TouchableOpacity>
              <Modal
                animationType="fade"
                transparent={true}
                visible={showTravelModal}
                statusBarTranslucent={true}
                onRequestClose={() => !isSaving && setShowTravelModal(false)}
              >
                <View style={styles.screenOverlay}>
                  <KeyboardAvoidingView
                    behavior={Platform.OS === "ios" ? "padding" : "height"}
                    style={styles.keyboardContainer}
                  >
                    <ScrollView
                      style={styles.modalScrollWrapper}
                      contentContainerStyle={styles.modalScrollContent}
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                    >
                      <View style={styles.modalView}>
                        <Text style={styles.modalTitle}>Add Travel</Text>

                        <View style={styles.formGroup}>
                          <Text style={styles.modalSubtitle}>Date:</Text>
                          <Text style={styles.fieldValue}>
                            {formatDate(formDate)}
                          </Text>
                          <Text>Country:</Text>
                          <TextInput
                            style={styles.webTextInput}
                            placeholder="Enter Country"
                            placeholderTextColor="#999999"
                            value={formCountry}
                            onChangeText={setFormCountry}
                            editable={!isSaving}
                            keyboardType="default"
                          />
                          <Text>Location:</Text>
                          <TextInput
                            style={styles.webTextInput}
                            placeholder="Enter Location"
                            placeholderTextColor="#999999"
                            value={formLocation}
                            onChangeText={setFormLocation}
                            editable={!isSaving}
                            keyboardType="default"
                          />
                          <Text style={styles.modalSubtitle}>
                            Airfare (RM):
                          </Text>
                          <TextInput
                            value={formAirfare}
                            onChangeText={setFormAirfare}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>
                            Airport Tax (RM):
                          </Text>
                          <TextInput
                            value={formAirportTax}
                            onChangeText={setFormAirportTax}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>
                            Parking (RM):
                          </Text>
                          <TextInput
                            value={formTravelParking}
                            onChangeText={setFormTravelParking}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>Toll (RM):</Text>
                          <TextInput
                            value={formTravelToll}
                            onChangeText={setFormTravelToll}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>
                            Transportation (RM):
                          </Text>
                          <TextInput
                            value={formTransportation}
                            onChangeText={setFormTransportation}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>Hotel (RM):</Text>
                          <TextInput
                            value={formHotel}
                            onChangeText={setFormHotel}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>
                            Meal Allowance (RM):
                          </Text>
                          <TextInput
                            value={formMealAllowance}
                            onChangeText={setFormMealAllowance}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>
                            Entertainment (RM):
                          </Text>
                          <TextInput
                            value={formTravelEntertainment}
                            onChangeText={setFormTravelEntertainment}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>
                            Laundry (RM):
                          </Text>
                          <TextInput
                            value={formLaundry}
                            onChangeText={setFormLaundry}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                          <Text style={styles.modalSubtitle}>Others (RM):</Text>
                          <TextInput
                            value={formTravelOthers}
                            onChangeText={setFormTravelOthers}
                            keyboardType="numeric"
                            style={styles.webTextInput}
                          />
                        </View>

                        <View style={styles.buttonRow}>
                          <TouchableOpacity
                            style={[styles.dialogButton, styles.cancelButton]}
                            onPress={() => {
                              setShowTravelModal(false);
                              resetTravelForm();
                            }}
                            disabled={isSaving}
                          >
                            <Text style={styles.textStyle}>Cancel</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.dialogButton,
                              styles.submitButton,
                              isSaving && { opacity: 0.7 },
                            ]}
                            onPress={saveTravel}
                            disabled={isSaving}
                          >
                            {isSaving ? (
                              <ActivityIndicator color="#fff" size="small" />
                            ) : (
                              <Text style={styles.textStyle}>Submit</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    </ScrollView>
                  </KeyboardAvoidingView>
                </View>
              </Modal>
            </View> */}
                <View style={[styles.inputRow, { marginTop: 10 }]}>
                  <Text style={styles.fieldLabel}>Distance:</Text>
                  <Text style={styles.fieldValue}>{distance} km</Text>
                </View>
                <View
                  style={[
                    styles.inputRow,
                    { marginTop: 10, alignItems: "flex-start" },
                  ]}
                >
                  <Text style={[styles.fieldLabel, styles.fieldLabelMandatory]}>
                    Purpose:
                  </Text>
                  <select
                    value={formPurpose}
                    onChange={(e) => setFormPurpose(e.target.value)}
                    style={htmlSelectStyle}
                  >
                    <option value="">Select a purpose...</option>
                    <option value="Application support">
                      Application support
                    </option>
                    <option value="Attending seminar/training">
                      Attending seminar/training
                    </option>
                    <option value="Breakfast/Lunch/Dinner meeting">
                      Breakfast/Lunch/Dinner meeting
                    </option>
                    <option value="Documents submission">
                      Documents submission
                    </option>
                    <option value="Door knocking">Door knocking</option>
                    <option value="Meeting and follow-up">
                      Meeting and follow-up
                    </option>
                    <option value="Presentation">Presentation</option>
                    <option value="Service and support">
                      Service and support
                    </option>
                    <option value="Site inspection">Site inspection</option>
                    <option value="Site visitation">Site visitation</option>
                  </select>
                </View>
                {/* <View style={[styles.inputRow, { marginTop: 10 }]}>
              <Text style={[styles.fieldLabel, styles.fieldLabelMandatory]}>
                Company/Site:
              </Text>
              <TextInput
                value={formCompany}
                onChangeText={setFormCompany}
                style={styles.webTextInput}
                placeholder="Company/Site"
              />
              <Text style={[styles.fieldLabel, styles.fieldLabelMandatory]}>
                Name:
              </Text>
              <TextInput
                value={formName}
                onChangeText={setFormName}
                style={styles.webTextInput}
                placeholder="Name"
              />
              <Text style={[styles.fieldLabel, styles.fieldLabelMandatory]}>
                Contact:
              </Text>
              <TextInput
                value={formContactNumber}
                onChangeText={(text) =>
                  setFormContactNumber(text.replace(/[^0-9]/g, ""))
                }
                style={styles.webTextInput}
                placeholder="Contact Number"
              />
              <Text style={[styles.fieldLabel, styles.fieldLabelMandatory]}>
                Email:
              </Text>
              <TextInput
                value={formEmail}
                onChangeText={setFormEmail}
                style={styles.webTextInput}
                placeholder="Email"
                keyboardType="email-address"
              />
            </View> */}
                <View style={[styles.inputRow, { marginTop: 10 }]}>
                  <Text style={styles.fieldLabel}>Start Trip Time:</Text>
                  <Text style={styles.fieldValue}>
                    {to12HourTime(formFromTime) || "N/A"}
                  </Text>
                  <Text style={styles.fieldLabel}>End Trip Time:</Text>
                  <Text style={styles.fieldValue}>
                    {to12HourTime(formToTime) || "N/A"}
                  </Text>
                  <Text style={styles.fieldLabel}>Duration:</Text>
                  <Text style={styles.fieldValue}>{calculateDuration()}</Text>
                </View>
                <View style={[styles.inputRow, { marginTop: 10 }]}>
                  <Text style={styles.fieldLabel}>Mileage (RM):</Text>
                  <Text style={styles.fieldValue}>RM {calculateMileage()}</Text>
                  <Text style={styles.fieldLabel}>Toll (RM):</Text>
                  {/* <Text style={styles.fieldValue}>RM {calculateToll()}</Text> */}
                  <TextInput
                    value={formToll}
                    onChangeText={setFormToll}
                    keyboardType="numeric"
                    style={styles.webTextInput}
                  />
                  <Text style={styles.fieldLabel}>Parking (RM):</Text>
                  <TextInput
                    value={formParking}
                    onChangeText={setFormParking}
                    keyboardType="numeric"
                    style={styles.webTextInput}
                  />
                  <Text style={styles.fieldLabel}>Cost (RM):</Text>
                  <Text style={styles.fieldValue}>RM {calculateCost()}</Text>
                </View>
                <View style={[styles.inputRow, { marginTop: 10 }]}>
                  <Text style={styles.fieldLabel}>Other Expenses (RM):</Text>
                  <TextInput
                    value={formOtherExpense}
                    onChangeText={setFormOtherExpense}
                    keyboardType="numeric"
                    style={styles.webTextInput}
                  />

                  <select
                    value={formOtherExpenseType}
                    onChange={(e) => setFormOtherExpenseType(e.target.value)}
                    style={htmlSelectStyle}
                  >
                    <option value="">Select a purpose...</option>
                    <option value="Meal with customer">
                      Meal with customer
                    </option>
                    <option value="Meal with supplier">
                      Meal with supplier
                    </option>
                    <option value="Purchase of goods">Purchase of goods</option>
                    <option value="Staff benefits">Staff benefits</option>
                    <option value="Others">Others</option>
                  </select>

                  <Text style={[styles.fieldLabel]}>Vendor:</Text>
                  <TextInput
                    value={formVendor}
                    onChangeText={setFormVendor}
                    style={styles.webTextInput}
                    placeholder="Vendor"
                  />
                </View>
                <View style={[{ marginTop: 10 }]}>
                  <Text style={[styles.formLabel, { fontSize: 16 }]}>
                    Customer Details:
                  </Text>

                  {formCustomers.map((customer, index) => (
                    <View key={index} style={{ marginBottom: 10 }}>
                      <View style={[styles.inputRow, { alignItems: "center" }]}>
                        <Text
                          style={[
                            styles.fieldLabel,
                            styles.fieldLabelMandatory,
                          ]}
                        >
                          Company:
                        </Text>
                        <TextInput
                          placeholder="Company"
                          value={customer.company}
                          onChangeText={(text) =>
                            handleCustomerChange(index, "company", text)
                          }
                          style={[styles.webTextInput, { maxWidth: 150 }]}
                          editable={!isSaving}
                        />
                        <Text
                          style={[
                            styles.fieldLabel,
                            styles.fieldLabelMandatory,
                          ]}
                        >
                          Name:
                        </Text>
                        <TextInput
                          placeholder="Name"
                          value={customer.name}
                          onChangeText={(text) =>
                            handleCustomerChange(index, "name", text)
                          }
                          style={[styles.webTextInput, { maxWidth: 150 }]}
                          editable={!isSaving}
                        />

                        <Text
                          style={[
                            styles.fieldLabel,
                            styles.fieldLabelMandatory,
                          ]}
                        >
                          Email:
                        </Text>
                        <TextInput
                          placeholder="Email"
                          value={customer.email}
                          onChangeText={(text) =>
                            handleCustomerChange(index, "email", text)
                          }
                          keyboardType="email-address"
                          style={[styles.webTextInput, { maxWidth: 150 }]}
                          editable={!isSaving}
                        />

                        <Text
                          style={[
                            styles.fieldLabel,
                            styles.fieldLabelMandatory,
                          ]}
                        >
                          Number:
                        </Text>
                        <TextInput
                          placeholder="Number"
                          value={customer.number}
                          onChangeText={(text) =>
                            handleCustomerChange(index, "number", text)
                          }
                          keyboardType="phone-pad"
                          style={[styles.webTextInput, { maxWidth: 150 }]}
                          editable={!isSaving}
                        />
                      </View>
                      <View style={[styles.inputRow, { alignItems: "center" }]}>
                        <View
                          style={[
                            { alignItems: "center", flexDirection: "row" },
                          ]}
                        >
                          <Text
                            style={[
                              styles.fieldLabel,
                              styles.fieldLabelMandatory,
                            ]}
                          >
                            Time:
                          </Text>
                          <input
                            type="time"
                            value={customer.time}
                            onChange={(e) =>
                              handleCustomerChange(
                                index,
                                "time",
                                e.target.value,
                              )
                            }
                            style={{
                              maxWidth: 150,
                              backgroundColor: "#f9f9f9",
                              border: "1px solid #eee",
                              borderRadius: "8px",
                              padding: "8px 12px",
                              fontSize: "16px",
                              color: "#333",
                              boxSizing: "border-box",
                              height: "40px",
                              margin: 0,
                            }}
                            disabled={isSaving}
                          />
                        </View>

                        <Text
                          style={[
                            styles.fieldLabel,
                            { width: 70, marginLeft: 10 },
                          ]}
                        >
                          Address:
                        </Text>
                        <TextInput
                          placeholder="Address"
                          value={customer.address}
                          onChangeText={(text) =>
                            handleCustomerChange(index, "address", text)
                          }
                          style={[styles.webTextInput, { maxWidth: 648 }]}
                          editable={false}
                        />

                        <TouchableOpacity
                          onPress={() => {
                            setShowAddressModal(true);
                            setCustomerIndex(index);
                            console.log(index);
                          }}
                          style={[
                            styles.dropdownInput,
                            {
                              marginLeft: 10,
                              paddingVertical: 10,
                              maxWidth: 130,
                            },
                          ]}
                          disabled={isSaving}
                        >
                          <Text style={{ color: "#fff", fontWeight: "bold" }}>
                            Select Address
                          </Text>
                        </TouchableOpacity>

                        {/* Remove Button for this row */}
                        <TouchableOpacity
                          onPress={() => removeCustomerRow(index)}
                          style={{ marginLeft: 10, padding: 5 }}
                          disabled={isSaving}
                        >
                          <Text style={{ color: "red", fontWeight: "bold" }}>
                            ✕
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {renderTripAddressModal()}
                    </View>
                  ))}

                  {/* Button to add another customer row */}
                  <TouchableOpacity
                    onPress={addCustomerRow}
                    style={{
                      marginTop: 10,
                      alignSelf: "flex-start",
                      backgroundColor: "#2196F3",
                      padding: 8,
                      borderRadius: 4,
                      marginBottom: 10,
                    }}
                    disabled={isSaving}
                  >
                    <Text style={{ color: "#fff", fontWeight: "bold" }}>
                      + Add Customer
                    </Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={[
                    styles.inputRow,
                    { marginTop: 10, alignItems: "flex-start" },
                  ]}
                >
                  <Text style={[styles.fieldLabel, styles.fieldLabelMandatory]}>
                    Trip Report:
                  </Text>
                  <TextInput
                    value={formTripReport}
                    onChangeText={setFormTripReport}
                    multiline
                    style={[
                      styles.webTextInput,
                      { minHeight: 200, width: "100%", maxWidth: maxWidth },
                    ]}
                    placeholder="Trip Report"
                  />
                </View>
                <View style={[styles.inputRow, { marginTop: 10 }]}>
                  <Text style={styles.fieldLabel}>Business Cards:</Text>
                  <label
                    htmlFor="business-card-upload"
                    style={{
                      display: "inline-block",
                      padding: "8px 16px",
                      border: "1px solid #2196F3",
                      borderRadius: 5,
                      backgroundColor: "#2196F3",
                      color: "#fff",
                      fontSize: "14px",
                      fontWeight: "bold",
                      cursor: "pointer",
                      width: "fit-content",
                      whiteSpace: "nowrap",
                      marginRight: "10px",
                      fontFamily: "sans-serif",
                    }}
                  >
                    Select a file
                  </label>
                  <input
                    id="business-card-upload"
                    type="file"
                    accept="/*"
                    multiple
                    onChange={(e) => {
                      if (e.target.files) {
                        setBusinessCardFiles(Array.from(e.target.files));
                        e.target.value = "";
                      }
                    }}
                    style={{ display: "none" }}
                  />
                </View>
                {businessCardFiles.length > 0 && (
                  <View style={styles.receiptList}>
                    <Text style={styles.receiptLabel}>Selected files:</Text>
                    {businessCardFiles.map((file, idx) => (
                      <Text key={idx} style={styles.receiptFileName}>
                        {file.name}
                      </Text>
                    ))}
                  </View>
                )}
                {/* <View style={[styles.inputRow, { marginTop: 10 }]}>
                  <Text style={styles.fieldLabel}>Receipts:</Text>
                  <input
                    type="file"
                    multiple
                    onChange={(e) => {
                      if (e.target.files) {
                        setReceiptFiles(Array.from(e.target.files));
                      }
                    }}
                    style={htmlInputStyle}
                  />
                </View>
                {receiptFiles.length > 0 && (
                  <View style={styles.receiptList}>
                    <Text style={styles.receiptLabel}>Selected files:</Text>
                    {receiptFiles.map((file, idx) => (
                      <Text key={idx} style={styles.receiptFileName}>
                        {file.name}
                      </Text>
                    ))}
                  </View>
                )} */}
                <TouchableOpacity
                  onPress={editingMileage ? handleEdit : handleSubmit}
                  style={[styles.button, { marginBottom: 20 }]}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.buttonText}>
                      {editingMileage ? "Submit Edit" : "Submit Expense"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const htmlInputStyle = {
  padding: "10px",
  border: "1px solid #ccc",
  width: "100%",
  maxWidth: "200px",
  minHeight: "36px",
  boxSizing: "border-box" as const,
  backgroundColor: "#fff",
  marginRight: "10px",
};
const htmlSelectStyle = { ...htmlInputStyle, height: "auto" };

const styles = StyleSheet.create({
  boldLabel: { fontWeight: "bold", color: "#333" },
  container: { flex: 1, backgroundColor: "#fff" },
  detailsContainer: { flex: 1 },
  scrollContent: { padding: 20 },
  formContainer: { flex: 1 },
  dropdownInput: {
    backgroundColor: "#2196F3",
    borderRadius: 5,
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#ccc",
    justifyContent: "center",
    minHeight: 36,
    maxWidth: 200,
    alignItems: "center",
  },
  webTextInput: {
    flex: 1,
    maxWidth: 200,
    padding: 10,
    borderWidth: 1,
    borderColor: "#ccc",
    zIndex: 1,
    position: "relative",
    marginRight: 10,
  },
  inputRow: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  fieldLabel: { fontSize: 14, fontWeight: "600", width: 120 },
  fieldLabelMandatory: { color: "#2196F3" },
  fieldValue: { fontSize: 14, width: 120, paddingVertical: 10 },
  button: {
    backgroundColor: "#2196F3",
    padding: 12,
    borderRadius: 5,
    alignItems: "center",
    maxWidth: 200,
  },
  buttonText: { color: "white", fontWeight: "bold" },
  formLabel: { fontSize: 18, fontWeight: "bold", marginBottom: 10 },
  addedTripsContainer: { marginTop: 16 },
  subsectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
    color: "#555",
  },
  addedTripItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: "#e0e0e0",
  },
  addedTripDetails: { flex: 1 },
  tripRemark: { fontWeight: "bold", fontSize: 14 },
  tripAddress: { fontSize: 12, color: "#666" },
  removeButton: {
    backgroundColor: "#f44336",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 4,
    marginLeft: 10,
  },
  removeButtonText: { color: "white", fontSize: 12, fontWeight: "bold" },
  totalSummary: {
    marginTop: 12,
    padding: 10,
    backgroundColor: "#e8f5e9",
    borderLeftWidth: 4,
    borderLeftColor: "#4caf50",
    maxWidth: 400,
  },
  summaryText: { fontSize: 14, fontWeight: "500", color: "#2e7d32" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "90%",
    maxHeight: "80%",
    backgroundColor: "white",
    borderRadius: 8,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderColor: "#ddd",
  },
  modalTitle: { fontSize: 18, fontWeight: "bold" },
  closeButton: { fontSize: 20, fontWeight: "bold", color: "#999" },
  modalList: { maxHeight: 400 },
  modalTripItem: { padding: 12, borderBottomWidth: 1, borderColor: "#f0f0f0" },
  modalTripHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  timeText: { fontSize: 12, fontWeight: "bold", color: "#2196F3" },
  distanceText: { fontSize: 12, fontWeight: "bold", color: "#4caf50" },
  addressText: { fontSize: 13, color: "#444", marginTop: 2 },
  noTripsText: { padding: 20, textAlign: "center", color: "#888" },
  receiptList: { marginLeft: 120, marginTop: 5, marginBottom: 10 },
  receiptLabel: { fontSize: 12, fontWeight: "500", color: "#555" },
  receiptFileName: { fontSize: 11, color: "#666", marginLeft: 10 },
  screenOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    ...StyleSheet.absoluteFillObject,
  },
  keyboardContainer: {
    flex: 1,
    width: "100%",
  },
  modalScrollWrapper: {
    flex: 1,
    width: "100%",
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 40,
  },
  modalView: {
    width: "80%",
    backgroundColor: "white",
    borderRadius: 12,
    padding: 25,
    alignItems: "stretch",
    shadowColor: "#000",
    elevation: 5,
  },
  formGroup: {
    width: "100%",
    alignItems: "flex-start",
    marginBottom: 20,
  },
  modalSubtitle: {
    fontSize: 16,
    fontWeight: "normal",
    marginBottom: 8,
    color: "#666",
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10,
  },
  dialogButton: {
    borderRadius: 8,
    padding: 12,
    elevation: 2,
    flex: 1,
    alignItems: "center",
  },
  submitButton: {
    backgroundColor: "#2196F3",
  },
  submitButtonActive: {
    backgroundColor: "transparent",
    borderColor: "#2196F3",
    borderWidth: 1,
  },
  cancelButton: {
    backgroundColor: "#f44336",
  },
  textStyle: {
    color: "white",
    fontWeight: "bold",
  },
  textStyleActive: {
    color: "#2196F3",
  },
  input: {
    width: "100%",
    backgroundColor: "#f9f9f9",
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#333",
  },
  timePickerButton: {
    backgroundColor: "#f0f0f0",
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#ccc",
  },
  timePickerText: {
    fontSize: 16,
    color: "#333",
  },
  timeInput: {
    maxWidth: 300,
    backgroundColor: "#f9f9f9",
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#333",
    boxSizing: "border-box",
    marginBottom: 16,
  },
  disabledTripItem: {
    backgroundColor: "#e0e0e0",
    opacity: 0.6,
  },
  disabledText: {
    color: "#9e9e9e",
  },
  wrapper: {
    flex: 1,
  },
  horizontalScrollView: {
    flex: 1,
  },
  horizontalContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  radioContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 15,
  },
  radioOuter: {
    height: 20,
    width: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#ccc",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  radioOuterSelected: { borderColor: "#007AFF" },
  radioInner: {
    height: 10,
    width: 10,
    borderRadius: 5,
    backgroundColor: "#007AFF",
  },
  radioText: { fontSize: 16 },
});
