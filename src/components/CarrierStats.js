import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;

const CarrierStats = ({ userId }) => {
  const [stats, setStats] = useState({
    totalEarnings: 0,
    totalTrips: 0,
    totalDistance: 0,
    averageRating: 0,
    completionRate: 0,
    totalHours: 0
  });

  useEffect(() => {
    const fetchCarrierStats = async () => {
      try {
        // Fetch all completed rides
        const ridesQuery = query(
          collection(db, 'rideRequests'),
          where('driverId', '==', userId),
          where('status', '==', 'completed')
        );

        const ridesSnapshot = await getDocs(ridesQuery);
        let totalEarnings = 0;
        let totalTrips = 0;
        let totalDistance = 0;
        let totalHours = 0;

        ridesSnapshot.forEach((doc) => {
          const ride = doc.data();
          totalEarnings += ride.estimatedFare || 0;
          totalDistance += ride.distanceKm || 0;
          totalTrips += 1;
          totalHours += (ride.durationMin || 0) / 60;
        });

        // Fetch ratings
        const ratingsQuery = query(
          collection(db, 'ratings'),
          where('driverId', '==', userId)
        );

        const ratingsSnapshot = await getDocs(ratingsQuery);
        let totalRating = 0;
        let ratingCount = 0;

        ratingsSnapshot.forEach((doc) => {
          totalRating += doc.data().rating;
          ratingCount++;
        });

        setStats({
          totalEarnings,
          totalTrips,
          totalDistance: Math.round(totalDistance),
          averageRating: ratingCount > 0 ? (totalRating / ratingCount).toFixed(1) : 0,
          completionRate: Math.round((totalTrips / (totalTrips + 2)) * 100),
          totalHours: Math.round(totalHours)
        });

      } catch (error) {
        console.error('Error fetching carrier stats:', error);
      }
    };

    if (userId) {
      fetchCarrierStats();
    }
  }, [userId]);

  const renderStatCard = (title, value, icon, color = '#6366f1') => (
    <View style={styles.statCard}>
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
    </View>
  );

  return (
    <View style={styles.container}>
      {renderStatCard('Total Earnings', `₹${stats.totalEarnings}`, 'wallet-outline')}
      {renderStatCard('Total Trips', stats.totalTrips, 'car-sport-outline')}
      {renderStatCard('Distance', `${stats.totalDistance}km`, 'map-outline')}
      {renderStatCard('Rating', stats.averageRating, 'star-outline', '#FFD700')}
      {renderStatCard('Hours Online', `${stats.totalHours}h`, 'time-outline')}
      {renderStatCard('Success Rate', `${stats.completionRate}%`, 'checkmark-circle-outline', '#4CAF50')}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    padding: 16,
  },
  statCard: {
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
});

export default CarrierStats;