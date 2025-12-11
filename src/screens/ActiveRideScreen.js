import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity, Alert, ActivityIndicator, Linking, Platform, Share, AppState, ScrollView, Modal } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { BlurView } from 'expo-blur';
import { Ionicons, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import MapViewDirections from 'react-native-maps-directions';
import { useAuth } from '../context/AuthContext';
import { db, updateRideStatus } from '../services/firebase';
import { doc, onSnapshot, getDoc, updateDoc } from 'firebase/firestore';
import Animated, { 
  useAnimatedGestureHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  interpolate,
  Extrapolate
} from 'react-native-reanimated';
import { PanGestureHandler } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import * as SMS from 'expo-sms';

const { width, height } = Dimensions.get('window');
const GOOGLE_MAPS_API_KEY = 'AIzaSyBlMciVfNGMCXvdfjULDu8dQ270_7sv57w';
const BOTTOM_SHEET_MIN_HEIGHT = 0;  // Increased from 150
const BOTTOM_SHEET_MAX_HEIGHT = 500;  // Increased from 400
const FLOATING_BUTTON_SIZE = 50;
const SPRING_CONFIG = {
  damping: 15,
  mass: 1,
  stiffness: 150
};

// Dark map style for Google Maps
const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#1d1d1d' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8ec0e4' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d1d1d' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#444444' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#232323' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#292929' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#181818' }] }
];

