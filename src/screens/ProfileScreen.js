import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, 
  ScrollView, Dimensions, Animated, SafeAreaView, Alert,
  ActivityIndicator, Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { auth, db } from '../services/firebase';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { LinearGradient } from 'expo-linear-gradient';

const { width, height } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;

const ProfileScreen = ({ navigation }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const [userData, setUserData] = useState(null);
  const [rideStats, setRideStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const { user, logout } = useAuth();
  const [completionScore, setCompletionScore] = useState(0);

  const formatTimestamp = (timestamp) => {
    if (!timestamp) return null;
    if (timestamp.seconds) {
      // Handle Firestore Timestamp
      return new Date(timestamp.seconds * 1000).toLocaleDateString();
    }
    if (timestamp instanceof Date) {
      return timestamp.toLocaleDateString();
    }
    return timestamp;
  };

  const formatUserData = (data) => {
    if (!data) return null;
    return {
      ...data,
      // Format any timestamp fields here
      createdAt: data.createdAt ? formatTimestamp(data.createdAt) : null,
      lastLogin: data.lastLogin ? formatTimestamp(data.lastLogin) : null,
      // Add any other timestamp fields that need formatting
    };
  };

  const calculateProfileCompletion = (data) => {
    const fields = [
      'fullName',
      'email',
      'phone',
      'profileImage',
      'emergencyContacts',
      'preferredPayment',
      'homeAddress',
      'workAddress'
    ];
    
    const completedFields = fields.filter(field => data && data[field]);
    return Math.round((completedFields.length / fields.length) * 100);
  };

  const fetchUserStats = async (userId) => {
    try {
      const ridesQuery = query(
        collection(db, 'rides'),
        where('userId', '==', userId)
      );
      const ridesSnapshot = await getDocs(ridesQuery);
      
      let totalRides = 0;
      let totalDistance = 0;
      let totalSpent = 0;
      let completedRides = 0;

      ridesSnapshot.forEach((doc) => {
        const ride = doc.data();
        totalRides++;
        if (ride.status === 'completed') {
          completedRides++;
          totalDistance += ride.distance || 0;
          totalSpent += ride.fare || 0;
        }
      });

      setRideStats({
        totalRides,
        completedRides,
        totalDistance: Math.round(totalDistance),
        totalSpent: Math.round(totalSpent),
        completionRate: totalRides ? Math.round((completedRides / totalRides) * 100) : 0
      });
    } catch (error) {
      console.error('Error fetching user stats:', error);
    }
  };

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        if (!user?.uid) {
          console.log('No user UID available');
          setLoading(false);
          return;
        }
        
        console.log('Fetching user data for UID:', user.uid);
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);
        
        if (userDoc.exists()) {
          const data = userDoc.data();
          console.log('User data fetched:', data);
          const formattedData = formatUserData(data);
          setUserData(formattedData);
          setCompletionScore(calculateProfileCompletion(formattedData));
          await fetchUserStats(user.uid);
        } else {
          console.log('No user document found');
          // Initialize with default data if document doesn't exist
          setUserData({
            fullName: user.email?.split('@')[0] || 'User',
            email: user.email,
            profileImage: null
          });
        }
      } catch (error) {
        console.error('Error fetching user data:', error);
        // Set minimal user data on error
        setUserData({
          fullName: user.email?.split('@')[0] || 'User',
          email: user.email,
          profileImage: null
        });
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 40,
        useNativeDriver: true
      })
    ]).start();
  }, [user]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      Alert.alert(
        'Logout Error',
        'Failed to logout. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  const renderProfileHeader = () => (
    <LinearGradient
      colors={['rgba(99, 102, 241, 0.1)', 'transparent']}
      style={styles.headerGradient}
    >
      <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
        <View style={styles.profileSection}>
          <View style={styles.profileImageContainer}>
            {userData?.profileImage ? (
              <Image
                source={{ uri: userData.profileImage }}
                style={styles.profileImage}
              />
            ) : (
              <View style={styles.profileImagePlaceholder}>
                <Ionicons name="person" size={40} color="#ffffff" />
              </View>
            )}
            <TouchableOpacity style={styles.editImageButton}>
              <BlurView intensity={30} style={styles.editImageButtonContent}>
                <Ionicons name="camera" size={16} color="#ffffff" />
              </BlurView>
            </TouchableOpacity>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.name}>
              {userData?.fullName || userData?.email?.split('@')[0] || 'User'}
            </Text>
            <View style={styles.verificationBadge}>
              <Ionicons name="checkmark-circle" size={16} color="#22c55e" />
              <Text style={styles.verifiedText}>
                {userData?.email ? 'Verified User' : 'Guest User'}
              </Text>
            </View>
          </View>
        </View>
      </Animated.View>
    </LinearGradient>
  );

  const renderCompletionCard = () => (
    <View style={styles.completionCard}>
      <View style={styles.completionHeader}>
        <Text style={styles.completionTitle}>Profile Completion</Text>
        <Text style={styles.completionScore}>{completionScore}%</Text>
      </View>
      <View style={styles.progressBarContainer}>
        <View style={[styles.progressBar, { width: `${completionScore}%` }]} />
      </View>
      <TouchableOpacity style={styles.completeButton}>
        <Text style={styles.completeButtonText}>Complete Profile</Text>
        <Ionicons name="arrow-forward" size={16} color="#6366f1" />
      </TouchableOpacity>
    </View>
  );

  const renderStatsGrid = () => (
    <Animated.View style={[styles.statsGrid, { transform: [{ translateY: slideAnim }] }]}>
      <View style={styles.statsRow}>
        <View style={styles.statsCard}>
          <Ionicons name="car" size={24} color="#6366f1" />
          <Text style={styles.statsValue}>{rideStats?.totalRides || 0}</Text>
          <Text style={styles.statsLabel}>Total Rides</Text>
        </View>
        <View style={styles.statsCard}>
          <Ionicons name="map" size={24} color="#6366f1" />
          <Text style={styles.statsValue}>{rideStats?.totalDistance || 0}km</Text>
          <Text style={styles.statsLabel}>Distance</Text>
        </View>
      </View>
      <View style={styles.statsRow}>
        <View style={styles.statsCard}>
          <Ionicons name="wallet" size={24} color="#6366f1" />
          <Text style={styles.statsValue}>₹{rideStats?.totalSpent || 0}</Text>
          <Text style={styles.statsLabel}>Total Spent</Text>
        </View>
        <View style={styles.statsCard}>
          <Ionicons name="star" size={24} color="#6366f1" />
          <Text style={styles.statsValue}>{rideStats?.completionRate || 0}%</Text>
          <Text style={styles.statsLabel}>Completion</Text>
        </View>
      </View>
    </Animated.View>
  );

  const renderQuickActions = () => (
    <View style={styles.quickActions}>
      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('SavedLocations')}>
        <BlurView intensity={30} style={styles.actionButtonContent}>
          <Ionicons name="location" size={24} color="#ffffff" />
        </BlurView>
        <Text style={styles.actionButtonLabel}>Saved Places</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('PaymentMethods')}>
        <BlurView intensity={30} style={styles.actionButtonContent}>
          <Ionicons name="card" size={24} color="#ffffff" />
        </BlurView>
        <Text style={styles.actionButtonLabel}>Payments</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('EmergencyContacts')}>
        <BlurView intensity={30} style={styles.actionButtonContent}>
          <Ionicons name="call" size={24} color="#ffffff" />
        </BlurView>
        <Text style={styles.actionButtonLabel}>Emergency</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('Settings')}>
        <BlurView intensity={30} style={styles.actionButtonContent}>
          <Ionicons name="settings" size={24} color="#ffffff" />
        </BlurView>
        <Text style={styles.actionButtonLabel}>Settings</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {renderProfileHeader()}
        {renderCompletionCard()}
        {renderStatsGrid()}
        {renderQuickActions()}
        
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out" size={20} color="#ef4444" />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollView: {
    flex: 1,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerGradient: {
    padding: 20,
    paddingTop: 40,
  },
  header: {
    marginBottom: 20,
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  profileImageContainer: {
    position: 'relative',
  },
  profileImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#282828',
  },
  profileImagePlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#282828',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editImageButton: {
    position: 'absolute',
    bottom: -6,
    right: -6,
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
  },
  editImageButtonContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.3)',
  },
  profileInfo: {
    marginLeft: 16,
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 4,
  },
  verificationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  verifiedText: {
    color: '#22c55e',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  completionCard: {
    margin: 20,
    marginTop: 0,
    padding: 16,
    backgroundColor: '#282828',
    borderRadius: 16,
  },
  completionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  completionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  completionScore: {
    fontSize: 16,
    fontWeight: '700',
    color: '#6366f1',
  },
  progressBarContainer: {
    height: 4,
    backgroundColor: '#404040',
    borderRadius: 2,
    marginBottom: 16,
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#6366f1',
    borderRadius: 2,
  },
  completeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    padding: 12,
    borderRadius: 12,
  },
  completeButtonText: {
    color: '#6366f1',
    fontSize: 14,
    fontWeight: '600',
  },
  statsGrid: {
    padding: 20,
    paddingTop: 0,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 16,
  },
  statsCard: {
    flex: 1,
    backgroundColor: '#282828',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
  },
  statsValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 8,
  },
  statsLabel: {
    fontSize: 12,
    color: '#9ca3af',
    marginTop: 4,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  actionButton: {
    alignItems: 'center',
  },
  actionButtonContent: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    marginBottom: 8,
  },
  actionButtonLabel: {
    fontSize: 12,
    color: '#ffffff',
    textAlign: 'center',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    marginHorizontal: 20,
    marginBottom: 32,
    padding: 16,
    borderRadius: 12,
  },
  logoutText: {
    color: '#ef4444',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default ProfileScreen;
