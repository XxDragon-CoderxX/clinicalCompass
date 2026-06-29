import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { DashboardSummary, Profile } from '../types';

type ProfileFieldKey = 'full_name' | 'school' | 'graduation_year' | 'amcas_goal_hrs';

type EditingField = {
  key: ProfileFieldKey;
  label: string;
  value: string;
  numeric: boolean;
} | null;

function createEmptySummary(userId: string): DashboardSummary {
  return {
    user_id: userId,
    total_sessions: 0,
    total_hours: 0,
    specialty_count: 0,
    location_count: 0,
    physician_count: 0,
    reflection_count: 0,
  };
}

function getInitials(profile: Profile | null, user: User | null): string {
  const source = profile?.full_name || user?.email || 'Student';
  const parts = source.replace(/@.*/, '').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function formatValue(value: string | number | null | undefined, fallback = 'Not set'): string {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

export default function ProfileScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [editingField, setEditingField] = useState<EditingField>(null);

  const fetchProfile = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError(null);

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const currentUser = userData.user;

      if (userError || !currentUser) {
        setError('Not authenticated');
        setUser(null);
        setProfile(null);
        setSummary(null);
        return;
      }

      setUser(currentUser);

      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', currentUser.id)
        .maybeSingle();

      if (profileError) {
        console.log('Profile error:', profileError);
      }
      setProfile((profileData as Profile) || null);

      const { data: summaryData, error: summaryError } = await supabase
        .from('dashboard_summary')
        .select('*')
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (summaryError) {
        console.log('Dashboard summary error:', summaryError);
      }
      setSummary(summaryData ? (summaryData as DashboardSummary) : createEmptySummary(currentUser.id));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load profile';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchProfile(false);
  }, [fetchProfile]);

  const saveProfileField = useCallback(async (key: ProfileFieldKey, rawValue: string, numeric: boolean) => {
    if (!user) return;

    const cleanValue = rawValue.trim();
    const nextValue = numeric ? Number(cleanValue) : cleanValue;

    if (numeric && (!Number.isFinite(nextValue) || Number(nextValue) < 0)) {
      Alert.alert('Invalid Value', 'Please enter a valid number.');
      return;
    }

    setSaving(true);
    try {
      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({ [key]: nextValue })
        .eq('id', user.id)
        .select('*')
        .maybeSingle();

      if (updateError) {
        Alert.alert('Could not save', updateError.message);
        return;
      }

      if (data) setProfile(data as Profile);
      setEditingField(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save profile';
      Alert.alert('Could not save', message);
    } finally {
      setSaving(false);
    }
  }, [user]);

  const promptForField = useCallback((
    key: ProfileFieldKey,
    label: string,
    currentValue: string,
    numeric = false
  ) => {
    if (Platform.OS === 'ios' && Alert.prompt) {
      Alert.prompt(
        label,
        `Update ${label.toLowerCase()}`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Save',
            onPress: (value?: string) => saveProfileField(key, value || '', numeric),
          },
        ],
        'plain-text',
        currentValue,
        numeric ? 'number-pad' : 'default'
      );
      return;
    }

    setEditingField({ key, label, value: currentValue, numeric });
  }, [saveProfileField]);

  const handleSignOut = useCallback(() => {
    Alert.alert(
      'Sign out?',
      'You can sign back in anytime.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await supabase.auth.signOut();
              router.replace('/(auth)/login');
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Could not sign out';
              Alert.alert('Sign out failed', message);
            }
          },
        },
      ]
    );
  }, [router]);

  if (loading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.tryAgainButton} onPress={() => fetchProfile()}>
          <Text style={styles.tryAgainText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4F46E5" />
      }
    >
      <View style={styles.hero}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{getInitials(profile, user)}</Text>
        </View>
        <Text style={styles.nameText}>{profile?.full_name || user?.email?.split('@')[0] || 'Student'}</Text>
        <Text style={styles.emailText}>{user?.email || profile?.email || ''}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.card}>
          <SettingsRow
            label="Full Name"
            value={formatValue(profile?.full_name)}
            editable
            onPress={() => promptForField('full_name', 'Full Name', profile?.full_name || '')}
          />
          <SettingsRow label="Email" value={user?.email || profile?.email || 'Not set'} />
          <SettingsRow
            label="School"
            value={formatValue(profile?.school)}
            editable
            onPress={() => promptForField('school', 'School', profile?.school || '')}
          />
          <SettingsRow
            label="Graduation Year"
            value={formatValue(profile?.graduation_year)}
            editable
            onPress={() =>
              promptForField(
                'graduation_year',
                'Graduation Year',
                profile?.graduation_year ? String(profile.graduation_year) : '',
                true
              )
            }
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>GOALS</Text>
        <View style={styles.card}>
          <SettingsRow
            label="AMCAS Goal"
            value={`${profile?.amcas_goal_hrs || 200}h`}
            editable
            onPress={() =>
              promptForField('amcas_goal_hrs', 'AMCAS Goal', String(profile?.amcas_goal_hrs || 200), true)
            }
          />
        </View>
      </View>

      {editingField ? (
        <View style={styles.section}>
          <View style={styles.editCard}>
            <Text style={styles.editLabel}>{editingField.label}</Text>
            <TextInput
              style={styles.editInput}
              value={editingField.value}
              onChangeText={(value) => setEditingField({ ...editingField, value })}
              keyboardType={editingField.numeric ? 'number-pad' : 'default'}
              placeholder={editingField.label}
              placeholderTextColor="#94A3B8"
            />
            <View style={styles.editButtonRow}>
              <TouchableOpacity style={styles.cancelButton} onPress={() => setEditingField(null)}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveEditButton}
                onPress={() => saveProfileField(editingField.key, editingField.value, editingField.numeric)}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveEditButtonText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>STATS</Text>
        <View style={styles.statsCard}>
          <StatBox label="Total sessions" value={summary?.total_sessions || 0} />
          <StatBox label="Total hours" value={Number(summary?.total_hours || 0).toFixed(1)} />
          <StatBox label="Specialties" value={summary?.specialty_count || 0} />
          <StatBox label="Reflections" value={summary?.reflection_count || 0} />
        </View>
      </View>

      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function SettingsRow({
  label,
  value,
  editable = false,
  onPress,
}: {
  label: string;
  value: string;
  editable?: boolean;
  onPress?: () => void;
}) {
  const content = (
    <>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
      {editable ? <Text style={styles.rowArrow}>›</Text> : null}
    </>
  );

  if (editable) {
    return (
      <TouchableOpacity style={styles.settingsRow} onPress={onPress} activeOpacity={0.82}>
        {content}
      </TouchableOpacity>
    );
  }

  return <View style={styles.settingsRow}>{content}</View>;
}

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F0F2FF',
  },
  scrollContent: {
    paddingBottom: 100,
  },
  centerState: {
    flex: 1,
    backgroundColor: '#F0F2FF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: {
    color: '#475569',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  tryAgainButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  tryAgainText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  hero: {
    backgroundColor: '#4F46E5',
    paddingTop: 56,
    paddingBottom: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 15,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
  },
  nameText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 12,
  },
  emailText: {
    color: '#FFFFFF',
    opacity: 0.75,
    fontSize: 14,
    marginTop: 4,
  },
  section: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  settingsRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '600',
  },
  rowValue: {
    flex: 1,
    color: '#475569',
    fontSize: 13,
    textAlign: 'right',
  },
  rowArrow: {
    color: '#94A3B8',
    fontSize: 24,
    marginLeft: 2,
  },
  editCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  editLabel: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  editInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#0F172A',
    fontSize: 15,
  },
  editButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
  saveEditButton: {
    flex: 1,
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  saveEditButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  statsCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statBox: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  statValue: {
    color: '#0F172A',
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 4,
  },
  signOutButton: {
    marginHorizontal: 20,
    marginTop: 24,
    paddingVertical: 14,
    alignItems: 'center',
  },
  signOutText: {
    color: '#EF4444',
    fontSize: 15,
    fontWeight: '700',
  },
});
