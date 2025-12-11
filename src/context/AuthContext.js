import React, { createContext, useState, useContext, useEffect } from 'react';
import { auth, db } from '../services/firebase';
import { doc, getDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { signOut } from 'firebase/auth';

export const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userType, setUserType] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      try {
        // Check for stored user data first
        const [storedUser, storedUserType] = await Promise.all([
          AsyncStorage.getItem('user'),
          AsyncStorage.getItem('userType')
        ]);

        if (storedUser && storedUserType && isMounted) {
          const parsedUser = JSON.parse(storedUser);
          setUser(parsedUser);
          setUserType(storedUserType);
        }

        // Listen for auth state changes
        const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
          if (!isMounted) return;

          if (firebaseUser) {
            try {
              const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
              if (userDoc.exists()) {
                const userData = userDoc.data();
                const fullUserData = { ...firebaseUser, ...userData };
                
                setUser(fullUserData);
                setUserType(userData.userType);
                
                // Update AsyncStorage
                await Promise.all([
                  AsyncStorage.setItem('user', JSON.stringify(fullUserData)),
                  AsyncStorage.setItem('userType', userData.userType)
                ]);
              }
            } catch (error) {
              console.error('Error fetching user data:', error);
            }
          } else {
            // User is signed out
            setUser(null);
            setUserType(null);
            await Promise.all([
              AsyncStorage.removeItem('user'),
              AsyncStorage.removeItem('userType')
            ]);
          }
          setLoading(false);
        });

        return unsubscribe;
      } catch (error) {
        console.error('Auth initialization error:', error);
        setLoading(false);
      }
    };

    initializeAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  const logout = async () => {
    try {
      await signOut(auth);
      await Promise.all([
        AsyncStorage.removeItem('user'),
        AsyncStorage.removeItem('userType')
      ]);
      setUser(null);
      setUserType(null);
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider value={{ user, userType, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);