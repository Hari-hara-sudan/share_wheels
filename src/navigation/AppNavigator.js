import React, { useEffect, useState } from 'react';
import { auth } from '../services/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity, View, Platform, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { useAuth } from '../context/AuthContext';

// Import screens
import LandingScreen from '../screens/LandingScreen';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import HomeScreen from '../screens/HomeScreen';
import OfferRideScreen from '../screens/OfferRideScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RideDetailsScreen from '../screens/RideDetailsScreen';
import SettingsScreen from '../screens/SettingScreen';
import DriverHomeScreen from '../screens/DriverHomeScreen';
import ActiveRideScreen from '../screens/ActiveRideScreen';
import RatingScreen from '../screens/RatingScreen';
import PaymentScreen from '../screens/PaymentScreen';
import DriverProfileScreen from '../screens/DriverProfileScreen';
import AnalyticsScreen from '../screens/AnalyticsScreen';
import LongDistanceRidesScreen from '../screens/LongDistanceRidesScreen';
import CreateLongDistanceRide from '../screens/CreateLongDistanceRide';
import EmergencyContactsScreen from '../screens/EmergencyContactsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const ProfileStack = createNativeStackNavigator();

const ProfileStackNavigator = () => (
  <ProfileStack.Navigator
    screenOptions={{
      headerShown: false,
      animation: 'slide_from_right',
      gestureEnabled: true,
      gestureDirection: 'horizontal',
    }}
  >
    <ProfileStack.Screen name="ProfileMain" component={ProfileScreen} />
    <ProfileStack.Screen 
      name="Settings" 
      component={SettingsScreen}
      options={({ navigation }) => ({
        headerStyle: { backgroundColor: '#000' },
        headerTintColor: '#fff',
        headerTitle: 'Settings',
        headerShown: true,
        headerLeft: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginLeft: 16, marginRight: 16 }}>
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Ionicons name="settings-outline" size={24} color="#fff" />
          </View>
        ),
        headerTitleStyle: { marginLeft: 16 }
      })}
    />
  </ProfileStack.Navigator>
);

const TabNavigator = () => {
  const { userType } = useAuth();
  console.log('Current userType:', userType); // Add for debugging

  return (
    <Tab.Navigator
      screenOptions={{
        tabBarStyle: {
          backgroundColor: 'rgba(18, 18, 18, 0.98)',
          borderTopColor: '#404040',
          height: Platform.OS === 'ios' ? 85 : 60,
        },
        tabBarActiveTintColor: '#6366f1',
        tabBarInactiveTintColor: '#ffffff',
      }}
    >
      <Tab.Screen
        name="Home"
        component={userType === 'professional' ? DriverHomeScreen : HomeScreen}
        options={{
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen 
        name={userType === 'professional' ? "Analytics" : "Long Distance"}
        component={userType === 'professional' ? AnalyticsScreen : LongDistanceRidesScreen}
        options={{
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons 
              name={userType === 'professional' ? "analytics-outline" : "car-sport-outline"} 
              size={size} 
              color={color} 
            />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={userType === 'professional' ? DriverProfileScreen : ProfileScreen}
        options={{
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const AppNavigator = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return null; // Or a loading screen
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!user ? (
        <>
          <Stack.Screen name="Landing" component={LandingScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="MainApp" component={TabNavigator} />
          <Stack.Screen 
            name="CreateLongDistanceRide"
            component={CreateLongDistanceRide}
            options={{
              presentation: 'modal',
              animation: 'slide_from_bottom'
            }}
          />
          <Stack.Screen 
            name="ActiveRideScreen"
            component={ActiveRideScreen}
            options={{
              headerShown: false
            }}
          />
          <Stack.Screen 
            name="Rating" 
            component={RatingScreen} 
            options={{
              headerShown: false,
              presentation: 'modal',
              animation: 'slide_from_bottom'
            }}
          />
          <Stack.Screen 
            name="PaymentScreen" 
            component={PaymentScreen}
            options={{
              headerShown: false,
              presentation: 'modal'
            }}
          />
          <Stack.Screen 
            name="EmergencyContacts" 
            component={EmergencyContactsScreen}
            options={{
              headerShown: false,
              presentation: 'modal',
              animation: 'slide_from_bottom'
            }}
          />
        </>
      )}
    </Stack.Navigator>
  );
};

const styles = StyleSheet.create({
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '80%',
    marginBottom: Platform.OS === 'ios' ? 85 : 60, // Add space for tab bar
  },
});

export default AppNavigator;