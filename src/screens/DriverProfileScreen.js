import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, SafeAreaView, Alert, TextInput, Image, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import { doc, getDoc, collection, query, where, getDocs, updateDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;

const DriverProfileScreen = ({ navigation }) => {
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState({
    totalEarnings: 0,
    totalRides: 0,
    totalDistance: 0,
    rating: 0,
    completionRate: 0,
    thisWeekEarnings: 0,
    thisMonthEarnings: 0
  });
  const [isEditingUPI, setIsEditingUPI] = useState(false);
  const [upiId, setUpiId] = useState('');

  useEffect(() => {
    fetchDriverStats();
    fetchUPIDetails();
  }, []);

  const fetchDriverStats = async () => {
    try {
      // Get completed rides with a simpler query
      const ridesQuery = query(
        collection(db, 'rideRequests'),
        where('driverId', '==', user.uid),
        where('status', '==', 'completed')
      );

      const ridesSnapshot = await getDocs(ridesQuery);
      let totalEarnings = 0;
      let totalDistance = 0;
      let totalRides = 0;
      let thisWeekEarnings = 0;
      let thisMonthEarnings = 0;

      const now = new Date();
      const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      ridesSnapshot.forEach((doc) => {
        const ride = doc.data();
        
        // Only count if we have valid data
        if (ride.estimatedFare && ride.distanceKm) {
          totalEarnings += parseFloat(ride.estimatedFare);
          totalDistance += parseFloat(ride.distanceKm);
          totalRides += 1;

          const rideDate = ride.createdAt?.toDate();
          if (rideDate) {
            if (rideDate > startOfWeek) {
              thisWeekEarnings += parseFloat(ride.estimatedFare);
            }
            if (rideDate > startOfMonth) {
              thisMonthEarnings += parseFloat(ride.estimatedFare);
            }
          }
        }
      });

      // Get ratings with a simpler query
      const ratingsQuery = query(
        collection(db, 'ratings'),
        where('driverId', '==', user.uid)
      );
      
      const ratingsSnapshot = await getDocs(ratingsQuery);
      let totalRating = 0;
      let ratingCount = 0;
      
      ratingsSnapshot.forEach((doc) => {
        const rating = doc.data().rating;
        if (rating) {
          totalRating += rating;
          ratingCount += 1;
        }
      });

      const averageRating = ratingCount > 0 
        ? (totalRating / ratingCount).toFixed(1) 
        : '0.0';

      // Calculate completion rate
      const completionRate = totalRides > 0 
        ? ((totalRides / (totalRides + 2)) * 100).toFixed(0)
        : '0';

      setStats({
        totalEarnings: Math.round(totalEarnings),
        totalRides,
        totalDistance: Math.round(totalDistance),
        rating: averageRating,
        completionRate,
        thisWeekEarnings: Math.round(thisWeekEarnings),
        thisMonthEarnings: Math.round(thisMonthEarnings)
      });

    } catch (error) {
      console.error('Error fetching driver stats:', error);
      // Set default values if there's an error
      setStats({
        totalEarnings: 0,
        totalRides: 0,
        totalDistance: 0,
        rating: '0.0',
        completionRate: '0',
        thisWeekEarnings: 0,
        thisMonthEarnings: 0
      });
    }
  };

  const fetchUPIDetails = async () => {
    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        setUpiId(userData.upiId || '');
      }
    } catch (error) {
      console.error('Error fetching UPI details:', error);
    }
  };

  const handleUpdateUPI = async () => {
    try {
      if (!upiId.includes('@')) {
        Alert.alert('Invalid UPI ID', 'Please enter a valid UPI ID (e.g., name@upi)');
        return;
      }

      await updateDoc(doc(db, 'users', user.uid), {
        upiId: upiId
      });
      
      setIsEditingUPI(false);
      Alert.alert('Success', 'UPI ID updated successfully');
    } catch (error) {
      console.error('Error updating UPI ID:', error);
      Alert.alert('Error', 'Failed to update UPI ID');
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const renderStatsCard = (title, value, icon, color = '#6366f1') => (
    <TouchableOpacity style={styles.statsCard}>
      <LinearGradient
        colors={['rgba(99, 102, 241, 0.1)', 'rgba(99, 102, 241, 0.05)']}
        style={styles.cardGradient}
      >
        <View style={[styles.iconContainer, { backgroundColor: `${color}20` }]}>
          <Ionicons name={icon} size={24} color={color} />
        </View>
        <Text style={styles.cardValue}>{value}</Text>
        <Text style={styles.cardTitle}>{title}</Text>
      </LinearGradient>
    </TouchableOpacity>
  );

  const renderUPISection = () => (
    <View style={styles.upiContainer}>
      <Text style={styles.upiTitle}>Payment Settings</Text>
      {isEditingUPI ? (
        <View style={styles.upiEditContainer}>
          <TextInput
            style={styles.upiInput}
            value={upiId}
            onChangeText={setUpiId}
            placeholder="Enter your UPI ID (e.g., name@upi)"
            placeholderTextColor="#9ca3af"
            autoCapitalize="none"
          />
          <View style={styles.upiButtonsContainer}>
            <TouchableOpacity
              style={[styles.upiButton, styles.upiCancelButton]}
              onPress={() => setIsEditingUPI(false)}
            >
              <Text style={styles.upiButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.upiButton, styles.upiSaveButton]}
              onPress={handleUpdateUPI}
            >
              <Text style={styles.upiButtonText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          style={styles.upiDisplay}
          onPress={() => setIsEditingUPI(true)}
        >
          <View style={styles.upiInfo}>
            <Ionicons name="wallet-outline" size={24} color="#6366f1" />
            <Text style={styles.upiText}>
              {upiId || 'Add UPI ID for payments'}
            </Text>
          </View>
          <Ionicons name="create-outline" size={24} color="#6366f1" />
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView style={styles.container}>
        <BlurView 
          intensity={80} 
          style={[styles.header, { paddingTop: Math.max(20, insets.top) }]}
        >
          <View style={styles.profileSection}>
            <View style={styles.avatarContainer}>
              <Ionicons name="person" size={40} color="#ffffff" />
            </View>
            <Text style={styles.name}>{user?.fullName}</Text>
            <View style={styles.ratingContainer}>
              <Ionicons name="star" size={16} color="#FFD700" />
              <Text style={styles.rating}>{stats.rating}</Text>
            </View>
          </View>

          <View style={styles.earningsContainer}>
            <Text style={styles.earningsLabel}>Total Earnings</Text>
            <Text style={styles.earningsValue}>₹{stats.totalEarnings}</Text>
            <View style={styles.periodEarnings}>
              <View style={styles.periodItem}>
                <Text style={styles.periodValue}>₹{stats.thisWeekEarnings}</Text>
                <Text style={styles.periodLabel}>This Week</Text>
              </View>
              <View style={styles.periodDivider} />
              <View style={styles.periodItem}>
                <Text style={styles.periodValue}>₹{stats.thisMonthEarnings}</Text>
                <Text style={styles.periodLabel}>This Month</Text>
              </View>
            </View>
          </View>
        </BlurView>

        <View style={styles.statsGrid}>
          {renderStatsCard('Total Rides', stats.totalRides, 'car-sport-outline')}
          {renderStatsCard('Total Distance', `${stats.totalDistance}km`, 'map-outline')}
          {renderStatsCard('Completion Rate', `${stats.completionRate}%`, 'checkmark-circle-outline')}
          {renderStatsCard('Active Hours', '32h', 'time-outline')}
        </View>

        {renderUPISection()}

        <View style={styles.actionsContainer}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('Earnings')}
          >
            <Ionicons name="wallet-outline" size={24} color="#ffffff" />
            <Text style={styles.actionButtonText}>Earnings Details</Text>
            <Ionicons name="chevron-forward" size={24} color="#ffffff" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('VehicleDetails')}
          >
            <Ionicons name="car-outline" size={24} color="#ffffff" />
            <Text style={styles.actionButtonText}>Vehicle Details</Text>
            <Ionicons name="chevron-forward" size={24} color="#ffffff" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('Documents')}
          >
            <Ionicons name="document-text-outline" size={24} color="#ffffff" />
            <Text style={styles.actionButtonText}>Documents</Text>
            <Ionicons name="chevron-forward" size={24} color="#ffffff" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.actionButton, styles.logoutButton]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={24} color="#FF4444" />
            <Text style={[styles.actionButtonText, styles.logoutText]}>Logout</Text>
            <Ionicons name="chevron-forward" size={24} color="#FF4444" />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#000000',
  },
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    padding: 20,
    backgroundColor: 'rgba(38, 38, 38, 0.8)',
  },
  profileSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  name: {
    fontSize: 24,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 8,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rating: {
    color: '#ffffff',
    fontSize: 16,
    marginLeft: 4,
  },
  earningsContainer: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderRadius: 16,
  },
  earningsLabel: {
    color: '#9ca3af',
    fontSize: 14,
    marginBottom: 8,
  },
  earningsValue: {
    color: '#ffffff',
    fontSize: 36,
    fontWeight: '700',
    marginBottom: 16,
  },
  periodEarnings: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
  },
  periodItem: {
    alignItems: 'center',
  },
  periodValue: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
  },
  periodLabel: {
    color: '#9ca3af',
    fontSize: 12,
    marginTop: 4,
  },
  periodDivider: {
    width: 1,
    backgroundColor: '#404040',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 12,
    justifyContent: 'space-between',
  },
  statsCard: {
    width: CARD_WIDTH,
    height: CARD_WIDTH,
    marginBottom: 16,
  },
  cardGradient: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    justifyContent: 'space-between',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardValue: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '700',
  },
  cardTitle: {
    color: '#9ca3af',
    fontSize: 14,
  },
  actionsContainer: {
    padding: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#282828',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  actionButtonText: {
    flex: 1,
    color: '#ffffff',
    fontSize: 16,
    marginLeft: 12,
  },
  logoutButton: {
    marginTop: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 68, 68, 0.3)',
    backgroundColor: 'rgba(255, 68, 68, 0.1)',
  },
  logoutText: {
    color: '#FF4444',
  },
  upiContainer: {
    padding: 16,
    backgroundColor: '#282828',
    borderRadius: 12,
    margin: 16,
  },
  upiTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  upiEditContainer: {
    marginTop: 8,
  },
  upiInput: {
    backgroundColor: '#1a1a1a',
    borderRadius: 8,
    padding: 12,
    color: '#ffffff',
    fontSize: 16,
  },
  upiButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
  },
  upiButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 8,
  },
  upiCancelButton: {
    backgroundColor: '#3a3a3a',
  },
  upiSaveButton: {
    backgroundColor: '#6366f1',
  },
  upiButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  upiDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    padding: 12,
    borderRadius: 8,
  },
  upiInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  upiText: {
    color: '#ffffff',
    fontSize: 16,
    marginLeft: 12,
  }
});

export default DriverProfileScreen;