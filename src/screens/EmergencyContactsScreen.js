import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { db, updateEmergencyContacts } from '../services/firebase';
import { doc, getDoc } from 'firebase/firestore';

const EmergencyContactsScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newContact, setNewContact] = useState({ name: '', phone: '' });

  useEffect(() => {
    loadEmergencyContacts();
  }, []);

  const loadEmergencyContacts = async () => {
    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        setContacts(userData.emergencyContacts || []);
      }
    } catch (error) {
      console.error('Error loading emergency contacts:', error);
      Alert.alert('Error', 'Failed to load emergency contacts');
    } finally {
      setLoading(false);
    }
  };

  const validatePhoneNumber = (phone) => {
    // Basic phone number validation (can be enhanced based on your requirements)
    return phone.length >= 10;
  };

  const handleAddContact = async () => {
    if (!newContact.name.trim()) {
      Alert.alert('Error', 'Please enter a contact name');
      return;
    }

    if (!validatePhoneNumber(newContact.phone)) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return;
    }

    if (contacts.length >= 3) {
      Alert.alert('Error', 'You can only add up to 3 emergency contacts');
      return;
    }

    try {
      setSaving(true);
      const updatedContacts = [...contacts, newContact];
      await updateEmergencyContacts(user.uid, updatedContacts);
      setContacts(updatedContacts);
      setNewContact({ name: '', phone: '' });
      Alert.alert('Success', 'Emergency contact added successfully');
    } catch (error) {
      console.error('Error adding emergency contact:', error);
      Alert.alert('Error', 'Failed to add emergency contact');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteContact = async (index) => {
    Alert.alert(
      'Delete Contact',
      'Are you sure you want to delete this emergency contact?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setSaving(true);
              const updatedContacts = contacts.filter((_, i) => i !== index);
              await updateEmergencyContacts(user.uid, updatedContacts);
              setContacts(updatedContacts);
              Alert.alert('Success', 'Emergency contact deleted successfully');
            } catch (error) {
              console.error('Error deleting emergency contact:', error);
              Alert.alert('Error', 'Failed to delete emergency contact');
            } finally {
              setSaving(false);
            }
          }
        }
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="chevron-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Emergency Contacts</Text>
      </View>

      <ScrollView style={styles.content}>
        <Text style={styles.description}>
          Add up to 3 emergency contacts who will be notified in case of an emergency during your ride.
        </Text>

        <View style={styles.contactsList}>
          {contacts.map((contact, index) => (
            <BlurView key={index} intensity={30} style={styles.contactCard}>
              <View style={styles.contactInfo}>
                <Ionicons name="person" size={24} color="#6366f1" />
                <View style={styles.contactDetails}>
                  <Text style={styles.contactName}>{contact.name}</Text>
                  <Text style={styles.contactPhone}>{contact.phone}</Text>
                </View>
              </View>
              <TouchableOpacity 
                style={styles.deleteButton}
                onPress={() => handleDeleteContact(index)}
              >
                <Ionicons name="trash-outline" size={20} color="#ef4444" />
              </TouchableOpacity>
            </BlurView>
          ))}
        </View>

        {contacts.length < 3 && (
          <BlurView intensity={30} style={styles.addContactForm}>
            <Text style={styles.formTitle}>Add New Contact</Text>
            <TextInput
              style={styles.input}
              placeholder="Contact Name"
              placeholderTextColor="#9ca3af"
              value={newContact.name}
              onChangeText={(text) => setNewContact(prev => ({ ...prev, name: text }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Phone Number"
              placeholderTextColor="#9ca3af"
              keyboardType="phone-pad"
              value={newContact.phone}
              onChangeText={(text) => setNewContact(prev => ({ ...prev, phone: text }))}
            />
            <TouchableOpacity 
              style={styles.addButton}
              onPress={handleAddContact}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.addButtonText}>Add Contact</Text>
              )}
            </TouchableOpacity>
          </BlurView>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 60 : 20,
    paddingBottom: 20,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(18, 18, 18, 0.98)',
  },
  backButton: {
    marginRight: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#ffffff',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  description: {
    fontSize: 14,
    color: '#9ca3af',
    marginBottom: 24,
    lineHeight: 20,
  },
  contactsList: {
    marginBottom: 24,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  contactInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  contactDetails: {
    marginLeft: 12,
    flex: 1,
  },
  contactName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 4,
  },
  contactPhone: {
    fontSize: 14,
    color: '#9ca3af',
  },
  deleteButton: {
    padding: 8,
  },
  addContactForm: {
    backgroundColor: 'rgba(40, 40, 40, 0.5)',
    borderRadius: 12,
    padding: 16,
  },
  formTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 16,
  },
  input: {
    backgroundColor: 'rgba(18, 18, 18, 0.5)',
    borderRadius: 8,
    padding: 12,
    color: '#ffffff',
    marginBottom: 12,
  },
  addButton: {
    backgroundColor: '#6366f1',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  addButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default EmergencyContactsScreen; 