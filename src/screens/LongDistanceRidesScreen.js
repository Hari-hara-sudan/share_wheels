import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator,
  Dimensions,
  Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useAuth } from '../context/AuthContext';
import { fetchAvailableLongDistanceRides, cancelLongDistanceRide } from '../services/firebase';

const { width } = Dimensions.get('window');

const LongDistanceRidesScreen = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState('available');
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    loadRides();
  }, [activeTab]);

  const loadRides = async () => {
    try {
      setLoading(true);
      if (activeTab === 'my-rides') {
        // Get only user's rides for "My Journeys" tab
        const fetchedRides = await fetchAvailableLongDistanceRides(user.uid);
        setRides(fetchedRides);
      } else {
        // Get available rides excluding user's own rides for "Find Rides" tab
        const fetchedRides = await fetchAvailableLongDistanceRides(null);
        // Filter out rides created by the current user
        const filteredRides = fetchedRides.filter(ride => ride.driverId !== user.uid);
        setRides(filteredRides);
      }
    } catch (error) {
      console.error('Error loading rides:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelRide = async (rideId) => {
    Alert.alert(
      'Cancel Ride',
      'Are you sure you want to cancel this ride listing?',
      [
        {
          text: 'No',
          style: 'cancel',
        },
        {
          text: 'Yes',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelLongDistanceRide(rideId);
              loadRides(); // Reload the rides list
            } catch (error) {
              console.error('Error canceling ride:', error);
              Alert.alert('Error', 'Failed to cancel ride. Please try again.');
            }
          },
        },
      ]
    );
  };

  const safeRenderData = (data) => {
    if (data === null || data === undefined) return '';
    if (typeof data === 'string') return data;
    if (typeof data === 'number') return data.toString();
    if (typeof data === 'boolean') return data ? 'Yes' : 'No';
    if (data instanceof Date) return data.toLocaleDateString();
    
    // Handle Firestore Timestamp objects
    if (typeof data === 'object' && data.seconds) {
      try {
        return new Date(data.seconds * 1000).toLocaleDateString();
      } catch (e) {
        console.error('Error formatting Timestamp:', e);
        return 'Invalid date';
      }
    }
    
    // For any other object types, convert to JSON and return a warning in dev
    if (typeof data === 'object') {
      console.warn('Object passed to Text component:', data);
      return '[Object]';
    }
    
    return String(data);
  };

  const renderRideCard = ({ item }) => {
    // Debug print for the problematic item 
    if (typeof item.date === 'object' && item.date !== null) {
      console.log('Date object detected:', item.date);
    }
    
    return (
      <View style={styles.rideCard}>
        <View style={styles.rideContent}>
          <TouchableOpacity 
            onPress={() => navigation.navigate('LongDistanceRideDetails', { ride: item })}
            style={styles.touchableContent}
          >
            <View style={styles.rideHeader}>
              <View style={styles.routeInfo}>
                <Text style={styles.routeText}>{safeRenderData(item.source)} → {safeRenderData(item.destination)}</Text>
                <Text style={styles.dateText}>{safeRenderData(item.date)}</Text>
              </View>
              <View style={styles.priceTag}>
                <Text style={styles.priceText}>₹{safeRenderData(item.fare)}/seat</Text>
              </View>
            </View>

            <View style={styles.rideDetails}>
              <View style={styles.detailItem}>
                <Ionicons name="car-outline" size={16} color="#6366f1" />
                <Text style={styles.detailText}>{safeRenderData(item.availableSeats)} seats left</Text>
              </View>
              <View style={styles.detailItem}>
                <Ionicons name="time-outline" size={16} color="#6366f1" />
                <Text style={styles.detailText}>{safeRenderData(item.departureTime)}</Text>
              </View>
              {item.isNegotiable && (
                <View style={styles.negotiableTag}>
                  <Text style={styles.negotiableText}>Negotiable</Text>
                </View>
              )}
            </View>

            {item.viaPoints && item.viaPoints.length > 0 && (
              <View style={styles.viaPoints}>
                <Text style={styles.viaPointsText}>
                  Via: {item.viaPoints.join(' → ')}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {activeTab === 'my-rides' && !item.isBooked && (
            <TouchableOpacity 
              style={styles.cancelButton}
              onPress={() => handleCancelRide(item.id)}
            >
              <Ionicons name="close-circle" size={20} color="#ef4444" />
              <Text style={styles.cancelButtonText}>Cancel Listing</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderMyJourneysHeader = () => {
    if (activeTab !== 'my-rides') return null;

    return (
      <View style={styles.createJourneyCard}>
        <View style={styles.createJourneyContent}>
          <View style={styles.createJourneyLeft}>
            <Text style={styles.createJourneyTitle}>Planning a trip?</Text>
            <Text style={styles.createJourneySubtitle}>Share your journey and split costs</Text>
          </View>
          <TouchableOpacity 
            style={styles.createJourneyButton}
            onPress={() => navigation.navigate('CreateLongDistanceRide')}
          >
            <Text style={styles.createJourneyButtonText}>Create Journey</Text>
            <Ionicons name="arrow-forward" size={20} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <BlurView intensity={80} style={styles.header}>
        <Text style={styles.title}>Long Distance</Text>
        
        {/* Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'available' && styles.activeTab]}
            onPress={() => setActiveTab('available')}
          >
            <Ionicons 
              name="search" 
              size={20} 
              color={activeTab === 'available' ? '#ffffff' : '#9ca3af'} 
            />
            <Text style={[styles.tabText, activeTab === 'available' && styles.activeTabText]}>
              Find Rides
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'my-rides' && styles.activeTab]}
            onPress={() => setActiveTab('my-rides')}
          >
            <Ionicons 
              name="car" 
              size={20} 
              color={activeTab === 'my-rides' ? '#ffffff' : '#9ca3af'} 
            />
            <Text style={[styles.tabText, activeTab === 'my-rides' && styles.activeTabText]}>
              My Journeys
            </Text>
          </TouchableOpacity>
        </View>
      </BlurView>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : (
        <FlatList
          data={rides}
          renderItem={renderRideCard}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.ridesList}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={renderMyJourneysHeader}
          ListEmptyComponent={() => (
            <View style={styles.emptyContainer}>
              <Ionicons name="car-outline" size={48} color="#6366f1" />
              <Text style={styles.emptyText}>No rides available</Text>
              <Text style={styles.emptySubtext}>
                {activeTab === 'available' 
                  ? 'No rides available at the moment'
                  : 'You haven\'t created any rides yet'}
              </Text>
              {activeTab === 'my-rides' && (
                <TouchableOpacity 
                  style={styles.emptyCreateButton}
                  onPress={() => navigation.navigate('CreateLongDistanceRide')}
                >
                  <Text style={styles.emptyCreateButtonText}>Create Your First Journey</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    padding: 20,
    paddingTop: 60,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 20,
  },
  createJourneyCard: {
    backgroundColor: '#282828',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  createJourneyContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  createJourneyLeft: {
    flex: 1,
    marginRight: 16,
  },
  createJourneyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 4,
  },
  createJourneySubtitle: {
    fontSize: 14,
    color: '#9ca3af',
  },
  createJourneyButton: {
    backgroundColor: '#6366f1',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  createJourneyButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#282828',
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 8,
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: '#6366f1',
  },
  tabText: {
    color: '#9ca3af',
    fontSize: 14,
    fontWeight: '500',
  },
  activeTabText: {
    color: '#ffffff',
  },
  rideCard: {
    backgroundColor: '#282828',
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
  },
  touchableContent: {
    flex: 1,
  },
  rideContent: {
    padding: 16,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#404040',
  },
  cancelButtonText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ridesList: {
    padding: 16,
  },
  rideHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  routeInfo: {
    flex: 1,
  },
  routeText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 4,
  },
  dateText: {
    fontSize: 14,
    color: '#9ca3af',
  },
  priceTag: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  priceText: {
    color: '#6366f1',
    fontWeight: '600',
  },
  rideDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailText: {
    color: '#ffffff',
    fontSize: 14,
  },
  negotiableTag: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  negotiableText: {
    color: '#22c55e',
    fontSize: 12,
    fontWeight: '500',
  },
  viaPoints: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#404040',
  },
  viaPointsText: {
    color: '#9ca3af',
    fontSize: 14,
  },
  floatingButtonsContainer: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    flexDirection: 'column',
    gap: 16,
    alignItems: 'flex-end',
  },
  filterButton: {
    backgroundColor: '#6366f1',
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#6366f1',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  createButton: {
    backgroundColor: '#22c55e',
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 8,
    elevation: 4,
    shadowColor: '#22c55e',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  createButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtext: {
    color: '#9ca3af',
    fontSize: 14,
    marginTop: 8,
  },
  emptyCreateButton: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 20,
  },
  emptyCreateButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default LongDistanceRidesScreen; 