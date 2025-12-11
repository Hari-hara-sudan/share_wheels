import 'react-native-get-random-values';
import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, StatusBar, Alert, Keyboard, Image } from 'react-native';
import MapView, { PROVIDER_GOOGLE, Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import MapViewDirections from 'react-native-maps-directions';
import { Platform, KeyboardAvoidingView } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { createRideRequest } from '../services/firebase';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view'; // Add this import

const { width, height } = Dimensions.get('window');
const GOOGLE_MAPS_API_KEY = 'AIzaSyBlMciVfNGMCXvdfjULDu8dQ270_7sv57w';

const HomeScreen = ({ navigation }) => {
  const pickupRef = useRef(null);
  const destinationRef = useRef(null);
  const { user } = useAuth(); // Add this
  const [location, setLocation] = useState({
    coords: {
      latitude: 12.9716,  // Default to Chennai coordinates
      longitude: 77.5946, // or any default location
      latitudeDelta: 0.0922,
      longitudeDelta: 0.0421,
    }
  });
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [showRideOptions, setShowRideOptions] = useState(false);
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [pickupCoords, setPickupCoords] = useState(null);
  const [destinationCoords, setDestinationCoords] = useState(null);
  const mapRef = useRef(null);
  const [selectedRide, setSelectedRide] = useState(null);
  const [isDraggingPin, setIsDraggingPin] = useState(false);
  const [tempMarkerCoords, setTempMarkerCoords] = useState(null);
  const [distance, setDistance] = useState(0);
  const [isLoading, setIsLoading] = useState(false); // Add loading state
  const [duration, setDuration] = useState(0); // Add duration state
  const [keyboardVisible, setKeyboardVisible] = useState(false); // Add this state
  const [rideDetails, setRideDetails] = useState(null);
  const [isWaitingForDriver, setIsWaitingForDriver] = useState(false);
  const [selectedRideType, setSelectedRideType] = useState(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [isSearchingDrivers, setIsSearchingDrivers] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Location permission is required');
        return;
      }

      let location = await Location.getCurrentPositionAsync({});
      setLocation(location);
    })();
  }, []);

  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const keyboardDidHideListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );

    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, []);

  const getCurrentLocation = async () => {
    try {
      setIsLoadingLocation(true);
      let { status } = await Location.requestForegroundPermissionsAsync();
      
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Location permission is required');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const address = await Location.reverseGeocodeAsync({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude
      });

      if (address[0]) {
        const currentAddress = `${address[0].street}, ${address[0].city}`;
        setPickup(currentAddress);
      }
    } catch (error) {
      Alert.alert('Error', 'Could not get current location');
    } finally {
      setIsLoadingLocation(false);
    }
  };

  const useCurrentLocation = async () => {
    try {
      setIsLoadingLocation(true);
      
      // Check permissions first
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Please enable location services to use this feature',
          [
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
            { text: 'Cancel', style: 'cancel' }
          ]
        );
        return;
      }
  
      // Get current position with high accuracy
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
        maximumAge: 10000,
        timeout: 5000
      });
  
      if (location) {
        // Get address from coordinates
        const [addressInfo] = await Location.reverseGeocodeAsync({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude
        });
  
        if (addressInfo) {
          // Format the address
          const currentAddress = [
            addressInfo.street,
            addressInfo.district,
            addressInfo.city,
            addressInfo.region
          ]
            .filter(Boolean)
            .join(', ');
  
          // Update state
          setPickupCoords({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude
          });
          
          setPickup(currentAddress);
          
          // Update the input field
          if (pickupRef.current) {
            pickupRef.current.setAddressText(currentAddress);
          }
  
          // Animate map to new location
          mapRef.current?.animateToRegion({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
          }, 1000);
        }
      }
    } catch (error) {
      console.error('Location error:', error);
      Alert.alert(
        'Location Error',
        'Unable to fetch your current location. Please try again or enter manually.'
      );
    } finally {
      setIsLoadingLocation(false);
    }
  };

  const handleSearch = () => {
    if (pickup && destination) {
      console.log('Searching for rides...', { pickup, destination });
      setShowRideOptions(true);
      // Add any additional search logic here
    }
  };

  const fitToMarkers = () => {
    if (pickupCoords && destinationCoords && mapRef.current) {
      mapRef.current.fitToCoordinates(
        [pickupCoords, destinationCoords],
        {
          edgePadding: { top: 100, right: 100, bottom: 100, left: 100 },
          animated: true,
        }
      );
    }
  };

  const handleConfirmRide = () => {
    // Handle ride confirmation logic here
  };

  const calculateDistance = (pickupCoords, destinationCoords) => {
    // Calculate distance logic here
    return 0;
  };

  const calculateDuration = (pickupCoords, destinationCoords) => {
    // Calculate duration logic here
    return 0;
  };

  const getTimeOfDay = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'evening';
  };

  const handleMapPress = (event) => {
    if (isDraggingPin) {
      const { latitude, longitude } = event.nativeEvent.coordinate;
      setTempMarkerCoords({ latitude, longitude });
    }
  };

  const confirmPinLocation = async () => {
    if (tempMarkerCoords) {
      try {
        const address = await Location.reverseGeocodeAsync(tempMarkerCoords);
        if (address[0]) {
          const locationStr = `${address[0].street || ''}, ${address[0].city}`;
          setPickup(locationStr);
          setPickupCoords(tempMarkerCoords);
        }
      } catch (error) {
        console.error('Error getting address:', error);
      }
      setIsDraggingPin(false);
      setTempMarkerCoords(null);
    }
  };

  const calculateFare = (distance) => {
    const baseRate = 50; // Base fare in INR
    const perKmRate = 12; // Rate per kilometer
    return Math.round(baseRate + (distance * perKmRate));
  };

  const handleBookRide = async () => {
    if (!pickupCoords || !destinationCoords) {
      Alert.alert('Error', 'Please select both pickup and destination locations');
      return;
    }
  
    if (!distance) {
      Alert.alert('Error', 'Unable to calculate ride distance. Please try again.');
      return;
    }
  
    try {
      setIsLoading(true);
      setIsWaitingForDriver(true);
      
      const requestData = {
        passengerId: user.uid,
        passengerName: user.fullName,
        pickupLocation: {
          latitude: pickupCoords.latitude,
          longitude: pickupCoords.longitude,
          address: pickup
        },
        dropLocation: {
          latitude: destinationCoords.latitude,
          longitude: destinationCoords.longitude,
          address: destination
        },
        estimatedFare: calculateFare(distance),
        distanceKm: distance,
        durationMin: duration,
        status: 'pending',
        timestamp: new Date().toISOString(),
        rideType: selectedRide?.type || 'CarPool'
      };
  
      const rideId = await createRideRequest(requestData);
      
      // Navigate directly to ActiveRideScreen
      navigation.replace('ActiveRideScreen', { 
        rideId,
        mode: 'passenger'
      });
  
    } catch (error) {
      console.error('Booking error:', error);
      Alert.alert('Booking Failed', 'Unable to create ride request. Please try again.');
      setIsWaitingForDriver(false);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Add this helper function
  const getDirectionsData = (origin, destination) => {
    return new Promise((resolve) => {
      const directionsService = new google.maps.DirectionsService();
      directionsService.route(
        {
          origin: new google.maps.LatLng(origin.latitude, origin.longitude),
          destination: new google.maps.LatLng(destination.latitude, destination.longitude),
          travelMode: google.maps.TravelMode.DRIVING,
        },
        (result, status) => {
          if (status === 'OK') {
            resolve({
              distance: result.routes[0].legs[0].distance.value / 1000, // Convert to km
              duration: result.routes[0].legs[0].duration.value / 60 // Convert to minutes
            });
          } else {
            resolve(null);
          }
        }
      );
    });
  };

  const handleError = (error) => {
    setError(error);
    Alert.alert(
      'Error',
      error.message,
      [{ text: 'OK', onPress: () => setError(null) }]
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.select({
          ios: undefined, // Change from PROVIDER_DEFAULT to undefined for iOS
          android: PROVIDER_GOOGLE
        })}
        initialRegion={{
          latitude: location?.coords?.latitude || 12.9716,
          longitude: location?.coords?.longitude || 77.5946,
          latitudeDelta: 0.0922,
          longitudeDelta: 0.0421,
        }}
        showsUserLocation
        showsMyLocationButton
        loadingEnabled
        loadingBackgroundColor="#000000"
        loadingIndicatorColor="rgba(99, 102, 241, 0.2)"
        onMapReady={() => {
          console.log('Map is ready');
        }}
        onError={(error) => {
          console.error('Map error:', error);
        }}
      >
        {pickupCoords && (
          <Marker
            key="pickup"
            coordinate={pickupCoords}
            title="Pickup"
            tracksViewChanges={false}
            identifier="pickup" // Add identifier for iOS
          >
            <View style={styles.markerContainer}>
              <View style={styles.pickupMarker}>
                <Ionicons name="location" size={24} color="rgba(99, 102, 241, 0.2)" />
              </View>
            </View>
          </Marker>
        )}
        {destinationCoords && (
          <Marker
            key="destination"
            coordinate={destinationCoords}
            title="Destination"
            tracksViewChanges={false}
            identifier="destination" // Add identifier for iOS
          >
            <View style={styles.markerContainer}>
              <View style={styles.destinationMarker}>
                <Ionicons name="location" size={24} color="rgba(99, 102, 241, 0.2)" />
              </View>
            </View>
          </Marker>
        )}
        {pickupCoords && destinationCoords && (
          <MapViewDirections
            origin={pickupCoords}
            destination={destinationCoords}
            apikey={GOOGLE_MAPS_API_KEY}
            strokeWidth={3}
            strokeColor="rgba(99, 102, 241, 0.2)"
            onReady={result => {
              fitToMarkers();
              const roundedDistance = Math.round(result.distance);
              const roundedDuration = Math.round(result.duration);
              const estimatedFare = calculateFare(roundedDistance);
              
              setDistance(roundedDistance);
              setDuration(roundedDuration);
              setRideDetails({
                distance: roundedDistance,
                duration: roundedDuration,
                fare: estimatedFare
              });
            }}
          />
        )}
        {tempMarkerCoords && (
          <Marker
            coordinate={tempMarkerCoords}
            title="Selected Location"
            pinColor="#yellow"
          />
        )}
      </MapView>

      {isDraggingPin && (
        <TouchableOpacity 
          style={styles.confirmPinButton}
          onPress={confirmPinLocation}
        >
          <Text style={styles.confirmPinText}>Confirm Location</Text>
        </TouchableOpacity>
      )}

      <BlurView 
        intensity={80} 
        style={[
          styles.bottomSheet,
          keyboardVisible && styles.bottomSheetWithKeyboard
        ]}
      >
        <KeyboardAwareScrollView
          bounces={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          enableOnAndroid={true}
          enableAutomaticScroll={true}
          extraHeight={150}
        >
          <View style={styles.handle} />
          
          <View style={styles.headerContainer}>
            <Text style={styles.welcomeText}>Good {getTimeOfDay()}</Text>
            <Text style={styles.title}>Book a ride</Text>
          </View>

          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <View style={styles.iconContainer}>
                <View style={styles.locationIcon}>
                  <View style={styles.pickupIcon}>
                    <Ionicons name="location" size={12} color="rgba(99, 102, 241, 0.2)" />
                  </View>
                  <View style={styles.dashedLine} />
                  <View style={styles.destinationIcon}>
                    <Ionicons name="location" size={12} color="rgba(99, 102, 241, 0.2)" />
                  </View>
                </View>
              </View>
              
              <View style={styles.inputs}>
                {/* Pickup input */}
                <View style={{ zIndex: 3 }}> 
                  <GooglePlacesAutocomplete
                    placeholder='Enter pickup location'
                    ref={(ref) => (pickupRef.current = ref)} // Add this
                    renderDescription={data => (
                      <Text style={styles.suggestionText}>{data.description}</Text>
                    )}
                    textInputProps={{
                      placeholderTextColor: '#ffffff',
                      selectionColor: '#ffffff',
                      value: pickup, // Add this
                      onChangeText: text => setPickup(text), // Add this
                    }}
                    enablePoweredByContainer={false}
                    fetchDetails={true}
                    listViewDisplayed="auto"
                    styles={{
                      ...styles.googlePlacesInput,
                      predefinedPlacesDescription: {
                        color: '#ffffff'
                      },
                      row: {
                        ...styles.googlePlacesInput.row,
                        height: 44,
                      }
                    }}
                    onPress={(data, details = null) => {
                      if (details) {
                        const { lat, lng } = details.geometry.location;
                        setPickupCoords({ latitude: lat, longitude: lng });
                        setPickup(data.description);
                        // Clear the text input after selection
                        pickupRef.current?.setAddressText(data.description);
                      }
                    }}
                    query={{
                      key: GOOGLE_MAPS_API_KEY,
                      language: 'en',
                      components: 'country:in',
                    }}
                  />
                </View>
                
                <View style={styles.separator} />
                
                {/* Destination input */}
                <View style={{ zIndex: 2 }}> 
                  <GooglePlacesAutocomplete
                    placeholder='Where to?'
                    ref={(ref) => (destinationRef.current = ref)} // Add this
                    renderDescription={data => (
                      <Text style={styles.suggestionText}>{data.description}</Text>
                    )}
                    textInputProps={{
                      placeholderTextColor: '#ffffff',
                      selectionColor: '#ffffff',
                      value: destination, // Add this
                      onChangeText: text => setDestination(text), // Add this
                    }}
                    enablePoweredByContainer={false}
                    fetchDetails={true}
                    listViewDisplayed="auto"
                    styles={{
                      ...styles.googlePlacesInput,
                      predefinedPlacesDescription: {
                        color: '#ffffff'
                      },
                      row: {
                        ...styles.googlePlacesInput.row,
                        height: 44,
                      }
                    }}
                    onPress={(data, details = null) => {
                      if (details) {
                        const { lat, lng } = details.geometry.location;
                        setDestinationCoords({ latitude: lat, longitude: lng });
                        setDestination(data.description);
                        // Clear the text input after selection
                        destinationRef.current?.setAddressText(data.description);
                      }
                    }}
                    query={{
                      key: GOOGLE_MAPS_API_KEY,
                      language: 'en',
                      components: 'country:in',
                    }}
                  />
                </View>
              </View>
            </View>
          </View>

          {/* Current Location Button */}
          <TouchableOpacity 
            style={[
              styles.currentLocationButton,
              isLoadingLocation && styles.currentLocationButtonDisabled
            ]}
            onPress={useCurrentLocation}
            disabled={isLoadingLocation}
          >
            {isLoadingLocation ? (
              <ActivityIndicator size="small" color="rgba(99, 102, 241, 0.2)" />
            ) : (
              <>
                <Ionicons name="locate" size={20} color="rgba(99, 102, 241, 0.2)" />
                <Text style={styles.currentLocationText}>Use Current Location</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Ride Details Card */}
          {rideDetails && (
            <View style={styles.rideDetailsCard}>
              <View style={styles.rideDetailItem}>
                <Ionicons name="time-outline" size={20} color="rgba(99, 102, 241, 0.2)" />
                <Text style={styles.rideDetailText}>
                  {rideDetails.duration} min
                </Text>
              </View>
              <View style={styles.rideDetailItem}>
                <Ionicons name="map-outline" size={20} color="rgba(99, 102, 241, 0.2)" />
                <Text style={styles.rideDetailText}>
                  {rideDetails.distance} km
                </Text>
              </View>
              <View style={styles.rideDetailItem}>
                <Ionicons name="cash-outline" size={20} color="rgba(99, 102, 241, 0.2)" />
                <Text style={styles.rideDetailText}>
                  ₹{rideDetails.fare}
                </Text>
              </View>
            </View>
          )}

          {/* Waiting for Driver Overlay */}
          {isWaitingForDriver && (
            <View style={styles.waitingOverlay}>
              <ActivityIndicator size="large" color="rgba(99, 102, 241, 0.2)" />
              <Text style={styles.waitingText}>Finding your driver...</Text>
              <Text style={styles.waitingSubtext}>This usually takes 2-3 minutes</Text>
            </View>
          )}

          {isLoadingRoute && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="rgba(99, 102, 241, 0.2)" />
              <Text style={styles.loadingText}>Calculating route...</Text>
            </View>
          )}

          <TouchableOpacity 
            style={[
              styles.bookButton,
              (!pickup || !destination || isLoading) && styles.bookButtonDisabled
            ]}
            onPress={handleBookRide}
            disabled={!pickup || !destination || isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.bookButtonText}>Book Ride</Text>
            )}
          </TouchableOpacity>
        </KeyboardAwareScrollView>
      </BlurView>

      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error.message}</Text>
        </View>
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
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: height * 0.9, // Increased max height
  },
  bottomSheetWithKeyboard: {
    height: height * 0.7, // Adjust the height when the keyboard is visible
  },
  scrollContent: {
    padding: 20,
    flexGrow: 1, // Added to allow content to grow
  },
  headerContainer: {
    marginBottom: 24,
  },
  welcomeText: {
    color: '#6366f1',
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '700',
    marginTop: 4,
  },
  inputContainer: {
    backgroundColor: '#282828',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    zIndex: 1, // Add this to ensure autocomplete shows above other elements
    height: Platform.select({ // Changed from minHeight to height
      ios: height * 0.17,
      android: height * 0.2
    }),
    overflow: 'visible', // Changed from 'hidden' to 'visible'
  },
  inputWrapper: {
    flexDirection: 'row',
  },
  iconContainer: {
    width: 28, // Updated width
    alignItems: 'center',
    marginRight: 12,
    paddingVertical: 4, // Added padding
  },
  locationIcon: {
    alignItems: 'center',
    height: '100%',
    flexDirection: 'column', // Updated flexDirection
  },
  pickupIcon: {
    width: 20, // Updated width
    height: 20, // Updated height
    borderRadius: 10, // Updated borderRadius
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashedLine: {
    height: 50, // Updated height
    width: 1, // Updated width
    backgroundColor: '#6366f1',
    marginVertical: 2, // Updated marginVertical
    opacity: 0.3, // Added opacity
  },
  destinationIcon: {
    width: 20, // Updated width
    height: 20, // Updated height
    borderRadius: 10, // Updated borderRadius
    backgroundColor: 'rgba(255, 68, 68, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputs: {
    flex: 1,
    zIndex: 2, // Add this to ensure autocomplete shows above other elements
  },
  input: {
    paddingVertical: 12,
    paddingHorizontal: 0,
    color: '#ffffff',
    fontSize: 16,
  },
  inputText: {
    color: '#ffffff',
    fontSize: 16,
  },
  separator: {
    height: 1,
    backgroundColor: '#404040',
    marginVertical: 8,
  },
  bookButton: {
    backgroundColor: '#6366f1',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
    elevation: 3, // Add shadow for Android
    shadowColor: '#6366f1', // Add shadow for iOS
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  bookButtonDisabled: {
    backgroundColor: '#4B4B4B',
    elevation: 0,
    shadowOpacity: 0,
  },
  bookButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  googlePlacesInput: {
    container: {
      flex: 0,
      zIndex: 2,
      position: 'relative',
    },
    textInput: {
      color: '#ffffff',
      fontSize: 16,
      backgroundColor: 'transparent',
      height: 40,
      marginBottom: 0, // Removed iOS-specific margin
      placeholderTextColor: 'rgba(255, 255, 255, 0.6)',
      fontWeight: '500', // Add this
    },
    textInputContainer: {
      backgroundColor: 'transparent',
      borderTopWidth: 0,
      borderBottomWidth: 0,
    },
    listView: {
      position: 'absolute',
      top: 45,
      left: 0,
      right: 0,
      backgroundColor: '#282828',
      borderRadius: 12,
      maxHeight: height * 0.25, // Adjusted maxHeight
      zIndex: 5, // Higher z-index
      elevation: 3, // Added for Android
    },
    row: {
      backgroundColor: 'transparent',
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    description: {
      color: '#ffffff'
    },
    separator: {
      height: 1,
      backgroundColor: '#404040',
    },
    poweredContainer: {
      display: 'none'
    }
  },
  suggestionText: {
    color: '#ffffff',
  },
  currentLocationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderRadius: 12,
    marginBottom: 16,
  },
  currentLocationButtonDisabled: {
    backgroundColor: 'rgba(99, 102, 241, 0.3)',
    opacity: 0.7,
  },
  currentLocationText: {
    color: '#6366f1',
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '500',
  },
  rideDetailsCard: {
    backgroundColor: '#282828',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  rideDetailItem: {
    alignItems: 'center',
  },
  rideDetailText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 4,
  },
  waitingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  waitingText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
  },
  waitingSubtext: {
    color: '#9ca3af',
    fontSize: 14,
    marginTop: 8,
  },
  markerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
  },
  pickupMarker: {
    backgroundColor: '#ffffff',
    padding: 8,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#00ff00',
  },
  destinationMarker: {
    backgroundColor: '#ffffff',
    padding: 8,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#ff0000',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  loadingText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
  },
  errorContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  errorText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
  },
  searchingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  searchingText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  searchingSubtext: {
    color: '#9ca3af',
    fontSize: 14,
    marginTop: 8,
  },
});

