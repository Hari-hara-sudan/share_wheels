import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  Alert,
  ScrollView,
  Linking,
  Image,
  Modal,
} from 'react-native';
import { processPayment } from '../services/firebase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../services/firebase';

const PaymentScreen = ({ route, navigation }) => {
  const [loading, setLoading] = useState(false);
  const { amount, rideId, distance, duration, driverId } = route.params;
  const [selectedMethod, setSelectedMethod] = useState('upi');
  const [isProcessing, setIsProcessing] = useState(false);
  const [driverUpiId, setDriverUpiId] = useState(null);
  const [driverName, setDriverName] = useState('Driver');
  const [qrImageUrl, setQrImageUrl] = useState(null);
  const [showQR, setShowQR] = useState(false);

  // Calculate fare breakdown
  const baseFare = 50;
  const distanceFare = Math.round(distance * 12);
  const timeFare = Math.round(duration * 2);
  const platformFee = Math.round(amount * 0.05);
  const totalFare = amount;

  const paymentMethods = [
    {
      id: 'upi',
      name: 'UPI Payment',
      icon: 'phone-portrait-outline',
      description: 'Google Pay, PhonePe, Paytm, or other UPI apps',
      apps: [
        { name: 'Google Pay', scheme: 'gpay://' },
        { name: 'PhonePe', scheme: 'phonepe://' },
        { name: 'Paytm', scheme: 'paytmmp://' },
      ]
    },
    {
      id: 'cash',
      name: 'Cash',
      icon: 'cash-outline',
      description: 'Pay with cash to driver'
    }
  ];

  useEffect(() => {
    if (driverId) {
      fetchDriverUPI();
    } else {
      console.error('No driverId provided in route params');
    }
  }, [driverId]);

  const fetchDriverUPI = async () => {
    try {
      console.log('Fetching UPI for driver:', driverId);
      const driverDoc = await getDoc(doc(db, 'users', driverId));
      if (driverDoc.exists()) {
        const userData = driverDoc.data();
        const upiId = userData.upiId;
        const name = userData.fullName || 'Driver';
        const qrUrl = userData.qrImageUrl;
        console.log('Found UPI ID:', upiId);
        console.log('Found QR URL:', qrUrl);
        setDriverUpiId(upiId);
        setDriverName(name);
        setQrImageUrl(qrUrl);
        
        if (!upiId && !qrUrl) {
          console.log('Driver has no payment methods set');
          Alert.alert(
            'Cash Payment Only',
            'This driver only accepts cash payments.',
            [{ text: 'OK' }]
          );
          setSelectedMethod('cash');
        }
      } else {
        console.log('No driver document found');
        Alert.alert(
          'Cash Payment Only',
          'Driver information not available. Please use cash payment.',
          [{ text: 'OK' }]
        );
        setSelectedMethod('cash');
      }
    } catch (error) {
      console.error('Error fetching driver UPI:', error);
      Alert.alert(
        'Cash Payment Only',
        'Unable to fetch driver payment details. Please use cash payment.',
        [{ text: 'OK' }]
      );
      setSelectedMethod('cash');
    }
  };

  const handleUPIPayment = async () => {
    try {
      if (!driverUpiId && !qrImageUrl) {
        Alert.alert('Cash Payment Only', 'This driver only accepts cash payments.');
        setSelectedMethod('cash');
        return;
      }

      if (qrImageUrl) {
        setShowQR(true);
        return;
      }

      const upiUrl = `upi://pay?pa=${driverUpiId}&pn=${encodeURIComponent(driverName)}&am=${totalFare}&cu=INR&tn=Ride_${rideId}`;
      const supported = await Linking.canOpenURL(upiUrl);

      if (supported) {
        await Linking.openURL(upiUrl);
        
        Alert.alert(
          'Payment Confirmation',
          'Did you complete the payment?',
          [
            {
              text: 'No',
              style: 'cancel'
            },
            {
              text: 'Yes',
              onPress: async () => {
                try {
                  await processPayment({
                    rideId,
                    amount: totalFare,
                    method: 'upi',
                    status: 'completed',
                    timestamp: new Date(),
                  });
                } catch (error) {
                  console.error('Payment processing error:', error);
                }
                
                navigation.navigate('Rating', {
                  rideId,
                  mode: 'passenger',
                  otherPartyId: driverId
                });
              }
            }
          ]
        );
      } else {
        Alert.alert('No UPI App', 'No UPI app found. Please use cash payment.');
        setSelectedMethod('cash');
      }
    } catch (error) {
      console.error('UPI payment error:', error);
      Alert.alert('Payment Error', 'Unable to process UPI payment. Please use cash payment.');
      setSelectedMethod('cash');
    }
  };

  const handleCashPayment = async () => {
    try {
      // Update payment status in database
      await processPayment({
        rideId,
        amount: totalFare,
        method: 'cash',
        status: 'pending',
        timestamp: new Date(),
      });

      // Update ride status to notify driver
      await updateDoc(doc(db, 'rideRequests', rideId), {
        status: 'awaiting_cash_payment',
        paymentMethod: 'cash',
        paymentAmount: totalFare
      });

      Alert.alert(
        'Cash Payment',
        'Please pay ₹' + totalFare + ' to the driver. The driver will confirm once payment is received.',
        [
          {
            text: 'OK',
            onPress: () => navigation.navigate('Rating', {
              rideId,
              mode: 'passenger',
              otherPartyId: driverId
            })
          }
        ]
      );
    } catch (error) {
      console.error('Cash payment error:', error);
      navigation.navigate('Rating', {
        rideId,
        mode: 'passenger',
        otherPartyId: driverId
      });
    }
  };

  const handlePayment = async () => {
    try {
      setIsProcessing(true);

      if (selectedMethod === 'upi') {
        handleUPIPayment();
      } else if (selectedMethod === 'cash') {
        handleCashPayment();
      }
    } catch (error) {
      console.error('Payment error:', error);
      Alert.alert('Error', 'Unable to process payment, but you can continue to rating screen', [
        {
          text: 'Continue',
          onPress: () => navigation.navigate('Rating', {
            rideId,
            mode: 'passenger',
            otherPartyId: driverId
          })
        }
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  const renderPaymentMethod = (method) => (
    <TouchableOpacity
      key={method.id}
      style={[
        styles.paymentMethod,
        selectedMethod === method.id && styles.selectedMethod
      ]}
      onPress={() => setSelectedMethod(method.id)}
    >
      <View style={styles.methodIcon}>
        <Ionicons 
          name={method.icon} 
          size={24} 
          color={selectedMethod === method.id ? '#6366f1' : '#ffffff'} 
        />
      </View>
      <View style={styles.methodDetails}>
        <Text style={styles.methodName}>{method.name}</Text>
        <Text style={styles.methodDescription}>{method.description}</Text>
      </View>
      <View style={styles.methodSelector}>
        <View style={[
          styles.radioButton,
          selectedMethod === method.id && styles.radioButtonSelected
        ]} />
      </View>
    </TouchableOpacity>
  );

  const renderQRModal = () => (
    <Modal
      animationType="slide"
      transparent={true}
      visible={showQR}
      onRequestClose={() => setShowQR(false)}
    >
      <View style={styles.modalContainer}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Scan QR Code to Pay</Text>
          <Image source={{ uri: qrImageUrl }} style={styles.qrImage} />
          <Text style={styles.modalAmount}>Amount: ₹{totalFare}</Text>
          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={[styles.modalButton, styles.modalCancelButton]}
              onPress={() => setShowQR(false)}
            >
              <Text style={styles.modalButtonText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, styles.modalConfirmButton]}
              onPress={async () => {
                try {
                  await processPayment({
                    rideId,
                    amount: totalFare,
                    method: 'upi',
                    status: 'completed',
                    timestamp: new Date(),
                  });
                  setShowQR(false);
                  navigation.navigate('Rating', {
                    rideId,
                    mode: 'passenger',
                    otherPartyId: driverId
                  });
                } catch (error) {
                  console.error('Payment confirmation error:', error);
                  Alert.alert('Error', 'Failed to confirm payment');
                }
              }}
            >
              <Text style={styles.modalButtonText}>Confirm Payment</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={['#121212', '#1a1a1a']}
        style={styles.gradient}
      >
        <ScrollView>
          <View style={styles.content}>
            {/* Fare Breakdown Card */}
            <View style={styles.fareCard}>
              <Text style={styles.fareTitle}>Fare Breakdown</Text>
              <View style={styles.fareItem}>
                <Text style={styles.fareLabel}>Base Fare</Text>
                <Text style={styles.fareAmount}>₹{baseFare}</Text>
              </View>
              <View style={styles.fareItem}>
                <Text style={styles.fareLabel}>Distance ({distance} km)</Text>
                <Text style={styles.fareAmount}>₹{distanceFare}</Text>
              </View>
              <View style={styles.fareItem}>
                <Text style={styles.fareLabel}>Time ({duration} min)</Text>
                <Text style={styles.fareAmount}>₹{timeFare}</Text>
              </View>
              <View style={styles.fareItem}>
                <Text style={styles.fareLabel}>Platform Fee</Text>
                <Text style={styles.fareAmount}>₹{platformFee}</Text>
              </View>
              <View style={styles.totalFare}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalAmount}>₹{totalFare}</Text>
              </View>
            </View>

            {/* Payment Methods */}
            <Text style={styles.sectionTitle}>Select Payment Method</Text>
            <View style={styles.paymentMethods}>
              {paymentMethods.map(renderPaymentMethod)}
            </View>

            {/* Pay Button */}
            <TouchableOpacity
              style={styles.payButton}
              onPress={handlePayment}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons 
                    name={selectedMethod === 'upi' ? 'phone-portrait-outline' : 'cash-outline'} 
                    size={20} 
                    color="#FFFFFF" 
                  />
                  <Text style={styles.payButtonText}>
                    Pay ₹{totalFare}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {renderQRModal()}
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  gradient: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  fareCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
  },
  fareTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  fareItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  fareLabel: {
    color: '#9ca3af',
    fontSize: 14,
  },
  fareAmount: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  totalFare: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    marginTop: 12,
    paddingTop: 12,
  },
  totalLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  totalAmount: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  paymentMethods: {
    marginBottom: 24,
  },
  paymentMethod: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  selectedMethod: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderColor: 'rgba(99, 102, 241, 0.2)',
    borderWidth: 1,
  },
  methodIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodDetails: {
    flex: 1,
    marginLeft: 12,
  },
  methodName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  methodDescription: {
    color: '#9ca3af',
    fontSize: 12,
  },
  methodSelector: {
    marginLeft: 12,
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(99, 102, 241, 0.2)',
  },
  radioButtonSelected: {
    borderColor: '#6366f1',
    backgroundColor: '#6366f1',
  },
  payButton: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  payButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    width: '90%',
  },
  modalTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 20,
  },
  qrImage: {
    width: 250,
    height: 250,
    borderRadius: 12,
    marginBottom: 20,
  },
  modalAmount: {
    color: '#ffffff',
    fontSize: 16,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    marginHorizontal: 8,
    alignItems: 'center',
  },
  modalCancelButton: {
    backgroundColor: '#3a3a3a',
  },
  modalConfirmButton: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
  },
  modalButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default PaymentScreen;