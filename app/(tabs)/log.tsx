import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { supabase } from '../../lib/supabase';
import type { Location as LocationRecord, PurposeType } from '../../types';

// ── Constants ──
const SPECIALTY_SUGGESTIONS = [
  'Pathology', 'Surgery', 'Cardiology', 'Pediatrics', 'Radiology',
  'Emergency Medicine', 'Family Medicine', 'Psychiatry', 'Neurology',
  'Urgent Care', 'Orthopedics', 'OB/GYN', 'Internal Medicine', 'Oncology',
];

const PURPOSE_OPTIONS: { label: string; value: PurposeType }[] = [
  { label: 'Shadowing', value: 'shadowing' },
  { label: 'Medical Scribing', value: 'scribing' },
  { label: 'Med Camp', value: 'med_camp' },
  { label: 'Volunteer', value: 'volunteer' },
  { label: 'Research', value: 'research' },
  { label: 'Clinical Observation', value: 'clinical_observation' },
];

const THEME_TAGS = [
  'patient communication', 'ethics', 'teamwork', 'leadership',
  'clinical decision-making', 'compassion', 'health disparities',
  'critical thinking', 'diversity', 'end-of-life care', 'cultural competency',
];

const REFLECTION_PROMPTS = [
  'What did you observe today?',
  'What surprised you?',
  'What did you learn about patient care?',
  'Memorable patient interaction?',
];

interface FormData {
  date: string;
  location: string;
  physician: string;
  specialty: string;
  startTime: string;
  endTime: string;
  notes: string;
}