const QuickActionButton = ({ icon, label }) => (
  <TouchableOpacity style={styles.quickAction}>
    <View style={styles.quickActionIcon}>
      <Ionicons name={icon} size={24} color="rgba(99, 102, 241, 0.2)" />
    </View>
    <Text style={styles.quickActionLabel}>{label}</Text>
  </TouchableOpacity>
);

const RideTypeSelector = () => {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      {rideTypes.map((type) => (
        <TouchableOpacity 
          key={type.id}
          onPress={() => setSelectedRideType(type)}
          style={[
            styles.rideTypeCard,
            selectedRideType?.id === type.id && styles.selectedRideType
          ]}
        >
          <Image source={type.icon} style={styles.rideTypeIcon} />
          <Text style={styles.rideTypeName}>{type.name}</Text>
          <Text style={styles.rideTypePrice}>₹{calculateTypePrice(type)}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

// Add fare breakdown component
const FareBreakdown = () => {
  return (
    <View style={styles.fareBreakdown}>
      <Text style={styles.fareBreakdownTitle}>Fare Breakdown</Text>
      <View style={styles.fareItem}>
        <Text>Base fare</Text>
        <Text>₹{baseFare}</Text>
      </View>
      <View style={styles.fareItem}>
        <Text>Distance ({distance} km)</Text>
        <Text>₹{distanceFare}</Text>
      </View>
      <View style={styles.fareItem}>
        <Text>Time ({duration} min)</Text>
        <Text>₹{timeFare}</Text>
      </View>
      <View style={styles.totalFare}>
        <Text style={styles.totalFareText}>Total</Text>
        <Text style={styles.totalFareAmount}>₹{totalFare}</Text>
      </View>
    </View>
  );
};

// Modify the SearchingDrivers component to handle missing animation
const SearchingDrivers = () => {
  return (
    <BlurView intensity={80} style={styles.searchingOverlay}>
      <View style={styles.searchingContainer}>
        <ActivityIndicator size="large" color="rgba(99, 102, 241, 0.2)" />
        <Text style={styles.searchingText}>Finding nearby drivers...</Text>
        <Text style={styles.searchingSubtext}>This usually takes 2-3 minutes</Text>
      </View>
    </BlurView>
  );
};

export default HomeScreen;