import { createRide, auth } from './firebase.js';
import { signInWithEmailAndPassword } from 'firebase/auth';

const testRide = async () => {
  try {
    console.log('Starting test ride creation...');
    
    // First authenticate
    await signInWithEmailAndPassword(auth, "pavi@gmail.com", "test1234");
    
    const testRideData = {
      driverId: 'rajageethan@gmail.com',
      passengerId: 'nanthini@gamil.com',
      vehicle: {
        make: 'Toyota',
        model: 'Camry',
        plateNumber: 'TEST123'
      },
      pickupLocation: {
        latitude: 37.7749,
        longitude: -122.4194,
        address: '123 Test St'
      },
      dropLocation: {
        latitude: 37.7755,
        longitude: -122.4182,
        address: '456 Sample Ave'
      },
      status: 'pending',
      fare: 25.00,
      distanceKm: 5,
      paymentStatus: 'pending',
      paymentMethod: 'card'
    };
    
    const result = await createRide(testRideData);
    console.log('Test completed successfully:', result);
  } catch (error) {
    console.error('Test failed:', error);
  }
};

testRide();