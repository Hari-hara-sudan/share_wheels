import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, SafeAreaView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;

const AnalyticsScreen = () => {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [analytics, setAnalytics] = useState({
    peakHours: '6PM - 9PM',
    popularRoutes: [],
    averageFare: 0,
    totalEarnings: 0,
    completionRate: 0,
    busyDays: 'Weekends',
    activeHours: 0,
    totalRides: 0
  });

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    try {
      const ridesQuery = query(
        collection(db, 'rideRequests'),
        where('driverId', '==', user.uid),
        where('status', '==', 'completed')
      );

      const snapshot = await getDocs(ridesQuery);
      let totalFare = 0;
      let totalRides = snapshot.size;
      let routes = {};

      snapshot.forEach((doc) => {
        const ride = doc.data();
        totalFare += ride.estimatedFare || 0;
        
        const route = `${ride.pickup} → ${ride.destination}`;
        routes[route] = (routes[route] || 0) + 1;
      });

      const sortedRoutes = Object.entries(routes)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 3)
        .map(([route, count]) => ({ route, count }));

      setAnalytics({
        ...analytics,
        popularRoutes: sortedRoutes,
        averageFare: totalRides > 0 ? Math.round(totalFare / totalRides) : 0,
        totalEarnings: totalFare,
        totalRides,
        completionRate: Math.round((totalRides / (totalRides + 2)) * 100)
      });
    } catch (error) {
      console.error('Error fetching analytics:', error);
    }
  };

  const renderInsightCard = (title, value, icon, color = '#6366f1') => (
    <View style={styles.card}>
      <LinearGradient
        colors={[`${color}20`, `${color}10`]}
        style={styles.cardGradient}
      >
        <View style={[styles.iconContainer, { backgroundColor: `${color}30` }]}>
          <Ionicons name={icon} size={24} color={color} />
        </View>
        <Text style={styles.cardValue}>{value}</Text>
        <Text style={styles.cardTitle}>{title}</Text>
      </LinearGradient>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Ride Analytics</Text>
          <Text style={styles.headerSubtitle}>Performance Insights</Text>
        </View>
        
        <ScrollView 
          style={[styles.content, { paddingBottom: insets.bottom }]} 
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.cardsGrid}>
            {renderInsightCard('Average Fare', `₹${analytics.averageFare}`, 'cash-outline')}
            {renderInsightCard('Total Rides', analytics.totalRides, 'car-sport-outline')}
            {renderInsightCard('Success Rate', `${analytics.completionRate}%`, 'trophy-outline', '#4CAF50')}
            {renderInsightCard('Peak Hours', analytics.peakHours, 'time-outline', '#FF9800')}
          </View>

          <View style={styles.popularRoutes}>
            <Text style={styles.sectionTitle}>Popular Routes</Text>
            {analytics.popularRoutes.map((route, index) => (
              <View key={index} style={styles.routeItem}>
                <View style={styles.routeInfo}>
                  <Text style={styles.routeName}>{route.route}</Text>
                  <Text style={styles.routeCount}>{route.count} rides</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#6366f1" />
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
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
  headerContent: {
    padding: 20,
    paddingBottom: 16,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: '#9ca3af',
    fontSize: 16,
    marginTop: 4,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 24,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_WIDTH,
    borderRadius: 16,
    overflow: 'hidden',
  },
  cardGradient: {
    flex: 1,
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
  popularRoutes: {
    backgroundColor: 'rgba(38, 38, 38, 0.5)',
    borderRadius: 16,
    padding: 16,
  },
  sectionTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  routeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  routeInfo: {
    flex: 1,
  },
  routeName: {
    color: '#ffffff',
    fontSize: 16,
  },
  routeCount: {
    color: '#9ca3af',
    fontSize: 14,
    marginTop: 4,
  },
});

export default AnalyticsScreen;