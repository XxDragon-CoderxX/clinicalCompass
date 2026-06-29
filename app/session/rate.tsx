import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { getReflectionCoachQuestions } from '../../lib/gemini';
import { supabase } from '../../lib/supabase';

const DIMENSIONS = [
  {
    key: 'work_life_balance',
    name: 'Work-life balance',
    description: "How sustainable did this specialty's lifestyle feel?",
    leftLabel: 'Very poor',
    rightLabel: 'Excellent',
  },
  {
    key: 'patient_interaction',
    name: 'Patient interaction',
    description: 'How much direct patient contact was there?',
    leftLabel: 'Very little',
    rightLabel: 'Extensive',
  },
  {
    key: 'stress_level',
    name: 'Stress level',
    description: 'How intense was the clinical environment?',
    leftLabel: 'Very relaxed',
    rightLabel: 'Extremely high',
  },
  {
    key: 'pace',
    name: 'Pace',
    description: 'How fast-paced was the work?',
    leftLabel: 'Very slow',
    rightLabel: 'Extremely fast',
  },
  {
    key: 'interest_level',
    name: 'Interest level',
    description: 'How excited are you about this specialty?',
    leftLabel: 'Not interested',
    rightLabel: 'Extremely interested',
  },
] as const;

type RatingKey = (typeof DIMENSIONS)[number]['key'];

