import TripForm from "@/components/TripForm";
import { db } from "@/firebaseConfig";
import * as Application from "expo-application";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface Trip {
  id: string;
  user_id: string;
  distance: number;
  toll?: number;
  mileage?: number;
  date?: any;
  from_address: string;
  to_address: string;
  from_time?: Timestamp;
  to_time?: Timestamp;
  remark: string;
  route_image_url?: string;
  to_home: boolean;
  platform: number; // 1 - Mobile, 2 - Web
  created_at: any;
}

export default function TripScreen() {
  const [userId, setUserId] = useState<string | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [role, setRole] = useState<number | null>(null);

  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [version, setVersion] = useState<number>(0);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  useEffect(() => {
    const auth = getAuth();
    return onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUserId(user.uid);
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
          setRole(userDoc.data().role);
        }
      } else {
        setUserId(null);
        setRole(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!userId) {
      setTrips([]);
      return;
    }
    const q = query(
      collection(db, "trips"),
      where("user_id", "==", userId),
      orderBy("created_at", "desc"),
    );
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const tripsData: Trip[] = [];
      querySnapshot.forEach((doc) => {
        tripsData.push({ id: doc.id, ...doc.data() } as Trip);
      });
      setTrips(tripsData);
    });
    return () => unsubscribe();
  }, [userId]);

  useEffect(() => {
    const configId = process.env.EXPO_PUBLIC_FIREBASE_CONFIG_ID;

    const unsubscribe = onSnapshot(
      doc(db, "config", "7HTZfcBtebPsm0zlZB3c"),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.mobile_version) setVersion(data.mobile_version);
        }
      },
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (version == 0) {
      return;
    }

    const deviceVersion = parseInt(Application.nativeBuildVersion ?? "0", 10);

    console.log("Online version:", version);
    console.log("Device version:", deviceVersion);

    if (version != deviceVersion) {
      setShowUpdateModal(false);
    } else {
      setShowUpdateModal(false);
    }
  }, [version]);

  // Helper function to safely format the auto-generated server timestamp or string date
  const formatDate = (dateValue: any) => {
    if (!dateValue) return "N/A";
    if (dateValue.seconds) {
      return new Date(dateValue.seconds * 1000).toLocaleDateString("en-MY");
    }
    if (dateValue instanceof Date) {
      return dateValue.toLocaleDateString("en-MY");
    }
    return String(dateValue);
  };

  const handleDelete = async (id: string) => {
    console.log("delete");
    console.log(id);
    const performDelete = async () => {
      try {
        await deleteDoc(doc(db, "trips", id));
      } catch (error) {
        console.error("Error deleting trip:", error);
        if (Platform.OS === "web") {
          window.alert("Error deleting trip. Please try again.");
        } else {
          Alert.alert("Error", "Could not delete the trip.");
        }
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm("Are you sure you want to delete this expense?")) {
        performDelete();
      }
    } else {
      Alert.alert(
        "Delete Expense",
        "Are you sure you want to delete this expense?",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: performDelete },
        ],
      );
    }
  };

  const renderItem = ({ item }: { item: Trip }) => {
    const isExpanded = expandedId === item.id;

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => {
          setExpandedId(isExpanded ? null : item.id);
        }}
        style={styles.card}
      >
        {/* Card Main View */}
        <View style={styles.cardHeader}>
          <View style={styles.cardLocation}>
            <Text style={styles.addressText}>
              {item.platform === 2 ? "Web" : "Mobile"}
            </Text>
            <Text style={styles.addressText} numberOfLines={1}>
              📍 {item.from_address}
            </Text>
            <Text style={styles.addressText} numberOfLines={1}>
              🏁 {item.to_address}
            </Text>
            <Text style={styles.dateText}>
              {formatDate(item.date || item.created_at)}
            </Text>
          </View>
          {/* <View style={styles.rightMetrics}>
            <Text style={styles.distanceValue}>{item.distance} km</Text>
            {item.total && (
              <Text style={styles.costText}>RM {item.total.toFixed(2)}</Text>
            )}
          </View> */}
        </View>

        {/* Expanded Details Section */}
        {isExpanded && (
          <View style={styles.expandedContent}>
            <View style={styles.separator} />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Toll:</Text>
              <Text style={styles.detailValue}>
                RM {item.toll ? Number(item.toll).toFixed(2) : "0.00"}
              </Text>
            </View>

            {item.mileage !== undefined && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Mileage:</Text>
                <Text style={styles.detailValue}>
                  RM {item.mileage ? Number(item.mileage).toFixed(2) : "0.00"}
                </Text>
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.descriptionLabel}>Remark:</Text>
              <Text style={styles.descriptionText}>{item.remark || "N/A"}</Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.descriptionLabel}>From:</Text>
              <Text style={styles.descriptionText}>
                {item.from_address || "N/A"}
              </Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.descriptionLabel}>To:</Text>
              <Text style={styles.descriptionText}>
                {item.to_address || "N/A"}
              </Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.descriptionLabel}>From Time:</Text>
              <Text style={styles.descriptionText}>
                {item.from_time && typeof item.from_time.toDate === "function"
                  ? item.from_time.toDate().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: true,
                    })
                  : "N/A"}
              </Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.descriptionLabel}>To Time:</Text>
              <Text style={styles.descriptionText}>
                {item.to_time && typeof item.to_time.toDate === "function"
                  ? item.to_time.toDate().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: true,
                    })
                  : "N/A"}
              </Text>
            </View>

            <Text style={styles.descriptionLabel}>Route Map:</Text>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                setSelectedImage(item.route_image_url || null);
              }}
            >
              <Image
                source={{ uri: item.route_image_url }}
                style={styles.image}
                resizeMode="contain"
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => handleDelete(item.id)}
            >
              <Text style={styles.deleteButtonText}>Delete</Text>
            </TouchableOpacity>
            <Modal
              visible={!!selectedImage}
              transparent={true}
              onRequestClose={() => setSelectedImage(null)}
              animationType="fade"
            >
              <Pressable
                style={styles.modalOverlay}
                onPress={() => setSelectedImage(null)}
              >
                <View style={styles.modalContent}>
                  {selectedImage && (
                    <Image
                      source={{ uri: selectedImage }}
                      style={styles.fullImage}
                      resizeMode="contain"
                    />
                  )}
                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={() => setSelectedImage(null)}
                  >
                    <Text style={styles.closeButtonText}>Close Preview</Text>
                  </TouchableOpacity>
                </View>
              </Pressable>
            </Modal>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderUpdateModal = () => {
    return (
      <Modal
        visible={showUpdateModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowUpdateModal(false)}
      >
        <View style={styles.screenOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalView}>
              <Text style={styles.modalTitle}>Update App</Text>
              <View style={styles.formGroup}>
                <Text style={styles.modalSubtitle}>
                  The current app is outdated, please update the app.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.button}
                onPress={() => openPlayStore()}
              >
                <Text style={styles.textStyle}>Update</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const openPlayStore = async () => {
    const packageName = Application.applicationId; // e.g. "com.yourcompany.yourapp"

    const playStoreUrl = `market://details?id=${packageName}`;
    const webUrl = `https://play.google.com/store/apps/details?id=${packageName}`;

    try {
      const supported = await Linking.canOpenURL(playStoreUrl);
      await Linking.openURL(supported ? playStoreUrl : webUrl);
    } catch (error) {
      console.error("Failed to open store:", error);
      // last-resort fallback
      Linking.openURL(webUrl).catch(() =>
        Alert.alert("Error", "Could not open the Play Store."),
      );
    }
  };

  return (
    <View style={styles.container}>
      {renderUpdateModal()}
      <TripForm />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  listContent: { padding: 16 },
  card: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    backgroundColor: "transparent",
  },
  cardLocation: {
    flexDirection: "column",
    flex: 1,
    marginRight: 16,
  },
  addressText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#333",
    marginBottom: 4,
  },
  dateText: {
    fontSize: 12,
    color: "#888",
    marginTop: 4,
  },
  rightMetrics: {
    alignItems: "flex-end",
    justifyContent: "center",
  },
  distanceValue: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#666",
  },
  costText: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2196F3",
    marginTop: 4,
  },
  expandedContent: { marginTop: 12, backgroundColor: "transparent" },
  separator: { height: 1, backgroundColor: "#eee", marginBottom: 12 },
  descriptionLabel: {
    fontSize: 12,
    color: "#999",
    fontWeight: "bold",
    marginTop: 8,
  },
  descriptionText: {
    fontSize: 14,
    color: "#444",
    lineHeight: 20,
    marginBottom: 4,
  },
  section: { marginBottom: 8 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
    backgroundColor: "transparent",
  },
  detailLabel: { fontSize: 14, color: "#777" },
  detailValue: { fontSize: 14, color: "#333", fontWeight: "600" },

  image: {
    width: "100%",
    height: 200,
    marginTop: 4,
    borderRadius: 4,
    backgroundColor: "#f9f9f9",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  fullImage: { width: "90%", height: "80%" },
  modalContent: {
    width: "90%",
    height: "80%",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
  },
  closeButton: {
    marginTop: 20,
    backgroundColor: "#2196F3",
    paddingVertical: 10,
    paddingHorizontal: 25,
    borderRadius: 25,
  },
  closeButtonText: { color: "white", fontWeight: "bold" },
  deleteButton: {
    backgroundColor: "#F44336",
    padding: 10,
    borderRadius: 6,
    flex: 1,
    alignItems: "center",
  },
  deleteButtonText: { color: "#fff", fontWeight: "bold" },
  screenOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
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
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 15,
  },
  modalRow: {
    flexDirection: "row",
    width: "100%",
    marginTop: 2,
  },
  modalSubtitle: {
    fontSize: 16,
    fontWeight: "normal",
    marginBottom: 8,
    color: "#666",
  },
  button: {
    borderRadius: 8,
    padding: 12,
    elevation: 2,
    alignItems: "center",
    backgroundColor: "#2196F3",
  },
  textStyle: {
    color: "white",
    fontWeight: "bold",
  },
});
