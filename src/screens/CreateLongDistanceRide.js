import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  TextInput,
  Platform,
  ActivityIndicator,
  Alert,
  Modal
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../context/AuthContext';
import { createLongDistanceRide } from '../services/firebase';

const GOOGLE_MAPS_API_KEY = 'AIzaSyBlMciVfNGMCXvdfjULDu8dQ270_7sv57w';

const CreateLongDistanceRide = ({ navigation }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    source: '',
    destination: '',
    date: new Date(),
    departureTime: new Date(),
    seats: '1',
    fare: '',
    isNegotiable: false,
    viaPoints: [],
    vehicle: {
      type: 'Car',
      details: ''
    }
  });
  const [showDateModal, setShowDateModal] = useState(false);
  const [showTimeModal, setShowTimeModal] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());
  const [tempTime, setTempTime] = useState(new Date());
  const [currentViaPoint, setCurrentViaPoint] = useState('');

  const handleCreateRide = async () => {
    if (!formData.source || !formData.destination || !formData.fare) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    try {
      setLoading(true);
      
      // Create a combined date and time
      const rideDateTime = new Date(formData.date);
      const departureTime = new Date(formData.departureTime);
      rideDateTime.setHours(departureTime.getHours());
      rideDateTime.setMinutes(departureTime.getMinutes());
      
      const rideData = {
        ...formData,
        driverId: user.uid,
        driverName: user.displayName,
        status: 'active',
        availableSeats: parseInt(formData.seats),
        fare: parseInt(formData.fare),
        // Format the date as an ISO string for consistent handling
        date: rideDateTime.toISOString(),
        departureTime: departureTime.toLocaleTimeString('en-US', { 
          hour: '2-digit', 
          minute: '2-digit',
          hour12: true 
        }),
        isBooked: false,
        createdAt: new Date().toISOString()
      };

      await createLongDistanceRide(rideData);
      Alert.alert(
        'Success',
        'Your ride has been listed successfully!',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error) {
      console.error('Error creating ride:', error);
      Alert.alert('Error', 'Failed to create ride. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const addViaPoint = () => {
    if (currentViaPoint.trim()) {
      setFormData(prev => ({
        ...prev,
        viaPoints: [...prev.viaPoints, currentViaPoint.trim()]
      }));
      setCurrentViaPoint('');
    }
  };

  const removeViaPoint = (index) => {
    setFormData(prev => ({
      ...prev,
      viaPoints: prev.viaPoints.filter((_, i) => i !== index)
    }));
  };

  const handleDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShowDateModal(false);
    }
    if (selectedDate) {
      setTempDate(selectedDate);
    }
  };

  const handleTimeChange = (event, selectedTime) => {
    if (Platform.OS === 'android') {
      setShowTimeModal(false);
    }
    if (selectedTime) {
      setTempTime(selectedTime);
    }
  };

  const confirmDate = () => {
    setFormData(prev => ({ ...prev, date: tempDate }));
    setShowDateModal(false);
  };

  const confirmTime = () => {
    setFormData(prev => ({ ...prev, departureTime: tempTime }));
    setShowTimeModal(false);
  };

  const formatDate = (date) => {
    const options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
    return date.toLocaleDateString('en-US', options);
  };

  const formatTime = (time) => {
    return time.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });
  };

  return (
    <View style={styles.container}>
      <BlurView intensity={80} style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="chevron-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.title}>Offer a Ride</Text>
      </BlurView>

      <ScrollView 
        style={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.form}>
          {/* Source Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>From</Text>
            <GooglePlacesAutocomplete
              placeholder="Enter pickup location"
              onPress={(data, details = null) => {
                setFormData(prev => ({
                  ...prev,
                  source: data.description
                }));
              }}
              query={{
                key: GOOGLE_MAPS_API_KEY,
                language: 'en',
                components: 'country:in'
              }}
              styles={googlePlacesStyles}
            />
          </View>

          {/* Destination Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>To</Text>
            <GooglePlacesAutocomplete
              placeholder="Enter destination"
              onPress={(data, details = null) => {
                setFormData(prev => ({
                  ...prev,
                  destination: data.description
                }));
              }}
              query={{
                key: GOOGLE_MAPS_API_KEY,
                language: 'en',
                components: 'country:in'
              }}
              styles={googlePlacesStyles}
            />
          </View>

          {/* Via Points */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Via Points (Optional)</Text>
            <View style={styles.viaPointsContainer}>
              {formData.viaPoints.map((point, index) => (
                <View key={index} style={styles.viaPointChip}>
                  <Text style={styles.viaPointText}>{point}</Text>
                  <TouchableOpacity onPress={() => removeViaPoint(index)}>
                    <Ionicons name="close-circle" size={20} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
            <View style={styles.viaPointInput}>
              <TextInput
                style={styles.input}
                value={currentViaPoint}
                onChangeText={setCurrentViaPoint}
                placeholder="Add via point"
                placeholderTextColor="#9ca3af"
              />
              <TouchableOpacity 
                style={styles.addButton}
                onPress={addViaPoint}
              >
                <Ionicons name="add" size={24} color="#ffffff" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Date and Time */}
          <View style={styles.row}>
            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.label}>Date</Text>
              <TouchableOpacity 
                style={styles.dateButton}
                onPress={() => {
                  setTempDate(formData.date);
                  setShowDateModal(true);
                }}
              >
                <Text style={styles.dateButtonText}>
                  {formatDate(formData.date)}
                </Text>
                <Ionicons name="calendar-outline" size={20} color="#6366f1" />
              </TouchableOpacity>
            </View>

            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.label}>Departure Time</Text>
              <TouchableOpacity 
                style={styles.dateButton}
                onPress={() => {
                  setTempTime(formData.departureTime);
                  setShowTimeModal(true);
                }}
              >
                <Text style={styles.dateButtonText}>
                  {formatTime(formData.departureTime)}
                </Text>
                <Ionicons name="time-outline" size={20} color="#6366f1" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Seats and Fare */}
          <View style={styles.row}>
            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.label}>Available Seats</Text>
              <TextInput
                style={styles.input}
                value={formData.seats}
                onChangeText={(value) => setFormData(prev => ({
                  ...prev,
                  seats: value.replace(/[^0-9]/g, '')
                }))}
                keyboardType="numeric"
                placeholder="1"
                placeholderTextColor="#9ca3af"
              />
            </View>

            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.label}>Fare per Seat (₹)</Text>
              <TextInput
                style={styles.input}
                value={formData.fare}
                onChangeText={(value) => setFormData(prev => ({
                  ...prev,
                  fare: value.replace(/[^0-9]/g, '')
                }))}
                keyboardType="numeric"
                placeholder="Enter amount"
                placeholderTextColor="#9ca3af"
              />
            </View>
          </View>

          {/* Negotiable Toggle */}
          <TouchableOpacity 
            style={styles.toggleContainer}
            onPress={() => setFormData(prev => ({
              ...prev,
              isNegotiable: !prev.isNegotiable
            }))}
          >
            <View style={[
              styles.toggle,
              formData.isNegotiable && styles.toggleActive
            ]}>
              <View style={[
                styles.toggleHandle,
                formData.isNegotiable && styles.toggleHandleActive
              ]} />
            </View>
            <Text style={styles.toggleLabel}>Price is negotiable</Text>
          </TouchableOpacity>

          {/* Vehicle Details */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Vehicle Details</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.vehicle.details}
              onChangeText={(value) => setFormData(prev => ({
                ...prev,
                vehicle: {
                  ...prev.vehicle,
                  details: value
                }
              }))}
              placeholder="e.g., White Toyota Innova, KA-01-XX-XXXX"
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={3}
            />
          </View>
        </View>
      </ScrollView>

      <BlurView intensity={80} style={styles.footer}>
        <TouchableOpacity 
          style={[
            styles.createButton,
            (!formData.source || !formData.destination || !formData.fare) && styles.createButtonDisabled
          ]}
          onPress={handleCreateRide}
          disabled={!formData.source || !formData.destination || !formData.fare || loading}
        >
          {loading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.createButtonText}>Create Journey</Text>
          )}
        </TouchableOpacity>
      </BlurView>

      {/* Date Picker Modal */}
      <Modal
        visible={showDateModal}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <BlurView intensity={80} style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Date</Text>
            <DateTimePicker
              testID="datePicker"
              value={tempDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handleDateChange}
              minimumDate={new Date()}
              style={styles.picker}
              textColor="#ffffff"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.modalButtonCancel]}
                onPress={() => setShowDateModal(false)}
              >
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalButton, styles.modalButtonConfirm]}
                onPress={confirmDate}
              >
                <Text style={styles.modalButtonText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </BlurView>
        </View>
      </Modal>

      {/* Time Picker Modal */}
      <Modal
        visible={showTimeModal}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <BlurView intensity={80} style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Time</Text>
            <DateTimePicker
              testID="timePicker"
              value={tempTime}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handleTimeChange}
              style={styles.picker}
              textColor="#ffffff"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.modalButtonCancel]}
                onPress={() => setShowTimeModal(false)}
              >
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalButton, styles.modalButtonConfirm]}
                onPress={confirmTime}
              >
                <Text style={styles.modalButtonText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </BlurView>
        </View>
      </Modal>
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
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    marginRight: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
  },
  content: {
    flex: 1,
  },
  form: {
    padding: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#282828',
    borderRadius: 12,
    padding: 16,
    color: '#ffffff',
    fontSize: 16,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
    gap: 16,
  },
  dateButton: {
    backgroundColor: '#282828',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateButtonText: {
    color: '#ffffff',
    fontSize: 16,
  },
  toggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  toggle: {
    width: 51,
    height: 31,
    backgroundColor: '#282828',
    borderRadius: 15.5,
    padding: 2,
    marginRight: 12,
  },
  toggleActive: {
    backgroundColor: '#22c55e',
  },
  toggleHandle: {
    width: 27,
    height: 27,
    backgroundColor: '#ffffff',
    borderRadius: 13.5,
  },
  toggleHandleActive: {
    transform: [{ translateX: 20 }],
  },
  toggleLabel: {
    color: '#ffffff',
    fontSize: 16,
  },
  viaPointsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  viaPointChip: {
    backgroundColor: '#404040',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  viaPointText: {
    color: '#ffffff',
    fontSize: 14,
  },
  viaPointInput: {
    flexDirection: 'row',
    gap: 8,
  },
  addButton: {
    backgroundColor: '#6366f1',
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    padding: 20,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
  },
  createButton: {
    backgroundColor: '#22c55e',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  createButtonDisabled: {
    backgroundColor: '#404040',
  },
  createButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  iosDatePicker: {
    width: '100%',
    backgroundColor: '#282828',
    marginTop: -8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#282828',
    borderRadius: 16,
    padding: 20,
    width: '90%',
    maxWidth: 400,
  },
  modalTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 20,
    textAlign: 'center',
  },
  picker: {
    height: 200,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonCancel: {
    backgroundColor: '#404040',
  },
  modalButtonConfirm: {
    backgroundColor: '#6366f1',
  },
  modalButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});

const googlePlacesStyles = {
  container: {
    flex: 0,
  },
  textInput: {
    backgroundColor: '#282828',
    color: '#ffffff',
    fontSize: 16,
    borderRadius: 12,
  },
  listView: {
    backgroundColor: '#282828',
    borderRadius: 12,
    marginTop: 8,
  },
  row: {
    backgroundColor: 'transparent',
  },
  description: {
    color: '#ffffff',
  },
};

export default CreateLongDistanceRide; 