export default function RateScreen() {
  const router = useRouter();
  const { sessionId, specialty } = useLocalSearchParams<{
    sessionId: string;
    specialty: string;
  }>();
  const currentSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';

  const [ratings, setRatings] = useState<Record<RatingKey, number>>({
    work_life_balance: 5,
    patient_interaction: 5,
    stress_level: 5,
    pace: 5,
    interest_level: 5,
  });
  const [saving, setSaving] = useState(false);
  const [showCoach, setShowCoach] = useState(false);
  const [coachQuestions, setCoachQuestions] = useState<string[]>([]);
  const [coachAnswers, setCoachAnswers] = useState<Record<number, string>>({});
  const [coachLoading, setCoachLoading] = useState(false);
  const [savingAnswers, setSavingAnswers] = useState(false);
  const [focusedAnswerIndex, setFocusedAnswerIndex] = useState<number | null>(null);

  const updateRating = (key: RatingKey, value: number) => {
    setRatings((prev) => ({ ...prev, [key]: value }));
  };

  const triggerReflectionCoach = async () => {
    setCoachLoading(true);
    try {
      const { data: sessionData } = await supabase
        .from('sessions')
        .select('notes, specialty, location_name')
        .eq('id', currentSessionId)
        .single();

      if (sessionData?.notes && sessionData.notes.length > 20) {
        const questions = await getReflectionCoachQuestions(
          sessionData.notes,
          sessionData.specialty,
          sessionData.location_name ?? undefined
        );
        if (questions && questions.length > 0) {
          setCoachQuestions(questions);
          setShowCoach(true);
        } else {
          router.replace('/(tabs)');
        }
      } else {
        router.replace('/(tabs)');
      }
    } catch (error) {
      console.log('Coach error (non-fatal):', error);
      router.replace('/(tabs)');
    } finally {
      setCoachLoading(false);
    }
  };

  const handleSave = async () => {
    if (!currentSessionId) {
      Alert.alert('Missing session', 'Please save the session again before rating it.');
      return;
    }

    setSaving(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) {
        Alert.alert('Error', 'Could not get current user.');
        setSaving(false);
        return;
      }

      const { error } = await supabase.from('session_ratings').upsert(
        {
          session_id: currentSessionId,
          user_id: user.id,
          work_life_balance: ratings.work_life_balance,
          patient_interaction: ratings.patient_interaction,
          stress_level: ratings.stress_level,
          pace: ratings.pace,
          interest_level: ratings.interest_level,
        },
        { onConflict: 'session_id' }
      );

      if (error) {
        Alert.alert('Error saving ratings', error.message);
      } else {
        await triggerReflectionCoach();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      Alert.alert('Error saving ratings', message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCoachAnswers = async () => {
    setSavingAnswers(true);
    try {
      const additionalNotes = coachQuestions
        .map((q, i) => (coachAnswers[i] ? `Q: ${q}\nA: ${coachAnswers[i]}` : null))
        .filter(Boolean)
        .join('\n\n');

      if (additionalNotes) {
        const { data: sess } = await supabase
          .from('sessions')
          .select('notes')
          .eq('id', currentSessionId)
          .single();

        const updatedNotes = sess?.notes
          ? `${sess.notes}\n\n--- AI Coach Responses ---\n${additionalNotes}`
          : additionalNotes;

        await supabase
          .from('sessions')
          .update({
            notes: updatedNotes,
            ai_coach_questions: coachQuestions,
            ai_coach_answers: coachAnswers,
          })
          .eq('id', currentSessionId);
      }
      router.replace('/(tabs)');
    } catch (error) {
      console.log('Save coach answers error:', error);
      router.replace('/(tabs)');
    } finally {
      setSavingAnswers(false);
    }
  };

  const hasAnyCoachAnswer = Object.values(coachAnswers).some(
    (answer) => answer.trim().length > 0
  );

  if (!currentSessionId) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.errorTitle}>Session not found.</Text>
        <Text style={styles.errorText}>Please go back and try again.</Text>
        <TouchableOpacity style={styles.dashboardButton} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.dashboardButtonText}>Go to Dashboard</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (coachLoading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color="#4F46E5" style={styles.coachLoader} />
        <Text style={styles.coachLoadingTitle}>
          ✨ AI Reflection Coach is analyzing your session...
        </Text>
        <Text style={styles.coachLoadingSubtitle}>This takes about 10 seconds</Text>
      </View>
    );
  }

  if (showCoach) {
    return (
      <ScrollView style={styles.coachScreen} contentContainerStyle={styles.coachScrollContent}>
        <View style={styles.coachHeader}>
          <View style={styles.coachHeaderRow}>
            <Text style={styles.coachHeaderEmoji}>✨</Text>
            <Text style={styles.coachHeaderTitle}>AI Reflection Coach</Text>
          </View>
          <Text style={styles.coachHeaderSubtitle}>
            Based on your session notes, deepen your reflection with these questions:
          </Text>
        </View>

        <View style={styles.coachContent}>
          {coachQuestions.map((question, index) => (
            <View key={`coach-q-${index}`} style={styles.coachCard}>
              <View style={styles.questionBadge}>
                <Text style={styles.questionBadgeText}>{index + 1}</Text>
              </View>
              <Text style={styles.questionText}>{question}</Text>
              <TextInput
                style={[
                  styles.answerInput,
                  focusedAnswerIndex === index && styles.answerInputFocused,
                ]}
                multiline
                placeholder="Share your thoughts..."
                placeholderTextColor="#94A3B8"
                value={coachAnswers[index] || ''}
                onChangeText={(text) =>
                  setCoachAnswers((prev) => ({ ...prev, [index]: text }))
                }
                onFocus={() => setFocusedAnswerIndex(index)}
                onBlur={() => setFocusedAnswerIndex(null)}
              />
            </View>
          ))}

          {hasAnyCoachAnswer ? (
            <TouchableOpacity
              style={[styles.saveReflectionsButton, savingAnswers && styles.saveButtonDisabled]}
              onPress={handleSaveCoachAnswers}
              disabled={savingAnswers}
            >
              {savingAnswers ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveReflectionsText}>Save Reflections</Text>
              )}
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
            <Text style={styles.skipCoachText}>Skip for now</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Rate This Experience</Text>
        <Text style={styles.headerSubtitle}>How did {specialty || 'this specialty'} feel?</Text>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.subtitleCard}>
          <Text style={styles.subtitleText}>
            These ratings help you compare specialties over time and discover which fields fit
            your personality and goals.
          </Text>
        </View>

        {DIMENSIONS.map((dim) => (
          <View key={dim.key} style={styles.ratingCard}>
            <View style={styles.ratingCardHeader}>
              <Text style={styles.dimensionName}>{dim.name}</Text>
              <Text style={styles.dimensionValue}>
                {ratings[dim.key]}
                <Text style={styles.dimensionMax}>/10</Text>
              </Text>
            </View>

            <Text style={styles.dimensionDescription}>{dim.description}</Text>

            <View style={styles.circlesRow}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((val) => (
                <TouchableOpacity
                  key={val}
                  style={[styles.circle, ratings[dim.key] === val && styles.circleSelected]}
                  onPress={() => updateRating(dim.key, val)}
                >
                  <Text
                    style={[
                      styles.circleText,
                      ratings[dim.key] === val && styles.circleTextSelected,
                    ]}
                  >
                    {val}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.labelsRow}>
              <Text style={styles.labelText}>{dim.leftLabel}</Text>
              <Text style={styles.labelText}>{dim.rightLabel}</Text>
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={[styles.saveButton, saving && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>Save Ratings</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.skipText}>Skip for now</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F0F2FF',
  },
  centerState: {
    flex: 1,
    backgroundColor: '#F0F2FF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  dashboardButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    marginTop: 18,
  },
  dashboardButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  coachLoader: {
    marginBottom: 16,
  },
  coachLoadingTitle: {
    fontSize: 15,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 22,
  },
  coachLoadingSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 8,
    textAlign: 'center',
  },
  coachScreen: {
    flex: 1,
    backgroundColor: '#F0F2FF',
  },
  coachScrollContent: {
    paddingBottom: 40,
  },
  coachHeader: {
    backgroundColor: '#4F46E5',
    paddingTop: 56,
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  coachHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  coachHeaderEmoji: {
    fontSize: 24,
  },
  coachHeaderTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginLeft: 10,
  },
  coachHeaderSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 8,
    lineHeight: 20,
  },
  coachContent: {
    padding: 20,
  },
  coachCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  questionBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  questionBadgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  questionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 22,
    marginBottom: 12,
  },
  answerInput: {
    minHeight: 80,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
    textAlignVertical: 'top',
  },
  answerInputFocused: {
    borderColor: '#4F46E5',
  },
  saveReflectionsButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveReflectionsText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  skipCoachText: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 16,
    padding: 8,
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginTop: 4,
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  subtitleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  subtitleText: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 22,
    textAlign: 'center',
  },
  ratingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  ratingCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dimensionName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  dimensionValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#4F46E5',
  },
  dimensionMax: {
    fontWeight: '400',
    color: '#94A3B8',
  },
  dimensionDescription: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
    marginBottom: 14,
  },
  circlesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 1,
  },
  circleSelected: {
    backgroundColor: '#4F46E5',
  },
  circleText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  circleTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  labelText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  saveButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  skipText: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 16,
  },
});