function parseTimeToMinutes(timeStr: string): number | null {
  if (!timeStr || timeStr.trim() === '') return null;

  const str = timeStr.trim().toUpperCase();

  const ampmMatch = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1], 10);
    const minutes = parseInt(ampmMatch[2], 10);
    const period = ampmMatch[3];
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }

  const simpleAmpm = str.match(/^(\d{1,2})\s*(AM|PM)$/);
  if (simpleAmpm) {
    let hours = parseInt(simpleAmpm[1], 10);
    const period = simpleAmpm[2];
    if (hours < 1 || hours > 12) return null;
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60;
  }

  const militaryMatch = str.match(/^(\d{1,2}):(\d{2})$/);
  if (militaryMatch) {
    const hours = parseInt(militaryMatch[1], 10);
    const minutes = parseInt(militaryMatch[2], 10);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  const compactMatch = str.match(/^(\d{3,4})$/);
  if (compactMatch) {
    const raw = compactMatch[1];
    const hours = parseInt(raw.slice(0, -2), 10);
    const minutes = parseInt(raw.slice(-2), 10);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  return null;
}

function formatMinutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:00`;
}

function getTodayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateDisplay(isoDate: string): string {
  return new Date(isoDate + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function LogSessionScreen() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [selectedPurpose, setSelectedPurpose] = useState<PurposeType>('shadowing');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [expandedPrompts, setExpandedPrompts] = useState<number[]>([]);
  const [promptResponses, setPromptResponses] = useState<Record<number, string>>({});
  const [showSpecialtySuggestions, setShowSpecialtySuggestions] = useState(false);
  const [locationSuggestions, setLocationSuggestions] = useState<LocationRecord[]>([]);
  const [showDateInput, setShowDateInput] = useState(false);
  const [startTimeError, setStartTimeError] = useState('');
  const [endTimeError, setEndTimeError] = useState('');
  const [timeRangeError, setTimeRangeError] = useState('');
  const [calculatedHours, setCalculatedHours] = useState<number | null>(null);

  const { control, handleSubmit, watch, setValue, getValues } = useForm<FormData>({
    defaultValues: {
      date: getTodayISO(),
      location: '',
      physician: '',
      specialty: '',
      startTime: '',
      endTime: '',
      notes: '',
    },
  });

  const startTime = watch('startTime');
  const endTime = watch('endTime');
  const locationText = watch('location');

  function validateAndCalculateHours(start: string, end: string) {
    setStartTimeError('');
    setEndTimeError('');
    setTimeRangeError('');
    setCalculatedHours(null);

    if (!start && !end) return;

    const startMins = parseTimeToMinutes(start);
    const endMins = parseTimeToMinutes(end);

    if (start && startMins === null) {
      setStartTimeError('Invalid time format. Try "8:00 AM" or "08:00"');
      return;
    }

    if (end && endMins === null) {
      setEndTimeError('Invalid time format. Try "3:00 PM" or "15:00"');
      return;
    }

    if (startMins !== null && endMins !== null) {
      if (endMins <= startMins) {
        setTimeRangeError('End time must be after start time');
        return;
      }
      const hours = (endMins - startMins) / 60;
      setCalculatedHours(Math.round(hours * 10) / 10);
    }
  }

  // Fetch location suggestions
  useEffect(() => {
    const fetchLocations = async () => {
      if (!locationText || locationText.length < 2) {
        setLocationSuggestions([]);
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from('locations')
        .select('*')
        .eq('user_id', user.id)
        .ilike('name', `%${locationText}%`)
        .limit(5);

      if (data) setLocationSuggestions(data as LocationRecord[]);
    };

    const timer = setTimeout(fetchLocations, 300);
    return () => clearTimeout(timer);
  }, [locationText]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const togglePrompt = (index: number) => {
    setExpandedPrompts((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const onSave = async (formData: FormData) => {
    // Validate
    if (!formData.location.trim()) {
      Alert.alert('Missing Field', 'Location is required.');
      return;
    }
    if (!formData.date.trim()) {
      Alert.alert('Missing Field', 'Date is required.');
      return;
    }
    if (!formData.specialty.trim()) {
      Alert.alert('Missing Field', 'Specialty is required.');
      return;
    }
    if (!formData.startTime.trim()) {
      Alert.alert('Missing Field', 'Start time is required.');
      return;
    }
    if (!formData.endTime.trim()) {
      Alert.alert('Missing Field', 'End time is required.');
      return;
    }

    if (timeRangeError || startTimeError || endTimeError) {
      Alert.alert('Invalid Time', 'Please fix the time errors before saving.');
      return;
    }
    if (!formData.startTime || !formData.endTime) {
      Alert.alert('Missing Time', 'Please enter both start and end times.');
      return;
    }

    const startMins = parseTimeToMinutes(formData.startTime);
    const endMins = parseTimeToMinutes(formData.endTime);
    if (startMins === null) {
      setStartTimeError('Invalid time format. Try "8:00 AM" or "08:00"');
      Alert.alert('Invalid Time', 'Please fix the time errors before saving.');
      return;
    }
    if (endMins === null) {
      setEndTimeError('Invalid time format. Try "3:00 PM" or "15:00"');
      Alert.alert('Invalid Time', 'Please fix the time errors before saving.');
      return;
    }
    const currentCalculatedHours = Math.round(((endMins - startMins) / 60) * 10) / 10;
    if (endMins <= startMins || currentCalculatedHours <= 0) {
      setTimeRangeError('End time must be after start time');
      Alert.alert('Invalid Time Range', 'End time must be after start time.');
      return;
    }
    setCalculatedHours(currentCalculatedHours);

    setSaving(true);

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        Alert.alert('Error', 'Could not get current user.');
        setSaving(false);
        return;
      }

      let locationId: string | null = null;
      let physicianId: string | null = null;
      const locationName = formData.location.trim();
      const physicianName = formData.physician.trim();
      const specialtyName = formData.specialty.trim();

      // Find or create location without relying on a database upsert constraint.
      const { data: existingLocations, error: existingLocationError } = await supabase
        .from('locations')
        .select('id')
        .eq('user_id', user.id)
        .ilike('name', locationName)
        .limit(1);

      if (existingLocationError) throw existingLocationError;

      if (existingLocations && existingLocations.length > 0) {
        locationId = existingLocations[0].id;
      } else {
        const { data: locationData, error: locationError } = await supabase
          .from('locations')
          .insert({ user_id: user.id, name: locationName, country: 'USA' })
          .select('id')
          .single();

        if (locationError) throw locationError;
        locationId = locationData.id;
      }

      // Find or create physician if provided.
      if (physicianName) {
        const { data: existingPhysicians, error: existingPhysicianError } = await supabase
          .from('physicians')
          .select('id')
          .eq('user_id', user.id)
          .ilike('name', physicianName)
          .limit(1);

        if (existingPhysicianError) throw existingPhysicianError;

        if (existingPhysicians && existingPhysicians.length > 0) {
          physicianId = existingPhysicians[0].id;
        } else {
          const { data: physicianData, error: physicianError } = await supabase
            .from('physicians')
            .insert({
              user_id: user.id,
              name: physicianName,
              specialty: specialtyName,
              location_id: locationId,
            })
            .select('id')
            .single();

          if (physicianError) throw physicianError;
          physicianId = physicianData.id;
        }
      }

      // Build reflection notes
      const promptNotes = Object.entries(promptResponses)
        .filter(([, val]) => val.trim())
        .map(([idx, val]) => `Q: ${REFLECTION_PROMPTS[Number(idx)]}\nA: ${val.trim()}`)
        .join('\n\n');

      const combinedNotes = [promptNotes, formData.notes.trim()].filter(Boolean).join('\n\n---\n\n');

      // Insert session
      const startTimeFormatted = formatMinutesToTime(startMins);
      const endTimeFormatted = formatMinutesToTime(endMins);

      const { data: sessionData, error: sessionError } = await supabase
        .from('sessions')
        .insert({
          user_id: user.id,
          date: formData.date.trim(),
          start_time: startTimeFormatted,
          end_time: endTimeFormatted,
          location_id: locationId,
          location_name: locationName,
          physician_id: physicianId,
          physician_name: physicianName || null,
          specialty: specialtyName,
          purpose: selectedPurpose,
          notes: combinedNotes || null,
        })
        .select('id')
        .single();

      if (sessionError) {
        Alert.alert('Error', sessionError.message);
        setSaving(false);
        return;
      }

      const newSessionId = sessionData.id;

      // Save tags
      for (const tagName of selectedTags) {
        try {
          const { data: tagData, error: tagError } = await supabase
            .from('tags')
            .upsert({ user_id: user.id, name: tagName }, { onConflict: 'user_id,name' })
            .select()
            .single();

          if (tagError) {
            console.log('Tag upsert error:', tagError);
            continue;
          }

          if (tagData?.id) {
            const { error: sessionTagError } = await supabase.from('session_tags').insert({
              session_id: newSessionId,
              tag_id: tagData.id,
              user_id: user.id,
            });
            if (sessionTagError) {
              console.log('Session tag insert error:', sessionTagError);
            }
          }
        } catch (tagSaveError) {
          console.log('Tag save error:', tagSaveError);
        }
      }

      // Navigate to rating screen
      router.push(
        `/session/rate?sessionId=${newSessionId}&specialty=${encodeURIComponent(specialtyName)}`
      );
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to save session.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Log Session</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── SECTION 1: Session Details ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>SESSION DETAILS</Text>

            {/* Date */}
            <View style={styles.formRow}>
              <View style={[styles.iconBox, { backgroundColor: '#EEF2FF' }]}>
                <Text style={styles.iconEmoji}>📅</Text>
              </View>
              <Text style={styles.formLabel}>Date</Text>
              {showDateInput ? (
                <Controller
                  control={control}
                  name="date"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      style={styles.formInput}
                      value={value}
                      onChangeText={onChange}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#94A3B8"
                      onBlur={() => setShowDateInput(false)}
                      autoFocus
                    />
                  )}
                />
              ) : (
                <TouchableOpacity onPress={() => setShowDateInput(true)}>
                  <Text style={styles.formValueText}>
                    {formatDateDisplay(getValues('date'))}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Location */}
            <View style={styles.formRow}>
              <View style={[styles.iconBox, { backgroundColor: '#ECFDF5' }]}>
                <Text style={styles.iconEmoji}>📍</Text>
              </View>
              <Text style={styles.formLabel}>Location</Text>
              <Controller
                control={control}
                name="location"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.formInput}
                    value={value}
                    onChangeText={onChange}
                    placeholder="Hospital, clinic, etc."
                    placeholderTextColor="#94A3B8"
                  />
                )}
              />
            </View>
            {locationSuggestions.length > 0 && (
              <View style={styles.suggestionsContainer}>
                {locationSuggestions.map((loc) => (
                  <TouchableOpacity
                    key={loc.id}
                    style={styles.suggestionItem}
                    onPress={() => {
                      setValue('location', loc.name);
                      setLocationSuggestions([]);
                    }}
                  >
                    <Text style={styles.suggestionText}>📍 {loc.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Physician */}
            <View style={styles.formRow}>
              <View style={[styles.iconBox, { backgroundColor: '#FEF3C7' }]}>
                <Text style={styles.iconEmoji}>👨‍⚕️</Text>
              </View>
              <Text style={styles.formLabel}>Physician</Text>
              <Controller
                control={control}
                name="physician"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.formInput}
                    value={value}
                    onChangeText={onChange}
                    placeholder="Dr. Name or PA Name"
                    placeholderTextColor="#94A3B8"
                  />
                )}
              />
            </View>

            {/* Specialty */}
            <View style={styles.formRow}>
              <View style={[styles.iconBox, { backgroundColor: '#F5F3FF' }]}>
                <Text style={styles.iconEmoji}>🩺</Text>
              </View>
              <Text style={styles.formLabel}>Specialty</Text>
              <Controller
                control={control}
                name="specialty"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.formInput}
                    value={value}
                    onChangeText={(text) => {
                      onChange(text);
                      setShowSpecialtySuggestions(true);
                    }}
                    placeholder="e.g. Pathology, Surgery..."
                    placeholderTextColor="#94A3B8"
                    onFocus={() => setShowSpecialtySuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSpecialtySuggestions(false), 200)}
                  />
                )}
              />
            </View>
            {showSpecialtySuggestions && (
              <View style={styles.chipContainer}>
                {SPECIALTY_SUGGESTIONS.filter((s) =>
                  s.toLowerCase().includes((getValues('specialty') || '').toLowerCase())
                ).map((spec) => (
                  <TouchableOpacity
                    key={spec}
                    style={styles.suggestionChip}
                    onPress={() => {
                      setValue('specialty', spec);
                      setShowSpecialtySuggestions(false);
                    }}
                  >
                    <Text style={styles.suggestionChipText}>{spec}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Start Time */}
            <View style={styles.formRow}>
              <View style={[styles.iconBox, { backgroundColor: '#EEF2FF' }]}>
                <Text style={styles.iconEmoji}>🕐</Text>
              </View>
              <Text style={styles.formLabel}>Start</Text>
              <Controller
                control={control}
                name="startTime"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.formInput}
                    value={value}
                    onChangeText={(text) => {
                      onChange(text);
                      validateAndCalculateHours(text, endTime);
                    }}
                    onBlur={() => validateAndCalculateHours(startTime, endTime)}
                    placeholder="e.g. 8:00 AM or 08:00"
                    placeholderTextColor="#94A3B8"
                  />
                )}
              />
            </View>
            <Text style={styles.timeHint}>Format: 8:00 AM, 3:00 PM, or 14:00</Text>
            {startTimeError ? (
              <Text style={styles.fieldError}>{startTimeError}</Text>
            ) : null}

            {/* End Time */}
            <View style={[styles.formRow, { borderBottomWidth: 0 }]}>
              <View style={[styles.iconBox, { backgroundColor: '#EEF2FF' }]}>
                <Text style={styles.iconEmoji}>🕐</Text>
              </View>
              <Text style={styles.formLabel}>End</Text>
              <Controller
                control={control}
                name="endTime"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.formInput}
                    value={value}
                    onChangeText={(text) => {
                      onChange(text);
                      validateAndCalculateHours(startTime, text);
                    }}
                    onBlur={() => validateAndCalculateHours(startTime, endTime)}
                    placeholder="e.g. 3:00 PM or 15:00"
                    placeholderTextColor="#94A3B8"
                  />
                )}
              />
            </View>
            <Text style={styles.timeHint}>Format: 8:00 AM, 3:00 PM, or 14:00</Text>
            {endTimeError ? (
              <Text style={styles.fieldError}>{endTimeError}</Text>
            ) : null}
            {timeRangeError ? (
              <View style={styles.timeRangeErrorBox}>
                <Text style={styles.timeRangeErrorText}>⚠️ {timeRangeError}</Text>
              </View>
            ) : null}
            {calculatedHours !== null ? (
              <View style={styles.hoursBadge}>
                <Text style={styles.hoursBadgeText}>
                  ✓ {calculatedHours} hrs auto-calculated
                </Text>
              </View>
            ) : startTime && endTime && !timeRangeError && !startTimeError && !endTimeError ? (
              <ActivityIndicator size="small" color="#4F46E5" />
            ) : null}
          </View>

          {/* ── SECTION 2: Type of Experience ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>TYPE OF EXPERIENCE</Text>
            <View style={styles.pillContainer}>
              {PURPOSE_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    styles.pill,
                    selectedPurpose === opt.value && styles.pillSelected,
                  ]}
                  onPress={() => setSelectedPurpose(opt.value)}
                >
                  <Text
                    style={[
                      styles.pillText,
                      selectedPurpose === opt.value && styles.pillTextSelected,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── SECTION 3: Reflection ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>REFLECTION</Text>
            <Text style={styles.cardSubtitle}>
              Answer any prompts or write freely
            </Text>

            {REFLECTION_PROMPTS.map((prompt, idx) => (
              <View key={idx} style={styles.promptWrapper}>
                <TouchableOpacity
                  style={styles.promptCard}
                  onPress={() => togglePrompt(idx)}
                >
                  <Text style={styles.promptIcon}>💡</Text>
                  <Text style={styles.promptText}>{prompt}</Text>
                  <Text style={styles.promptChevron}>
                    {expandedPrompts.includes(idx) ? '▾' : '›'}
                  </Text>
                </TouchableOpacity>
                {expandedPrompts.includes(idx) && (
                  <TextInput
                    style={styles.promptInput}
                    multiline
                    placeholder="Write your reflection..."
                    placeholderTextColor="#94A3B8"
                    value={promptResponses[idx] || ''}
                    onChangeText={(text) =>
                      setPromptResponses((prev) => ({ ...prev, [idx]: text }))
                    }
                  />
                )}
              </View>
            ))}

            <Text style={styles.notesLabel}>Additional notes (optional)</Text>
            <Controller
              control={control}
              name="notes"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  style={styles.notesInput}
                  multiline
                  value={value}
                  onChangeText={onChange}
                  placeholder="General notes about this session..."
                  placeholderTextColor="#94A3B8"
                />
              )}
            />
          </View>

          {/* ── SECTION 4: Theme Tags ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>THEME TAGS</Text>
            <Text style={styles.cardSubtitle}>Tag themes for interview prep</Text>
            <View style={styles.tagContainer}>
              {THEME_TAGS.map((tag) => (
                <TouchableOpacity
                  key={tag}
                  style={[
                    styles.tag,
                    selectedTags.includes(tag) && styles.tagSelected,
                  ]}
                  onPress={() => toggleTag(tag)}
                >
                  <Text
                    style={[
                      styles.tagText,
                      selectedTags.includes(tag) && styles.tagTextSelected,
                    ]}
                  >
                    {tag}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── SAVE BUTTON ── */}
          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSubmit(onSave)}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveButtonText}>Save Session</Text>
            )}
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F0F2FF',
  },
  flex1: {
    flex: 1,
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },

  // ── Card ──
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  cardTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 14,
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: -8,
    marginBottom: 14,
  },

  // ── Form rows ──
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: '#F1F5F9',
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconEmoji: {
    fontSize: 16,
  },
  formLabel: {
    fontSize: 13,
    color: '#475569',
    flex: 1,
    marginLeft: 10,
  },
  formInput: {
    fontSize: 14,
    color: '#0F172A',
    textAlign: 'right',
    minWidth: 120,
    paddingVertical: 4,
  },
  formValueText: {
    fontSize: 14,
    color: '#4F46E5',
    fontWeight: '600',
  },

  // ── Suggestions ──
  suggestionsContainer: {
    marginTop: 4,
    marginBottom: 4,
    paddingLeft: 42,
  },
  suggestionItem: {
    paddingVertical: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: '#F1F5F9',
  },
  suggestionText: {
    fontSize: 13,
    color: '#475569',
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    paddingLeft: 42,
    marginBottom: 4,
  },
  suggestionChip: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  suggestionChipText: {
    fontSize: 12,
    color: '#4F46E5',
    fontWeight: '500',
  },

  timeHint: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 3,
    marginLeft: 42,
  },
  fieldError: {
    color: '#EF4444',
    fontSize: 12,
    marginTop: 4,
    marginLeft: 42,
  },
  timeRangeErrorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeRangeErrorText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  hoursBadge: {
    backgroundColor: '#ECFDF5',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  hoursBadgeText: {
    color: '#059669',
    fontSize: 13,
    fontWeight: '700',
  },

  // ── Purpose pills ──
  pillContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  pillSelected: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  pillText: {
    color: '#64748B',
    fontSize: 13,
  },
  pillTextSelected: {
    color: '#FFFFFF',
  },

  // ── Prompts ──
  promptWrapper: {
    marginBottom: 8,
  },
  promptCard: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promptIcon: {
    fontSize: 16,
  },
  promptText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: '#4F46E5',
  },
  promptChevron: {
    color: '#94A3B8',
    fontSize: 16,
  },
  promptInput: {
    minHeight: 80,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    fontSize: 13,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 8,
    textAlignVertical: 'top',
  },

  // ── Notes ──
  notesLabel: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 8,
    marginTop: 4,
  },
  notesInput: {
    height: 100,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    textAlignVertical: 'top',
  },

  // ── Tags ──
  tagContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  tag: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tagSelected: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  tagText: {
    fontSize: 12,
    color: '#475569',
  },
  tagTextSelected: {
    color: '#FFFFFF',
  },

  // ── Save button ──
  saveButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 40,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
});
