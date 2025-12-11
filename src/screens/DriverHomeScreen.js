import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, StatusBar, Dimensions, Platform, Alert, ActivityIndicator } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import { db, updateRideStatus } from '../services/firebase';
import { collection, query, where, onSnapshot, orderBy, getDoc, doc, getDocs, limit, Timestamp } from 'firebase/firestore';
import * as Location from 'expo-location';

const { width, height } = Dimensions.get('window');

const DriverHomeScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState(true);
  const [rideRequests, setRideRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [dailyStats, setDailyStats] = useState({
    earnings: 0,
    trips: 0,
    rating: 0
  });
  const [currentRide, setCurrentRide] = useState(null);
  const [isFiltering, setIsFiltering] = useState(false);
  const [filterOptions, setFilterOptions] = useState({
    maxDistance: 10,
    minFare: 0
  });
  const [filteredRideRequests, setFilteredRideRequests] = useState([]);

  // Initialize the location ref properly
  const locationRef = useRef(null);

  // Check for active rides when component mounts
  useEffect(() => {
    if (!user) return;
    
    const checkActiveRide = async () => {
      try {
        console.log("Checking for active rides...");
        
        // Get current timestamp for comparison
        const now = new Date();
        const twentyFourHoursAgo = new Date(now.getTime() - (24 * 60 * 60 * 1000));
        
        const ridesQuery = query(
          collection(db, 'rideRequests'),
          where('driverId', '==', user.uid),
          where('status', 'in', ['accepted', 'arrived', 'in_progress'])
        );
        
        const snapshot = await getDocs(ridesQuery);
        console.log(`Found ${snapshot.size} potential active rides`);
        
        if (!snapshot.empty) {
          // Get the most recent active ride
          let mostRecentRide = null;
          let mostRecentTimestamp = null;
          
          for (const doc of snapshot.docs) {
            const rideData = doc.data();
            
            // Skip rides that don't have the required fields
            if (!rideData.driverId || !rideData.status) {
              console.log(`Skipping ride ${doc.id} - missing required fields`);
              continue;
            }
            
            // Verify this is actually an active ride for this driver
            if (rideData.driverId === user.uid && 
                ['accepted', 'arrived', 'in_progress'].includes(rideData.status)) {
              
              // Check if the ride has a timestamp and it's recent (within 24 hours)
              const rideTimestamp = rideData.timestamp ? new Date(rideData.timestamp) : null;
              
              if (!rideTimestamp || rideTimestamp > twentyFourHoursAgo) {
                // This is a valid active ride
                if (!mostRecentTimestamp || (rideTimestamp && rideTimestamp > mostRecentTimestamp)) {
                  mostRecentRide = {
                    id: doc.id,
                    ...rideData
                  };
                  mostRecentTimestamp = rideTimestamp;
                }
              } else {
                console.log(`Skipping ride ${doc.id} - too old`);
              }
            }
          }
          
          if (mostRecentRide) {
            console.log(`Found active ride: ${mostRecentRide.id}`);
            setCurrentRide(mostRecentRide);
            
            // Navigate to the active ride screen
            navigation.navigate('ActiveRideScreen', {
              rideId: mostRecentRide.id,
              mode: 'driver'
            });
            return;
          }
        }
        
        console.log("No active rides found");
        setCurrentRide(null);
      } catch (error) {
        console.error('Error checking active ride:', error);
        setCurrentRide(null);
      }
    };
    
    checkActiveRide();
    const unsubscribeListener = setupRideRequestsListener();
    fetchDailyStats();
    
    return () => {
      if (unsubscribeListener) {
        unsubscribeListener();
      }
    };
  }, [user]);

  // Apply filters when filter options change
  useEffect(() => {
    if (isFiltering) {
      const filtered = rideRequests.filter(ride => {
        const distance = parseFloat(ride.distance);
        const fare = parseFloat(ride.estimatedFare);
        
        return (isNaN(distance) || distance <= filterOptions.maxDistance) && 
               (isNaN(fare) || fare >= filterOptions.minFare);
      });
      
      setFilteredRideRequests(filtered);
    } else {
      setFilteredRideRequests(rideRequests);
    }
  }, [rideRequests, isFiltering, filterOptions]);

  const setupRideRequestsListener = () => {
    if (!isOnline) {
      setRideRequests([]);
      return null;
    }

    setLoading(true);

    try {
      const requestsQuery = query(
        collection(db, 'rideRequests'),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc')
      );

      const unsubscribe = onSnapshot(requestsQuery, 
        async (snapshot) => {
          try {
            let driverLocation = null;
            try {
              const position = await Location.getCurrentPositionAsync({});
              driverLocation = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude
              };
            } catch (error) {
              console.log('Error getting driver location:', error);
            }
            
            const requests = await Promise.all(
              snapshot.docs.map(async (docSnapshot) => {
                const rideData = docSnapshot.data();
                
                let distanceFromDriver = null;
                if (driverLocation && rideData.pickupLocation) {
                  distanceFromDriver = getDistanceBetweenPoints(
                    driverLocation.latitude,
                    driverLocation.longitude,
                    rideData.pickupLocation.latitude,
                    rideData.pickupLocation.longitude
                  );
                }
                
                return {
                  id: docSnapshot.id,
                  ...rideData,
                  pickup: rideData.pickupLocation?.address,
                  destination: rideData.dropLocation?.address,
                  estimatedFare: rideData.estimatedFare?.toString() || '0',
                  distance: rideData.distanceKm?.toString() || '0',
                  duration: rideData.durationMin?.toString() || '0',
                  distanceFromDriver: distanceFromDriver?.toFixed(1) || null,
                  passenger: {
                    name: rideData.passengerName || 'Anonymous',
                    rating: '4.5',
                    rides: '0'
                  }
                };
              })
            );
            setRideRequests(requests);
          } catch (error) {
            console.error('Error processing ride requests:', error);
          } finally {
            setLoading(false);
          }
        },
        (error) => {
          console.error('Firestore snapshot error:', error);
          setLoading(false);
        }
      );

      return unsubscribe;
    } catch (error) {
      console.error('Error setting up listener:', error);
      setLoading(false);
      return null;
    }
  };

  const fetchDailyStats = async () => {
    if (!user) return;
    
    try {
      // Get today's date at midnight
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // Query completed rides for today with a simpler query
      const ridesQuery = query(
        collection(db, 'rideRequests'),
        where('driverId', '==', user.uid),
        where('status', '==', 'completed')
      );
      
      const snapshot = await getDocs(ridesQuery);
      
      let totalEarnings = 0;
      let totalRides = 0;
      
      snapshot.forEach(doc => {
        const rideData = doc.data();
        // Only count rides from today
        const rideDate = rideData.completedAt?.toDate();
        if (rideDate && rideDate >= today) {
          totalEarnings += parseFloat(rideData.estimatedFare || 0);
          totalRides += 1;
        }
      });
      
      // Get rating from users collection instead of drivers
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      let rating = 0;
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        rating = userData.rating || 0;
      }
      
      setDailyStats({
        earnings: totalEarnings.toFixed(0),
        trips: totalRides,
        rating: rating.toFixed(1)
      });
    } catch (error) {
      console.error('Error fetching daily stats:', error);
      // Set default values if there's an error
      setDailyStats({
        earnings: '0',
        trips: 0,
        rating: '0.0'
      });
    }
  };

  const getDistanceBetweenPoints = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Radius of the Earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const distance = R * c; // Distance in km
    return distance;
  };

  const handleAcceptRide = async (rideId) => {
    try {
      setIsLoading(true);
      
      // Get the ride data
      const rideDoc = await getDoc(doc(db, 'rideRequests', rideId));
      
      if (!rideDoc.exists()) {
        Alert.alert('Error', 'This ride request no longer exists');
        setIsLoading(false);
        return;
      }
      
      const rideData = rideDoc.data();
      
      // Check if ride is still pending
      if (rideData.status !== 'pending') {
        Alert.alert('Ride Unavailable', 'This ride has already been accepted by another driver');
        setIsLoading(false);
        return;
      }
      
      // Update the ride with driver information
      await updateRideStatus(rideId, 'accepted', {
        driverId: user.uid,
        driverName: user.fullName,
        acceptedAt: new Date().toISOString()
      });
      
      // Navigate to the active ride screen
      navigation.navigate('ActiveRideScreen', {
        rideId,
        mode: 'driver'
      });
    } catch (error) {
      console.error('Error accepting ride:', error);
      Alert.alert('Error', 'Failed to accept ride. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleFilter = () => {
    setIsFiltering(!isFiltering);
  };

  const renderRideRequest = ({ item }) => (
    <TouchableOpacity 
      style={styles.rideCard}
      onPress={() => {
        // Show ride details
      }}
    >
      <LinearGradient
        colors={['rgba(99, 102, 241, 0.1)', 'rgba(30, 30, 30, 0.8)']}
        style={styles.rideCardGradient}
      >
        <View style={styles.rideCardHeader}>
          <View style={styles.rideLocations}>
            <View style={styles.locationRow}>
              <View style={styles.locationDot} />
              <Text style={styles.locationText} numberOfLines={1}>{item.pickup}</Text>
            </View>
            <View style={styles.locationDivider} />
            <View style={styles.locationRow}>
              <View style={[styles.locationDot, styles.destinationDot]} />
              <Text style={styles.locationText} numberOfLines={1}>{item.destination}</Text>
            </View>
          </View>
          
          <View style={styles.rideDetails}>
            <View style={styles.rideDetailItem}>
              <Ionicons name="cash-outline" size={16} color="#6366f1" />
              <Text style={styles.rideDetailText}>₹{item.estimatedFare}</Text>
            </View>
            <View style={styles.rideDetailItem}>
              <Ionicons name="map-outline" size={16} color="#6366f1" />
              <Text style={styles.rideDetailText}>{item.distance} km</Text>
            </View>
            <View style={styles.rideDetailItem}>
              <Ionicons name="time-outline" size={16} color="#6366f1" />
              <Text style={styles.rideDetailText}>{item.duration} min</Text>
            </View>
          </View>
          
          {item.distanceFromDriver && (
            <View style={styles.driverDistanceContainer}>
              <Ionicons name="navigate" size={12} color="#6366f1" />
              <Text style={styles.driverDistanceText}>{item.distanceFromDriver} km from you</Text>
            </View>
          )}
        </View>
        
        <View style={styles.rideCardFooter}>
          <View style={styles.passengerProfile}>
            <View style={styles.avatarContainer}>
              <Ionicons name="person" size={16} color="#6366f1" />
            </View>
            <View>
              <Text style={styles.passengerName}>{item.passenger.name}</Text>
              <View style={styles.ratingContainer}>
                <Ionicons name="star" size={12} color="#FFD700" />
                <Text style={styles.ratingText}>{item.passenger.rating}</Text>
                <Text style={styles.ridesText}>• {item.passenger.rides} rides</Text>
              </View>
            </View>
          </View>
          <TouchableOpacity 
            style={styles.acceptButton}
            onPress={() => handleAcceptRide(item.id)}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.acceptButtonText}>Accept</Text>
            )}
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );

  const renderFilterOptions = () => (
    <View style={styles.filterContainer}>
      <Text style={styles.filterTitle}>Filter Rides</Text>
      
      <View style={styles.filterOption}>
        <Text style={styles.filterLabel}>Max Distance (km): {filterOptions.maxDistance} km</Text>
        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={styles.adjustButton}
            onPress={() => setFilterOptions({...filterOptions, maxDistance: Math.max(1, filterOptions.maxDistance - 1)})}
          >
            <Text style={styles.adjustButtonText}>-</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.adjustButton}
            onPress={() => setFilterOptions({...filterOptions, maxDistance: Math.min(20, filterOptions.maxDistance + 1)})}
          >
            <Text style={styles.adjustButtonText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>
      
      <View style={styles.filterOption}>
        <Text style={styles.filterLabel}>Min Fare (₹): ₹{filterOptions.minFare}</Text>
        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={styles.adjustButton}
            onPress={() => setFilterOptions({...filterOptions, minFare: Math.max(0, filterOptions.minFare - 50)})}
          >
            <Text style={styles.adjustButtonText}>-</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.adjustButton}
            onPress={() => setFilterOptions({...filterOptions, minFare: Math.min(500, filterOptions.minFare + 50)})}
          >
            <Text style={styles.adjustButtonText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  // In your useEffect for location tracking
  useEffect(() => {
    let locationSubscription = null;
    
    const startLocationTracking = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Location permission is required for this feature.');
          return;
        }
        
        locationSubscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 10, // Update every 10 meters
            timeInterval: 5000    // Or every 5 seconds
          },
          (location) => {
            if (locationRef && locationRef.current !== undefined) {
              locationRef.current = location.coords;
            }
            // Update your state or perform other actions with the location
          }
        );
      } catch (error) {
        console.error('Location tracking error:', error);
      }
    };
    
    if (isOnline) {
      startLocationTracking();
    }
    
    return () => {
      if (locationSubscription) {
        locationSubscription.remove();
      }
    };
  }, [isOnline]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      <LinearGradient
        colors={['rgba(99, 102, 241, 0.1)', 'transparent']}
        style={styles.headerGradient}
      >
        <BlurView intensity={80} style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.welcomeText}>Welcome back,</Text>
              <Text style={styles.driverName}>{user?.fullName || 'Driver'}</Text>
            </View>
            <TouchableOpacity 
              style={[styles.statusButton, !isOnline && styles.statusButtonOffline]}
              onPress={() => setIsOnline(!isOnline)}
            >
              <View style={[styles.statusDot, !isOnline && styles.statusDotOffline]} />
              <Text style={[styles.statusText, !isOnline && styles.statusTextOffline]}>
                {isOnline ? 'Online' : 'Offline'}
              </Text>
            </TouchableOpacity>
          </View>
          
          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>₹{dailyStats.earnings}</Text>
              <Text style={styles.statLabel}>Today's Earnings</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{dailyStats.trips}</Text>
              <Text style={styles.statLabel}>Trips Today</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{dailyStats.rating}</Text>
              <Text style={styles.statLabel}>Rating</Text>
            </View>
          </View>
        </BlurView>
      </LinearGradient>

      <FlatList
        data={isFiltering ? filteredRideRequests : rideRequests}
        renderItem={renderRideRequest}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContainer}
        ListHeaderComponent={
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Available Rides</Text>
              <TouchableOpacity 
                style={styles.filterButton}
                onPress={toggleFilter}
              >
                <Ionicons name="filter" size={20} color="#6366f1" />
                <Text style={styles.filterButtonText}>
                  {isFiltering ? 'Hide Filter' : 'Filter'}
                </Text>
              </TouchableOpacity>
            </View>
            
            {isFiltering && renderFilterOptions()}
          </>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="large" color="#6366f1" />
              <Text style={styles.emptyText}>Loading rides...</Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Ionicons name="car-outline" size={48} color="#6366f1" />
              <Text style={styles.emptyText}>No ride requests available</Text>
              <Text style={styles.emptySubtext}>New requests will appear here</Text>
            </View>
          )
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  headerGradient: {
    paddingTop: Platform.OS === 'ios' ? 50 : 40,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    overflow: 'hidden',
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  welcomeText: {
    color: '#ffffff',
    opacity: 0.7,
    fontSize: 14,
  },
  driverName: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
  },
  statusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  statusButtonOffline: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#6366f1',
    marginRight: 6,
  },
  statusDotOffline: {
    backgroundColor: '#9ca3af',
  },
  statusText: {
    color: '#6366f1',
    fontWeight: '600',
  },
  statusTextOffline: {
    color: '#9ca3af',
  },
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(30, 30, 30, 0.5)',
    borderRadius: 16,
    padding: 16,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  statLabel: {
    color: '#9ca3af',
    fontSize: 12,
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  listContainer: {
    padding: 20,
    paddingTop: 10,
  },
  sectionTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  rideCard: {
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
  },
  rideCardGradient: {
    padding: 16,
  },
  rideCardHeader: {
    marginBottom: 16,
  },
  rideLocations: {
    marginBottom: 16,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#6366f1',
    marginRight: 10,
  },
  destinationDot: {
    backgroundColor: '#ef4444',
  },
  locationText: {
    color: '#ffffff',
    fontSize: 14,
    flex: 1,
  },
  locationDivider: {
    width: 1,
    height: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    marginLeft: 5,
    marginVertical: 4,
  },
  rideDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rideDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 30, 30, 0.5)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  rideDetailText: {
    color: '#ffffff',
    marginLeft: 6,
    fontSize: 12,
  },
  rideCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    paddingTop: 16,
  },
  passengerProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  passengerName: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  ratingText: {
    color: '#ffffff',
    fontSize: 12,
  },
  ridesText: {
    color: '#ffffff',
    opacity: 0.6,
    fontSize: 12,
  },
  acceptButton: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  acceptButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: height * 0.2,
  },
  emptyText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtext: {
    color: '#ffffff',
    opacity: 0.6,
    fontSize: 14,
    marginTop: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  filterButtonText: {
    color: '#6366f1',
    marginLeft: 4,
    fontSize: 14,
  },
  filterContainer: {
    backgroundColor: 'rgba(40, 40, 40, 0.9)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  filterTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  filterOption: {
    marginBottom: 16,
  },
  filterLabel: {
    color: '#ffffff',
    fontSize: 14,
    marginBottom: 8,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  adjustButton: {
    backgroundColor: '#3a3a3a',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 8,
  },
  adjustButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  driverDistanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  driverDistanceText: {
    color: '#6366f1',
    fontSize: 12,
    marginLeft: 4,
  }
});

export default DriverHomeScreen;
