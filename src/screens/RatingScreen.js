import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, Animated, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { db, addRating } from '../services/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';

// Quick feedback options by rating level
const FEEDBACK_OPTIONS = {
  driver: {
    positive: [
      'Excellent driving',
      'Very punctual',
      'Clean vehicle',
      'Friendly',
      'Safe driver',
      'Great conversation',
      'Professional',
      'Comfortable ride'
    ],
    negative: [
      'Poor driving',
      'Late arrival',
      'Unclean vehicle',
      'Rude behavior',
      'Unsafe driving',
      'Wrong route',
      'Uncomfortable ride'
    ]
  },
  passenger: {
    positive: [
      'Punctual',
      'Polite',
      'Friendly',
      'Respectful',
      'Clean',
      'Great conversation',
      'Ready on time',
      'Clear directions'
    ],
    negative: [
      'Late',
      'Rude',
      'Disrespectful',
      'Messy',
      'Incorrect location',
      'Made me wait',
      'Unclear directions'
    ]
  }
};

const RatingScreen = ({ route, navigation }) => {
  const { rideId, mode, otherPartyId } = route.params;
  const { user } = useAuth();
  const [rating, setRating] = useState(5);
  const [otherPartyName, setOtherPartyName] = useState('');
  const [selectedFeedback, setSelectedFeedback] = useState([]);
  const [starScale] = useState(new Animated.Value(1));
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Determine which feedback options to show
  const targetRole = mode === 'passenger' ? 'driver' : 'passenger';
  const feedbackType = rating >= 4 ? 'positive' : 'negative';
  const feedbackOptions = FEEDBACK_OPTIONS[targetRole][feedbackType];

  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', otherPartyId));
        if (userDoc.exists()) {
          setOtherPartyName(userDoc.data().fullName || 'your ride partner');
        }
      } catch (error) {
        console.error('Error fetching user info:', error);
      }
    };
    fetchUserInfo();
  }, [otherPartyId]);

  const animateStar = () => {
    Animated.sequence([
      Animated.timing(starScale, {
        toValue: 1.2,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(starScale, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleStarPress = (value) => {
    setRating(value);
    setSelectedFeedback([]); // Reset selected feedback when rating changes
    animateStar();
  };

  const toggleFeedbackOption = (option) => {
    setSelectedFeedback(prev => 
      prev.includes(option)
        ? prev.filter(item => item !== option)
        : [...prev, option]
    );
  };

  const handleSubmitRating = async () => {
    try {
      setIsSubmitting(true);
      
      // Create rating data object
      const ratingData = {
        rideId,
        rating,
        feedback: selectedFeedback.join(', '),
        feedbackTags: selectedFeedback,
        fromUserId: user.uid,
        toUserId: otherPartyId,
        userType: mode === 'passenger' ? 'passenger' : 'driver',
        targetType: mode === 'passenger' ? 'driver' : 'passenger',
        timestamp: new Date(),
      };

      // Use the addRating service function to add the rating
      await addRating(ratingData);

      // Update ride status
      await updateDoc(doc(db, 'rideRequests', rideId), {
        status: 'fully_completed',
        [`${mode}Rating`]: rating
      });

      // Navigate to home
      navigation.navigate(mode === 'driver' ? 'DriverHomeScreen' : 'Home');
    } catch (error) {
      console.error('Error submitting rating:', error);
      Alert.alert('Error', 'Failed to submit rating. Please try again.');
      setIsSubmitting(false);
    }
  };

  const getRatingEmoji = () => {
    if (rating === 5) return "🤩";
    if (rating === 4) return "😊";
    if (rating === 3) return "😐";
    if (rating === 2) return "😕";
    return "😞";
  };

  const getRatingLabel = () => {
    if (rating === 5) return "Amazing";
    if (rating === 4) return "Good";
    if (rating === 3) return "Okay";
    if (rating === 2) return "Poor";
    return "Terrible";
  };

  // Skip rating and go home
  const handleSkip = () => {
    navigation.navigate(mode === 'driver' ? 'DriverHomeScreen' : 'Home');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
      <View style={styles.background}>
        <ScrollView 
          contentContainerStyle={styles.scrollContent} 
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.title}>Rate your experience</Text>
            <TouchableOpacity onPress={handleSkip} style={styles.skipButton}>
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          </View>
          
          <View style={styles.emojiContainer}>
            <Text style={styles.emoji}>{getRatingEmoji()}</Text>
            <Text style={styles.ratingText}>{getRatingLabel()}</Text>
          </View>
          
          <View style={styles.ratingContainer}>
            <View style={styles.starsContainer}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => handleStarPress(star)}
                  activeOpacity={0.7}
                  style={styles.starButton}
                >
                  <Animated.View style={star === rating ? {transform: [{scale: starScale}]} : {}}>
                    <Ionicons
                      name={star <= rating ? 'star' : 'star-outline'}
                      size={42}
                      color={star <= rating ? "#FFD700" : "#555555"}
                    />
                  </Animated.View>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.feedbackSection}>
            <Text style={styles.feedbackPrompt}>
              What was {rating >= 4 ? 'great' : 'not so great'} about {otherPartyName}?
            </Text>
            <View style={styles.tagsContainer}>
              {feedbackOptions.map((option) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.tagButton,
                    selectedFeedback.includes(option) && styles.tagButtonSelected
                  ]}
                  onPress={() => toggleFeedbackOption(option)}
                >
                  <Text 
                    style={[
                      styles.tagText,
                      selectedFeedback.includes(option) && styles.tagTextSelected
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.submitButton,
              isSubmitting && styles.submitButtonDisabled
            ]}
            onPress={handleSubmitRating}
            disabled={isSubmitting}
          >
            <View style={styles.submitButtonContent}>
              <Text style={styles.submitButtonText}>
                {isSubmitting ? 'Submitting...' : 'Submit Rating'}
              </Text>
            </View>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  background: {
    flex: 1,
    backgroundColor: '#121212',
  },
  scrollContent: {
    flexGrow: 1,
    paddingVertical: 30,
    paddingHorizontal: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '700',
  },
  skipButton: {
    padding: 8,
  },
  skipText: {
    color: '#9ca3af',
    fontSize: 16,
  },
  emojiContainer: {
    alignItems: 'center',
    marginVertical: 20,
  },
  emoji: {
    fontSize: 72,
    marginBottom: 8,
  },
  ratingText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '600',
  },
  ratingContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  starsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: 20,
  },
  starButton: {
    padding: 8,
  },
  feedbackSection: {
    marginTop: 20,
    marginBottom: 30,
  },
  feedbackPrompt: {
    color: '#ffffff',
    fontSize: 18,
    marginBottom: 20,
    textAlign: 'center',
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  tagButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 50,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  tagButtonSelected: {
    backgroundColor: 'rgba(255, 215, 0, 0.1)',
    borderColor: '#FFD700',
  },
  tagText: {
    color: '#9ca3af',
    fontSize: 15,
    fontWeight: '500',
  },
  tagTextSelected: {
    color: '#FFD700',
    fontWeight: '600',
  },
  submitButton: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
    marginVertical: 10,
    backgroundColor: 'rgba(255, 215, 0, 0.1)',
    borderWidth: 1,
    borderColor: '#FFD700',
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonContent: {
    padding: 18,
    alignItems: 'center',
  },
  submitButtonText: {
    color: '#FFD700',
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});

export default RatingScreen;