const ActiveRideScreen = ({ route, navigation }) => {
  const { rideId, mode } = route.params;
  const { user } = useAuth();
  const mapRef = useRef(null);
  const [ride, setRide] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  const [rideStatus, setRideStatus] = useState('accepted');
  const [estimatedTime, setEstimatedTime] = useState(null);
  const [remainingDistance, setRemainingDistance] = useState(null);
  const [driverInfo, setDriverInfo] = useState(null);
  const [passengerInfo, setPassengerInfo] = useState(null);
  const appState = useRef(AppState.currentState);
  const locationSubscription = useRef(null);
  const [location, setLocation] = useState(null);
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);

  const translateY = useSharedValue(0);
  const context = useSharedValue({ y: 0 });

  const isExpanded = useSharedValue(false);
  const bottomSheetY = useSharedValue(BOTTOM_SHEET_MAX_HEIGHT - BOTTOM_SHEET_MIN_HEIGHT); // Changed initial position
  const floatingButtonRotate = useSharedValue(0);

  // Add new state variables for rider experience
  const [fareDetails, setFareDetails] = useState(null);
  const [isRideComplete, setIsRideComplete] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState('pending');
  const [emergencyContacts, setEmergencyContacts] = useState([]);
  const [showingSosModal, setShowingSosModal] = useState(false);
  const [sendingEmergencyAlerts, setSendingEmergencyAlerts] = useState(false);

  const panGestureEvent = useAnimatedGestureHandler({
    onStart: (_, ctx) => {
      ctx.y = translateY.value;
    },
    onActive: (event, ctx) => {
      const newTranslateY = ctx.y + event.translationY;
      const boundedTranslateY = Math.max(
        -(BOTTOM_SHEET_MAX_HEIGHT - BOTTOM_SHEET_MIN_HEIGHT),
        Math.min(0, newTranslateY)
      );
      translateY.value = boundedTranslateY;
    },
    onEnd: (event) => {
      const shouldSnap = event.velocityY > 0;
      translateY.value = withSpring(
        shouldSnap ? 0 : -(BOTTOM_SHEET_MAX_HEIGHT - BOTTOM_SHEET_MIN_HEIGHT),
        SPRING_CONFIG
      );
    },
  });

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: translateY.value }],
    };
  });

  const bottomSheetAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: bottomSheetY.value }]
    };
  });

  const floatingButtonAnimatedStyle = useAnimatedStyle(() => {
    const rotation = interpolate(
      floatingButtonRotate.value,
      [0, 1],
      [0, 45],
      Extrapolate.CLAMP
    );
    
    return {
      transform: [{ rotate: `${rotation}deg` }]
    };
  });

  const toggleBottomSheet = () => {
    const newValue = !isExpanded.value;
    isExpanded.value = newValue;
    
    bottomSheetY.value = withSpring(
      newValue ? 0 : BOTTOM_SHEET_MAX_HEIGHT,
      SPRING_CONFIG
    );
    
    floatingButtonRotate.value = withTiming(newValue ? 1 : 0, {
      duration: 300
    });
  };

  useEffect(() => {
    let locationSubscription = null;
    let unsubscribe;
    let isMounted = true;

    const setupScreen = async () => {
      try {
        // Start listening to ride updates
        unsubscribe = onSnapshot(doc(db, 'rideRequests', rideId), 
          async (snapshot) => {
            if (snapshot.exists()) {
              const rideData = snapshot.data();
              setRide(rideData);
              setRideStatus(rideData.status);
              
              // Fetch user info
              if (rideData.driverId) {
                await fetchUserInfo(rideData.driverId, 'driver');
                // Ensure we have vehicle details
                if (!rideData.vehicle && !rideData.vehicleDetails) {
                  await loadDriverVehicleDetails(rideData.driverId);
                }
              }
              if (rideData.passengerId) fetchUserInfo(rideData.passengerId, 'passenger');
            }
          }
        );

        // Get location permissions
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission denied', 'Location permission is required');
          return;
        }

        // Start location tracking
        locationSubscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 10,
          },
          (location) => {
            setUserLocation(location.coords);
          }
        );

        setLoading(false);
      } catch (error) {
        console.error('Setup error:', error);
        Alert.alert('Error', 'Failed to initialize ride tracking');
      }
    };

    const startLocationUpdates = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setErrorMsg('Permission denied');
          return;
        }

        // Get initial location
        const initialLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced
        });
        
        if (isMounted) {
          setLocation(initialLocation);
        }

        // Start location updates
        locationSubscription.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 5000,
            distanceInterval: 10
          },
          (newLocation) => {
            if (isMounted) {
              setLocation(newLocation);
            }
          }
        );
      } catch (error) {
        console.error('Location error:', error);
        if (isMounted) {
          setErrorMsg('Error getting location');
        }
      }
    };

    // Handle app state changes
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (
        appState.current.match(/inactive|background/) && 
        nextAppState === 'active'
      ) {
        startLocationUpdates();
      }
      appState.current = nextAppState;
    });

    setupScreen();
    startLocationUpdates();

    return () => {
      isMounted = false;
      if (unsubscribe) unsubscribe();
      if (locationSubscription) locationSubscription.remove();
      subscription.remove();
    };
  }, [rideId]);

  const fetchUserInfo = async (userId, role) => {
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        if (role === 'driver') {
          setDriverInfo(userData);
          // Store driver's vehicle details if available
          if (userData.vehicle) {
            setRide(prevRide => ({
              ...prevRide,
              vehicleDetails: userData.vehicle.details || '',
              vehicle: {
                model: userData.vehicle.model || '',
                make: userData.vehicle.make || '',
                plateNumber: userData.vehicle.plateNumber || '',
                color: userData.vehicle.color || '',
                year: userData.vehicle.year || '',
                type: userData.vehicle.type || 'Car'
              }
            }));
          }
        } else {
          setPassengerInfo(userData);
        }
      }
    } catch (error) {
      console.error('Error fetching user info:', error);
    }
  };

  const loadDriverVehicleDetails = async (driverId) => {
    try {
      console.log('Loading driver vehicle details for:', driverId);
      const driverDoc = await getDoc(doc(db, 'users', driverId));
      
      if (driverDoc.exists()) {
        const driverData = driverDoc.data();
        
        if (driverData.vehicle) {
          console.log('Found vehicle details:', driverData.vehicle);
          // Update ride with vehicle details
          setRide(prevRide => ({
            ...prevRide,
            vehicleDetails: driverData.vehicle.details || '',
            vehicle: {
              model: driverData.vehicle.model || '',
              make: driverData.vehicle.make || '',
              plateNumber: driverData.vehicle.plateNumber || '',
              color: driverData.vehicle.color || '',
              year: driverData.vehicle.year || '',
              type: driverData.vehicle.type || 'Car'
            }
          }));
        } else {
          console.log('No vehicle details found for driver:', driverId);
        }
      }
    } catch (error) {
      console.error('Error loading driver vehicle details:', error);
    }
  };

  const openMapsApp = (destination) => {
    const scheme = Platform.select({ ios: 'maps:', android: 'geo:' });
    const url = Platform.select({
      ios: `${scheme}?q=${destination.latitude},${destination.longitude}`,
      android: `${scheme}${destination.latitude},${destination.longitude}`
    });
    Linking.openURL(url);
  };

  const shareRideStatus = async () => {
    try {
      const message = `I'm ${mode === 'driver' ? 'driving' : 'riding'} to ${ride.dropLocation.address}. ETA: ${estimatedTime} minutes.`;
      await Share.share({ message });
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const makePhoneCall = (phoneNumber) => {
    Linking.openURL(`tel:${phoneNumber}`);
  };

  const sendSMS = async (phoneNumber) => {
    try {
      const isAvailable = await SMS.isAvailableAsync();
      if (isAvailable) {
        await SMS.sendSMSAsync(phoneNumber, '');
      } else {
        Linking.openURL(`sms:${phoneNumber}`);
      }
    } catch (error) {
      console.error('SMS error:', error);
      Alert.alert('Error', 'Unable to open SMS. Please try again.');
    }
  };

  const processPayment = async (rideId, amount) => {
    try {
      // Simulate payment processing (replace with actual payment gateway integration)
      console.log(`Processing payment of $${amount} for ride ${rideId}`);
      await new Promise((resolve) => setTimeout(resolve, 2000)); // Simulated delay
      Alert.alert('Payment Successful', `Payment of $${amount} has been completed.`);
      return true;
    } catch (error) {
      console.error('Payment error:', error);
      Alert.alert('Payment Failed', 'There was an issue processing the payment. Please try again.');
      return false;
    }
  };

  const handleStatusUpdate = async (newStatus) => {
    try {
      setUpdatingStatus(true);
      await updateRideStatus(ride.id, newStatus);
      
      if (newStatus === 'completed') {
        if (userRole === 'driver') {
          Alert.alert(
            'Ride Completed',
            'The ride has been completed successfully.',
            [
              {
                text: 'OK',
                onPress: () => navigation.replace('DriverHome')
              }
            ]
          );
        } else {
          // For riders, show rating prompt
          setShowRatingModal(true);
        }
      } else {
        setRide(prev => ({ ...prev, status: newStatus }));
      }
    } catch (error) {
      console.error('Error updating ride status:', error);
      Alert.alert('Error', 'Failed to update ride status. Please try again.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const renderActionButton = () => {
    if (mode === 'driver') {
      switch (rideStatus) {
        case 'accepted':
          return (
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => handleStatusUpdate('arrived')}
            >
              <Text style={styles.actionButtonText}>Arrived at Pickup</Text>
            </TouchableOpacity>
          );
        case 'arrived':
          return (
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => handleStatusUpdate('in_progress')}
            >
              <Text style={styles.actionButtonText}>Start Ride</Text>
            </TouchableOpacity>
          );
        case 'in_progress':
          return (
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => handleStatusUpdate('completed')}
            >
              <Text style={styles.actionButtonText}>Complete Ride</Text>
            </TouchableOpacity>
          );
        default:
          return null;
      }
    }
    return null; // Passenger view buttons can be added here
  };

  const renderMap = () => {
    if (!ride?.pickupLocation || !ride?.dropLocation) {
      return null;
    }

    const initialRegion = {
      latitude: ride.pickupLocation.latitude,
      longitude: ride.pickupLocation.longitude,
      latitudeDelta: 0.0922,
      longitudeDelta: 0.0421,
    };

    return (
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.select({
          ios: PROVIDER_DEFAULT,  // Use default provider for iOS
          android: PROVIDER_GOOGLE
        })}
        initialRegion={initialRegion}
        showsUserLocation={true}
        showsMyLocationButton={true}
        loadingEnabled={true}
        toolbarEnabled={false}
        customMapStyle={darkMapStyle}
      >
        {userLocation && (
          <Marker
            identifier="userMarker"
            coordinate={userLocation}
            title={mode === 'driver' ? 'Your Location' : 'Driver Location'}
            tracksViewChanges={false}
          >
            <View style={styles.userMarker}>
              <Ionicons name="car" size={24} color="#6366f1" />
            </View>
          </Marker>
        )}

        {ride.pickupLocation && (
          <Marker
            identifier="pickupMarker"
            coordinate={ride.pickupLocation}
            title="Pickup"
            tracksViewChanges={false}
          >
            <View style={styles.pickupMarker}>
              <Ionicons name="location" size={24} color="#00ff00" />
            </View>
          </Marker>
        )}

        {ride.dropLocation && (
          <Marker
            identifier="destinationMarker"
            coordinate={ride.dropLocation}
            title="Destination"
            tracksViewChanges={false}
          >
            <View style={styles.destinationMarker}>
              <Ionicons name="location" size={24} color="#ff0000" />
            </View>
          </Marker>
        )}

        {userLocation && ride.pickupLocation && ride.dropLocation && (
          <MapViewDirections
            origin={userLocation}
            destination={rideStatus === 'accepted' ? ride.pickupLocation : ride.dropLocation}
            apikey={GOOGLE_MAPS_API_KEY}
            strokeWidth={3}
            strokeColor="#6366f1"
            optimizeWaypoints={true}
            resetOnChange={false}
            timePrecision="now"
            precision="high"
            mode="DRIVING"
            onStart={(params) => {
              console.log(`Starting routing from ${params.origin} to ${params.destination}`);
            }}
            onReady={(result) => {
              if (result.coordinates && result.coordinates.length > 0) {
                setRouteCoordinates(result.coordinates);
                setEstimatedTime(Math.ceil(result.duration));
                setRemainingDistance(Math.ceil(result.distance));
                
                // Fit map to show entire route
                mapRef.current?.fitToCoordinates(result.coordinates, {
                  edgePadding: { 
                    top: 100, 
                    right: 50, 
                    bottom: 150, 
                    left: 50 
                  },
                  animated: true
                });
              }
            }}
            onError={(errorMessage) => {
              console.error('Directions error:', errorMessage);
              Alert.alert(
                'Navigation Error',
                'Unable to fetch route directions. Please try again.'
              );
            }}
          />
        )}
      </MapView>
    );
  };

  const RideProgressBar = ({ status }) => {
    const steps = [
      { id: 'accepted', label: 'Accepted', icon: 'checkmark-circle' },
      { id: 'arrived', label: 'At Pickup', icon: 'location' },
      { id: 'in_progress', label: 'In Ride', icon: 'car' },
      { id: 'completed', label: 'Completed', icon: 'flag' }
    ];
    
    const currentStepIndex = steps.findIndex(step => step.id === status);

    return (
      <View style={styles.progressContainer}>
        {steps.map((step, index) => (
          <React.Fragment key={step.id}>
            <View style={styles.stepContainer}>
              <View style={[
                styles.stepCircle,
                index <= currentStepIndex && styles.stepCircleActive,
                index === currentStepIndex && styles.stepCircleCurrent
              ]}>
                <Ionicons 
                  name={step.icon} 
                  size={20} 
                  color={index <= currentStepIndex ? '#ffffff' : '#404040'} 
                />
              </View>
              <Text style={[
                styles.stepLabel,
                index <= currentStepIndex && styles.stepLabelActive
              ]}>
                {step.label}
              </Text>
            </View>
            {index < steps.length - 1 && (
              <View style={[
                styles.progressLine,
                index < currentStepIndex && styles.progressLineActive
              ]} />
            )}
          </React.Fragment>
        ))}
      </View>
    );
  };

  const StatusBadge = ({ status }) => (
    <View style={[styles.statusBadge, getStatusStyle(status)]}>
      <Text style={styles.statusText}>{formatStatus(status)}</Text>
    </View>
  );

  const getStepIcon = (step) => {
    switch(step) {
      case 'accepted': return 'checkmark-circle';
      case 'arrived': return 'location';
      case 'in_progress': return 'car';
      case 'completed': return 'flag';
      default: return 'ellipse';
    }
  };

  const formatStepName = (step) => {
    return step.split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const getStatusStyle = (status) => {
    switch(status) {
      case 'accepted': return styles.statusAccepted;
      case 'arrived': return styles.statusArrived;
      case 'in_progress': return styles.statusInProgress;
      case 'completed': return styles.statusCompleted;
      default: return {};
    }
  };

  const formatStatus = (status) => {
    const statusMap = {
      'accepted': 'On the way',
      'arrived': 'Driver arrived',
      'in_progress': 'In ride',
      'completed': 'Completed'
    };
    return statusMap[status] || status;
  };

  const VehicleDetailsCard = ({ vehicleDetails }) => {
    if (!vehicleDetails && !ride?.vehicle) return null;
    
    // Parse vehicle details from different possible sources
    let model = '';
    let plateNumber = '';
    let color = '';
    let make = '';
    let type = 'Car';
    
    // First check if we have a vehicle object with structured data
    if (ride?.vehicle) {
      make = ride.vehicle.make || '';
      model = ride.vehicle.model || '';
      plateNumber = ride.vehicle.plateNumber || '';
      color = ride.vehicle.color || '';
      type = ride.vehicle.type || 'Car';
    } 
    // Fall back to parsing from string if needed
    else if (typeof vehicleDetails === 'string') {
      const parts = vehicleDetails.split(',');
      
      // Try to extract color, make and model from first part
      if (parts[0]) {
        const modelParts = parts[0].trim().split(' ');
        if (modelParts.length >= 3) {
          color = modelParts[0];
          make = modelParts[1];
          model = modelParts.slice(2).join(' ');
        } else {
          model = parts[0].trim();
        }
      }
      
      // Extract plate number if available
      plateNumber = parts[1]?.trim() || '';
    }
    
    // Construct a full description if we have enough info
    const fullDescription = color && make && model 
      ? `${color} ${make} ${model}`
      : model || 'Vehicle details not available';
    
    return (
      <BlurView intensity={80} style={styles.vehicleCard}>
        <View style={styles.vehicleHeader}>
          <Ionicons name="car-sport" size={20} color="#6366f1" />
          <Text style={styles.vehicleTitle}>Vehicle Details</Text>
        </View>
        
        <View style={styles.vehicleContent}>
          <View style={styles.vehicleFullDetails}>
            <Text style={styles.vehicleFullDetailsText}>{fullDescription}</Text>
          </View>
          
          <View style={styles.vehicleInfoRow}>
            <View style={styles.vehicleInfoItem}>
              <Text style={styles.vehicleInfoLabel}>Type</Text>
              <Text style={styles.vehicleInfoValue}>{type}</Text>
            </View>
            <View style={styles.vehicleInfoItem}>
              <Text style={styles.vehicleInfoLabel}>License Plate</Text>
              <Text style={styles.vehicleInfoValue}>{plateNumber || 'N/A'}</Text>
            </View>
          </View>
        </View>
      </BlurView>
    );
  };

  const renderRideDetails = () => {
    const otherParty = mode === 'driver' ? passengerInfo : driverInfo;
    
    return (
      <View style={styles.rideDetails}>
        <StatusBadge status={rideStatus} />
        <RideProgressBar status={rideStatus} />
        
        <View style={styles.etaCard}>
          <View style={styles.etaInfo}>
            <Text style={styles.etaValue}>
              {estimatedTime ? `${estimatedTime} min` : 'Calculating...'}
            </Text>
            <Text style={styles.etaLabel}>
              {rideStatus === 'accepted' ? 'to pickup' : 'to destination'}
            </Text>
          </View>
          <View style={styles.etaDivider} />
          <View style={styles.etaInfo}>
            <Text style={styles.etaValue}>
              {remainingDistance ? `${remainingDistance} km` : '--'}
            </Text>
            <Text style={styles.etaLabel}>distance</Text>
          </View>
        </View>

        {otherParty && (
          <BlurView intensity={80} style={styles.userCard}>
            <View style={styles.userInfo}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {otherParty.fullName && otherParty.fullName[0] ? otherParty.fullName[0].toUpperCase() : 'U'}
                </Text>
              </View>
              <View style={styles.userTextInfo}>
                <Text style={styles.userName}>{otherParty.fullName}</Text>
                <View style={styles.ratingContainer}>
                  <Ionicons name="star" size={16} color="#FFD700" />
                  <Text style={styles.userRating}>
                    {otherParty.rating || '4.5'} • {otherParty.totalRides || '0'} rides
                  </Text>
                </View>
              </View>
            </View>
            
            <View style={styles.actionButtons}>
              <TouchableOpacity
                style={styles.actionIcon}
                onPress={() => makePhoneCall(otherParty.phoneNumber)}
                >
                <LinearGradient
                  colors={['rgba(99, 102, 241, 0.2)', 'rgba(99, 102, 241, 0.1)']}
                  style={styles.iconGradient}
                >
                  <Ionicons name="call" size={24} color="#6366f1" />
                </LinearGradient>
                <Text style={styles.iconLabel}>Call</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.actionIcon}
                onPress={() => sendSMS(otherParty.phoneNumber)}
              >
                <LinearGradient
                  colors={['rgba(99, 102, 241, 0.2)', 'rgba(99, 102, 241, 0.1)']}
                  style={styles.iconGradient}
                >
                  <Ionicons name="chatbubble" size={24} color="#6366f1" />
                </LinearGradient>
                <Text style={styles.iconLabel}>Message</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.actionIcon}
                onPress={shareRideStatus}
              >
                <LinearGradient
                  colors={['rgba(99, 102, 241, 0.2)', 'rgba(99, 102, 241, 0.1)']}
                  style={styles.iconGradient}
                >
                  <Ionicons name="share" size={24} color="#6366f1" />
                </LinearGradient>
                <Text style={styles.iconLabel}>Share</Text>
              </TouchableOpacity>
            </View>
          </BlurView>
        )}

        {/* Show vehicle details to passenger */}
        {mode === 'passenger' && ride.vehicleDetails && rideStatus !== 'accepted' && (
          <VehicleDetailsCard vehicleDetails={ride.vehicleDetails} />
        )}

        <View style={styles.locationCard}>
          <View style={styles.locationHeader}>
            <Ionicons name="navigate" size={20} color="#6366f1" />
            <Text style={styles.locationTitle}>Route Details</Text>
          </View>
          
          <View style={styles.locationContent}>
            <View style={styles.locationPoint}>
              <View style={styles.pickupDot} />
              <Text style={styles.locationText} numberOfLines={2}>
                {ride?.pickupLocation?.address}
              </Text>
            </View>
            
            <View style={styles.routeLine} />
            
            <View style={styles.locationPoint}>
              <View style={styles.destinationDot} />
              <Text style={styles.locationText} numberOfLines={2}>
                {ride?.dropLocation?.address}
              </Text>
            </View>
          </View>
        </View>

        {renderActionButton()}
      </View>
    );
  };

  const renderRiderActions = () => {
    if (mode !== 'passenger') return null;

    switch (rideStatus) {
      case 'accepted':
        return (
          <View style={styles.riderActionContainer}>
            <View style={styles.riderActionHeader}>
              <Ionicons name="time-outline" size={24} color="#6366f1" />
              <Text style={styles.waitingText}>Driver is on the way</Text>
            </View>
            <Text style={styles.waitingSubtext}>
              Your driver is heading to your pickup location. Please be ready and keep an eye on the map.
            </Text>
            <TouchableOpacity 
              style={styles.emergencyButton}
              onPress={handleEmergency}
            >
              <Ionicons name="warning" size={24} color="#ef4444" />
              <Text style={styles.emergencyButtonText}>Emergency</Text>
            </TouchableOpacity>
          </View>
        );
      
      case 'arrived':
        // Create compact vehicle description text
        const vehicleColor = ride?.vehicle?.color || '';
        const vehicleMake = ride?.vehicle?.make || '';
        const vehicleModel = ride?.vehicle?.model || '';
        
        // Try to construct a full vehicle description
        let vehicleText = 'N/A';
        if (vehicleColor && vehicleMake && vehicleModel) {
          vehicleText = `${vehicleColor} ${vehicleMake} ${vehicleModel}`;
        } else if (vehicleMake && vehicleModel) {
          vehicleText = `${vehicleMake} ${vehicleModel}`;
        } else if (ride?.vehicleDetails) {
          // Fall back to the old format (string) if needed
          const parts = ride.vehicleDetails.split(',');
          vehicleText = parts[0]?.trim() || 'N/A';
        }
        
        // Get formatted license plate
        const licensePlate = ride?.vehicle?.plateNumber || 
                            (ride?.vehicleDetails?.split(',')[1]?.trim()) || 
                            'N/A';
        
        return (
          <View style={styles.riderActionContainer}>
            <View style={styles.riderActionHeader}>
              <Ionicons name="checkmark-circle" size={24} color="#22c55e" />
              <Text style={styles.notificationText}>Driver Has Arrived!</Text>
            </View>
            <Text style={styles.waitingSubtext}>
              Your driver is at the pickup location. Please meet them at the designated spot.
            </Text>
            
            <View style={styles.arrivalInfoCard}>
              <View style={styles.arrivalInfoRow}>
                <View style={styles.arrivalInfoItem}>
                  <Ionicons name="person" size={20} color="#6366f1" />
                  <View style={styles.arrivalInfoTextContainer}>
                    <Text style={styles.arrivalInfoLabel}>Driver</Text>
                    <Text style={styles.arrivalInfoValue}>{driverInfo?.fullName || driverInfo?.displayName || 'N/A'}</Text>
                  </View>
                </View>
                <View style={styles.arrivalInfoItem}>
                  <Ionicons name="car" size={20} color="#6366f1" />
                  <View style={styles.arrivalInfoTextContainer}>
                    <Text style={styles.arrivalInfoLabel}>Vehicle</Text>
                    <Text style={styles.arrivalInfoValue}>{vehicleText}</Text>
                  </View>
                </View>
              </View>
              
              <View style={styles.arrivalInfoRow}>
                <View style={styles.arrivalInfoItem}>
                  <Ionicons name="card" size={20} color="#6366f1" />
                  <View style={styles.arrivalInfoTextContainer}>
                    <Text style={styles.arrivalInfoLabel}>License Plate</Text>
                    <Text style={styles.arrivalInfoValue}>{licensePlate}</Text>
                  </View>
                </View>
                <View style={styles.arrivalInfoItem}>
                  <Ionicons name="star" size={20} color="#FFD700" />
                  <View style={styles.arrivalInfoTextContainer}>
                    <Text style={styles.arrivalInfoLabel}>Rating</Text>
                    <Text style={styles.arrivalInfoValue}>{driverInfo?.averageRating?.toFixed(1) || driverInfo?.rating?.toFixed(1) || 'N/A'} ★</Text>
                  </View>
                </View>
              </View>
            </View>
            
            <View style={styles.arrivalActions}>
              <TouchableOpacity 
                style={styles.confirmButton}
                onPress={() => confirmPickup()}
              >
                <Text style={styles.confirmButtonText}>Confirm Pickup</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.emergencyButton}
                onPress={handleEmergency}
              >
                <Ionicons name="warning" size={20} color="#ef4444" />
                <Text style={styles.emergencyButtonText}>Emergency</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      
      case 'in_progress':
        return (
          <View style={styles.riderActionContainer}>
            <View style={styles.riderActionHeader}>
              <Ionicons name="navigate" size={24} color="#eab308" />
              <Text style={styles.onTheWayText}>On the way to destination</Text>
            </View>
            
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>ETA</Text>
                <Text style={styles.infoValue}>{estimatedTime || '?'} min</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Distance</Text>
                <Text style={styles.infoValue}>{remainingDistance || '?'} km</Text>
              </View>
            </View>
            
            <TouchableOpacity 
              style={styles.emergencyButton}
              onPress={handleEmergency}
            >
              <Ionicons name="warning" size={24} color="#ef4444" />
              <Text style={styles.emergencyButtonText}>Emergency</Text>
            </TouchableOpacity>
          </View>
        );

      case 'completed':
        return (
          <View style={styles.rideCompleteContainer}>
            <Text style={styles.fareText}>Total Fare: ₹{fareDetails?.total || ride.estimatedFare}</Text>
            <TouchableOpacity 
              style={styles.paymentButton}
              onPress={handlePayment}
            >
              <Text style={styles.paymentButtonText}>Complete Payment</Text>
            </TouchableOpacity>
          </View>
        );

      default:
        return null;
    }
  };

  const handlePayment = async () => {
    try {
      const fareAmount = fareDetails?.total || ride.estimatedFare;
      
      navigation.navigate('PaymentScreen', {
        rideId,
        amount: fareAmount,
        onPaymentComplete: async () => {
          await updateRideStatus(rideId, 'payment_completed');
          setPaymentStatus('completed');
          
          // Navigate to rating screen
          navigation.replace('RatingScreen', {
            rideId,
            mode: 'passenger',
            otherPartyId: ride.driverId
          });
        }
      });
    } catch (error) {
      console.error('Payment error:', error);
      Alert.alert('Payment Error', 'Unable to process payment. Please try again.');
    }
  };

  const loadEmergencyContacts = async () => {
    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        setEmergencyContacts(userData.emergencyContacts || []);
      }
    } catch (error) {
      console.error('Error loading emergency contacts:', error);
    }
  };

  const sendEmergencyAlerts = async () => {
    try {
      setSendingEmergencyAlerts(true);
      const isAvailable = await SMS.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Error', 'SMS is not available on this device');
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({});
      const googleMapsUrl = `https://www.google.com/maps?q=${currentLocation.coords.latitude},${currentLocation.coords.longitude}`;
      
      const message = `EMERGENCY ALERT: Your contact is in an emergency situation during their ride.\nCurrent Location: ${googleMapsUrl}\nRide Details:\nDriver: ${driverInfo?.fullName}\nVehicle: ${ride?.vehicleDetails}\nPickup: ${ride?.pickupLocation?.address}\nDestination: ${ride?.dropLocation?.address}`;

      // Send SMS to all emergency contacts
      for (const contact of emergencyContacts) {
        try {
          await SMS.sendSMSAsync([contact.phone], message);
        } catch (error) {
          console.error(`Failed to send SMS to ${contact.name}:`, error);
        }
      }

      // Update ride status to indicate emergency
      await updateDoc(doc(db, 'rideRequests', rideId), {
        emergencyStatus: true,
        lastEmergencyAlert: new Date(),
        lastLocation: {
          latitude: currentLocation.coords.latitude,
          longitude: currentLocation.coords.longitude
        }
      });

      Alert.alert(
        'Emergency Alerts Sent',
        'Your emergency contacts have been notified with your location and ride details.'
      );
    } catch (error) {
      console.error('Error sending emergency alerts:', error);
      Alert.alert('Error', 'Failed to send emergency alerts');
    } finally {
      setSendingEmergencyAlerts(false);
      setShowingSosModal(false);
    }
  };

  const handleEmergency = () => {
    if (emergencyContacts.length === 0) {
      Alert.alert(
        'No Emergency Contacts',
        'Would you like to add emergency contacts first?',
        [
          {
            text: 'Add Contacts',
            onPress: () => navigation.navigate('EmergencyContacts')
          },
          {
            text: 'Cancel',
            style: 'cancel'
          }
        ]
      );
      return;
    }

    setShowingSosModal(true);
  };

  const confirmPickup = () => {
    Alert.alert(
      'Confirm Pickup',
      'Are you ready to start the ride?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Start Ride',
          style: 'default',
          onPress: () => handleStatusUpdate('in_progress')
        }
      ]
    );
  };

  const renderDriverActions = () => {
    if (mode !== 'driver') return null;

    switch (rideStatus) {
      case 'accepted':
        return (
          <View style={styles.driverActionContainer}>
            <View style={styles.driverActionHeader}>
              <Ionicons name="navigate" size={24} color="#6366f1" />
              <Text style={styles.driverActionText}>Heading to Pickup</Text>
            </View>
            
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>ETA</Text>
                <Text style={styles.infoValue}>{estimatedTime || '?'} min</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Distance</Text>
                <Text style={styles.infoValue}>{remainingDistance || '?'} km</Text>
              </View>
            </View>
            
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => confirmArrival()}
            >
              <Text style={styles.actionButtonText}>Arrived at Pickup</Text>
            </TouchableOpacity>
          </View>
        );
        
      case 'arrived':
        return (
          <View style={styles.driverActionContainer}>
            <View style={styles.driverActionHeader}>
              <Ionicons name="checkmark-circle" size={24} color="#22c55e" />
              <Text style={styles.driverActionText}>Waiting for Passenger</Text>
            </View>
            
            <Text style={styles.driverNoteText}>
              The passenger has been notified of your arrival. Please wait at the pickup location.
            </Text>
            
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => confirmStartRide()}
            >
              <Text style={styles.actionButtonText}>Start Ride</Text>
            </TouchableOpacity>
          </View>
        );
        
      case 'in_progress':
        return (
          <View style={styles.driverActionContainer}>
            <View style={styles.driverActionHeader}>
              <Ionicons name="navigate" size={24} color="#eab308" />
              <Text style={styles.driverActionText}>On the way to Destination</Text>
            </View>
            
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>ETA</Text>
                <Text style={styles.infoValue}>{estimatedTime || '?'} min</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Distance</Text>
                <Text style={styles.infoValue}>{remainingDistance || '?'} km</Text>
              </View>
            </View>
            
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => confirmCompleteRide()}
            >
              <Text style={styles.actionButtonText}>Complete Ride</Text>
            </TouchableOpacity>
          </View>
        );
      
      case 'awaiting_cash_payment':
        return (
          <View style={styles.rideCompleteContainer}>
            <Text style={styles.fareText}>Collect Cash: ₹{ride.paymentAmount}</Text>
            <TouchableOpacity 
              style={styles.confirmButton}
              onPress={() => handleCashPaymentConfirmation()}
            >
              <Text style={styles.confirmButtonText}>Confirm Cash Received</Text>
            </TouchableOpacity>
          </View>
        );
        
      default:
        return null;
    }
  };

  const handleCashPaymentConfirmation = async () => {
    try {
      // Update payment status
      await updateDoc(doc(db, 'rideRequests', rideId), {
        status: 'payment_completed',
        paymentStatus: 'completed'
      });

      // Show confirmation and navigate directly to driver home (no rating needed)
      Alert.alert(
        'Payment Confirmed',
        'Cash payment has been confirmed. Ride completed successfully.',
        [
          {
            text: 'Done',
            onPress: () => navigation.replace('DriverHome')
          }
        ]
      );
    } catch (error) {
      console.error('Error confirming payment:', error);
      Alert.alert('Error', 'Failed to confirm payment. Please try again.');
    }
  };

  const confirmArrival = () => {
    Alert.alert(
      'Confirm Arrival',
      'Have you arrived at the pickup location?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Confirm Arrival',
          style: 'default',
          onPress: () => handleStatusUpdate('arrived')
        }
      ]
    );
  };

  const confirmStartRide = () => {
    Alert.alert(
      'Start Ride',
      'Is the passenger in your vehicle and ready to start the journey?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Start Ride',
          style: 'default',
          onPress: () => handleStatusUpdate('in_progress')
        }
      ]
    );
  };

  const confirmCompleteRide = () => {
    Alert.alert(
      'Complete Ride',
      'Have you arrived at the destination and completed the ride?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Complete Ride',
          style: 'default',
          onPress: async () => {
            try {
              await updateRideStatus(rideId, 'completed');
              
              // Navigate back to driver home screen
              Alert.alert(
                'Ride Completed',
                'The ride has been successfully completed.',
                [
                  {
                    text: 'OK',
                    onPress: () => navigation.replace('DriverHome')
                  }
                ]
              );
            } catch (error) {
              console.error('Error completing ride:', error);
              Alert.alert('Error', 'Failed to complete ride. Please try again.');
            }
          }
        }
      ]
    );
  };

  const renderBottomSheet = () => (
    <>
      <Animated.View style={[styles.bottomSheetContainer, bottomSheetAnimatedStyle]}>
        <BlurView intensity={80} style={styles.bottomSheet}>
          <View style={styles.pullBar} />
          <ScrollView 
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            bounces={true}
            contentContainerStyle={styles.scrollViewContent}
          >
            <View style={styles.rideInfo}>
              <Text style={styles.rideStatus}>
                {rideStatus.charAt(0).toUpperCase() + rideStatus.slice(1).replace('_', ' ')}
              </Text>
              {renderRideDetails()}
            </View>
          </ScrollView>
        </BlurView>
      </Animated.View>
      
      <TouchableOpacity
        onPress={toggleBottomSheet}
        style={styles.floatingButton}
      >
        <Animated.View style={[styles.floatingButtonContent, floatingButtonAnimatedStyle]}>
          <Ionicons name="add" size={24} color="#FFFFFF" />
        </Animated.View>
      </TouchableOpacity>
    </>
  );

  const SosModal = () => (
    <Modal
      visible={showingSosModal}
      transparent
      animationType="fade"
    >
      <View style={styles.modalOverlay}>
        <BlurView intensity={80} style={styles.sosModalContent}>
          <View style={styles.sosHeader}>
            <Ionicons name="warning" size={48} color="#ef4444" />
            <Text style={styles.sosTitle}>Emergency SOS</Text>
          </View>

          <Text style={styles.sosDescription}>
            This will alert your emergency contacts with your current location and ride details.
          </Text>

          {emergencyContacts.length > 0 ? (
            <View style={styles.contactsList}>
              <Text style={styles.contactsTitle}>Will notify:</Text>
              {emergencyContacts.map((contact, index) => (
                <View key={index} style={styles.contactItem}>
                  <Ionicons name="person" size={20} color="#6366f1" />
                  <Text style={styles.contactName}>{contact.name}</Text>
                </View>
              ))}
            </View>
          ) : (
            <TouchableOpacity
              style={styles.addContactsButton}
              onPress={() => {
                setShowingSosModal(false);
                navigation.navigate('EmergencyContacts');
              }}
            >
              <Text style={styles.addContactsText}>Add Emergency Contacts</Text>
            </TouchableOpacity>
          )}

          <View style={styles.sosButtons}>
            <TouchableOpacity
              style={[styles.sosButton, styles.cancelButton]}
              onPress={() => setShowingSosModal(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.sosButton, styles.confirmButton]}
              onPress={sendEmergencyAlerts}
              disabled={sendingEmergencyAlerts || emergencyContacts.length === 0}
            >
              {sendingEmergencyAlerts ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.confirmButtonText}>Send SOS</Text>
              )}
            </TouchableOpacity>
          </View>
        </BlurView>
      </View>
    </Modal>
  );

  return (
    <View style={styles.container}>
      {loading || !ride ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : (
        <>
          {renderMap()}
          {renderBottomSheet()}
          {mode === 'passenger' && renderRiderActions()}
          {mode === 'driver' && renderDriverActions()}
          <SosModal />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  bottomSheet: {
    flex: 1,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  scrollView: {
    flex: 1,
  },
  scrollViewContent: {
    padding: 20,
    paddingBottom: 40,
  },
  pullBar: {
    width: 40,
    height: 4,
    backgroundColor: '#ffffff',
    borderRadius: 2,
    alignSelf: 'center',
    marginVertical: 12,
    opacity: 0.3,
  },
  bottomSheetContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: BOTTOM_SHEET_MAX_HEIGHT,
    backgroundColor: 'transparent',
    zIndex: 999,
  },
  rideInfo: {
    alignItems: 'center',
  },
  rideStatus: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  actionButton: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    paddingHorizontal: 24,
    paddingVertical: 16, // Increased from 12
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    marginTop: 16, // Added margin top
    marginBottom: 20, // Added margin bottom
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  userMarker: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 8,
  },
  pickupMarker: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 4,
  },
  destinationMarker: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 4,
  },
  rideDetails: {
    width: '100%',
  },
  etaCard: {
    flexDirection: 'row',
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  etaInfo: {
    flex: 1,
    alignItems: 'center',
  },
  etaValue: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '700',
  },
  etaLabel: {
    color: '#9ca3af',
    fontSize: 14,
    marginTop: 4,
  },
  etaDivider: {
    width: 1,
    backgroundColor: '#404040',
    marginHorizontal: 16,
  },
  userCard: {
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
  },
  userTextInfo: {
    flex: 1,
  },
  userName: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  userRating: {
    color: '#9ca3af',
    fontSize: 14,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  actionIcon: {
    alignItems: 'center',
  },
  iconGradient: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  iconLabel: {
    color: '#ffffff',
    fontSize: 12,
  },
  locationCard: {
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  locationTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  locationContent: {
    paddingLeft: 8,
  },
  locationPoint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 8,
  },
  pickupDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    marginRight: 12,
  },
  destinationDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ef4444',
    marginRight: 12,
  },
  routeLine: {
    width: 2,
    height: 30,
    backgroundColor: '#404040',
    marginLeft: 5,
  },
  locationText: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 20,
  },
  floatingButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: FLOATING_BUTTON_SIZE,
    height: FLOATING_BUTTON_SIZE,
    borderRadius: FLOATING_BUTTON_SIZE / 2,
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    zIndex: 1000,
  },
  floatingButtonContent: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 24,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 16,
    padding: 16,
  },
  stepContainer: {
    alignItems: 'center',
    width: 70,
  },
  stepCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#282828',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  stepCircleActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
  },
  stepCircleCurrent: {
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  stepLabel: {
    color: '#404040',
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '600',
  },
  stepLabelActive: {
    color: '#ffffff',
  },
  progressLine: {
    flex: 1,
    height: 3,
    backgroundColor: '#282828',
    marginHorizontal: 4,
  },
  progressLineActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    alignSelf: 'flex-start',
    marginBottom: 16,
  },
  statusAccepted: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  statusArrived: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
  },
  statusInProgress: {
    backgroundColor: 'rgba(234, 179, 8, 0.1)',
  },
  statusCompleted: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
  },
  statusText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  riderActionContainer: {
    position: 'absolute',
    bottom: BOTTOM_SHEET_MIN_HEIGHT + 20,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
    borderRadius: 16,
    padding: 16,
    zIndex: 1000,
  },
  emergencyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    padding: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  emergencyButtonText: {
    color: '#ef4444',
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
  },
  waitingText: {
    color: '#ffffff',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 8,
  },
  notificationText: {
    color: '#22c55e',
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  confirmButton: {
    backgroundColor: '#22c55e',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  rideCompleteContainer: {
    position: 'absolute',
    bottom: BOTTOM_SHEET_MIN_HEIGHT + 20,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
    borderRadius: 16,
    padding: 20,
    zIndex: 1000,
  },
  fareText: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 16,
  },
  paymentButton: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  paymentButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sosModalContent: {
    backgroundColor: '#282828',
    borderRadius: 16,
    padding: 20,
    width: '90%',
    maxWidth: 400,
  },
  sosHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  sosTitle: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '700',
    marginTop: 12,
  },
  sosDescription: {
    color: '#9ca3af',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
  },
  contactsList: {
    marginBottom: 20,
  },
  contactsTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  contactName: {
    color: '#ffffff',
    fontSize: 16,
    marginLeft: 8,
  },
  addContactsButton: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 20,
  },
  addContactsText: {
    color: '#6366f1',
    fontSize: 16,
    fontWeight: '600',
  },
  sosButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  sosButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#404040',
  },
  confirmButton: {
    backgroundColor: '#ef4444',
  },
  cancelButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  vehicleCard: {
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  vehicleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  vehicleTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  vehicleContent: {
    paddingLeft: 4,
  },
  vehicleFullDetails: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  vehicleFullDetailsText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  vehicleInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  vehicleInfoItem: {
    flex: 1,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 12,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  vehicleInfoLabel: {
    color: '#9ca3af',
    fontSize: 12,
    marginBottom: 2,
  },
  vehicleInfoValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  driverActionContainer: {
    position: 'absolute',
    bottom: BOTTOM_SHEET_MIN_HEIGHT + 20,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
    borderRadius: 16,
    padding: 16,
    zIndex: 1000,
  },
  driverActionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  driverActionText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  driverNoteText: {
    color: '#9ca3af',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  riderActionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  waitingSubtext: {
    color: '#9ca3af',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  quickInfoCard: {
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  quickInfoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  quickInfoText: {
    color: '#ffffff',
    fontSize: 14,
    marginLeft: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  infoItem: {
    alignItems: 'center',
    flex: 1,
  },
  infoLabel: {
    color: '#9ca3af',
    fontSize: 12,
    marginBottom: 4,
  },
  infoValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  onTheWayText: {
    color: '#eab308',
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  arrivalInfoCard: {
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  arrivalInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  arrivalInfoItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 12,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  arrivalInfoTextContainer: {
    marginLeft: 8,
  },
  arrivalInfoLabel: {
    color: '#9ca3af',
    fontSize: 12,
    marginBottom: 2,
  },
  arrivalInfoValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  arrivalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  confirmButton: {
    flex: 1,
    backgroundColor: '#22c55e',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  confirmButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  emergencyButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  emergencyButtonText: {
    color: '#ef4444',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default ActiveRideScreen;