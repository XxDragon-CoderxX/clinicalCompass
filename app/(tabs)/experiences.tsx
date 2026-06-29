import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import type { LocationStats, Session, SessionRating, SpecialtyStats } from '../../types';

type ActiveTab = 'timeline' | 'locations' | 'specialties';

type SessionWithRatings = Session & {
  session_ratings?: SessionRating[] | null;
};

type RatingDimension = {
  key: keyof Pick<
    SpecialtyStats,
    | 'avg_work_life_balance'
    | 'avg_patient_interaction'
    | 'avg_stress_level'
    | 'avg_pace'
    | 'avg_interest_level'
  >;
  label: string;
  color: string;
  icon: string;
};

const TABS: { key: ActiveTab; label: string }[] = [
  { key: 'timeline', label: 'Timeline' },
  { key: 'locations', label: 'Locations' },
  { key: 'specialties', label: 'Specialties' },
];

const SPECIALTY_COLORS = [
  '#4F46E5',
  '#059669',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#0EA5E9',
  '#EC4899',
  '#14B8A6',
];

const RATING_DIMENSIONS: RatingDimension[] = [
  { key: 'avg_work_life_balance', label: 'Work-Life', color: '#059669', icon: '⚖️' },
  { key: 'avg_patient_interaction', label: 'Patient', color: '#0EA5E9', icon: '🤝' },
  { key: 'avg_stress_level', label: 'Stress', color: '#EF4444', icon: '⚡' },
  { key: 'avg_pace', label: 'Pace', color: '#F59E0B', icon: '🏃' },
  { key: 'avg_interest_level', label: 'Interest', color: '#4F46E5', icon: '⭐' },
];

const PURPOSE_LABELS: Record<string, string> = {
  shadowing: 'Shadowing',
  scribing: 'Medical Scribing',
  med_camp: 'Med Camp',
  volunteer: 'Volunteer',
  research: 'Research',
  clinical_observation: 'Clinical Observation',
};

function calculateSessionHours(session: Pick<Session, 'start_time' | 'end_time'>): number | null {
  if (!session.start_time || !session.end_time) return null;
  const start = new Date(`2000-01-01T${session.start_time}`);
  const end = new Date(`2000-01-01T${session.end_time}`);
  const diff = (end.getTime() - start.getTime()) / 3600000;
  if (!Number.isFinite(diff) || diff <= 0) return null;
  return Math.round(diff * 10) / 10;
}

function formatDate(date: string, includeYear = true): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' as const } : {}),
  });
}

function formatPurpose(purpose: string): string {
  return PURPOSE_LABELS[purpose] || purpose.replace(/_/g, ' ');
}

function formatStatHours(hours: number | null | undefined): string {
  return `${Math.round(Number(hours || 0) * 10) / 10}`;
}

function truncate(text: string, maxLength: number): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength).trim()}...`;
}

function getLocationKey(locationId: string | null, locationName: string | null): string {
  return locationId || locationName || 'unknown-location';
}

function getLocationSpecialties(location: LocationStats, sessions: SessionWithRatings[]): string[] {
  const key = getLocationKey(location.location_id, location.location_name);
  const specialties = new Set<string>();

  sessions.forEach((session) => {
    if (getLocationKey(session.location_id, session.location_name) === key) {
      specialties.add(session.specialty);
    }
  });

  return Array.from(specialties);
}

function getEmptyCopy(activeTab: ActiveTab) {
  if (activeTab === 'locations') {
    return {
      icon: '🏥',
      title: 'No locations yet',
      text: 'Log sessions at specific locations to see your experience map',
    };
  }

  if (activeTab === 'specialties') {
    return {
      icon: '🩺',
      title: 'No specialties yet',
      text: 'Log your first shadowing session to compare specialties',
    };
  }

  return {
    icon: '📅',
    title: 'No sessions yet',
    text: 'Log your first shadowing session to see your timeline',
  };
}

export default function ExperiencesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: ActiveTab }>();
  const [activeTab, setActiveTab] = useState<ActiveTab>('timeline');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionWithRatings[]>([]);
  const [locationStats, setLocationStats] = useState<LocationStats[]>([]);
  const [specialtyStats, setSpecialtyStats] = useState<SpecialtyStats[]>([]);
  const [user, setUser] = useState<User | null>(null);

  const fetchExperiences = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError(null);

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const currentUser = userData.user;

      if (userError || !currentUser) {
        setError('Not authenticated');
        setSessions([]);
        setLocationStats([]);
        setSpecialtyStats([]);
        setUser(null);
        return;
      }

      setUser(currentUser);

      const { data: sessionsData, error: sessionsError } = await supabase
        .from('sessions')
        .select('*, session_ratings(*)')
        .eq('user_id', currentUser.id)
        .order('date', { ascending: false });

      if (sessionsError) {
        console.log('Sessions error:', sessionsError);
      }
      setSessions((sessionsData || []) as SessionWithRatings[]);

      const { data: locData, error: locationError } = await supabase
        .from('location_stats')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('total_hours', { ascending: false });

      if (locationError) {
        console.log('Location stats error:', locationError);
      }
      setLocationStats((locData || []) as LocationStats[]);

      const { data: specData, error: specialtyError } = await supabase
        .from('specialty_stats')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('total_hours', { ascending: false });

      if (specialtyError) {
        console.log('Specialty stats error:', specialtyError);
      }
      setSpecialtyStats((specData || []) as SpecialtyStats[]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load experiences';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchExperiences();
  }, [fetchExperiences]);

  useEffect(() => {
    if (params.tab && TABS.some((tab) => tab.key === params.tab)) {
      setActiveTab(params.tab);
    }
  }, [params.tab]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchExperiences(false);
  }, [fetchExperiences]);

  const specialtyColorMap = useMemo(() => {
    const colorMap = new Map<string, string>();
    sessions.forEach((session) => {
      if (!colorMap.has(session.specialty)) {
        colorMap.set(session.specialty, SPECIALTY_COLORS[colorMap.size % SPECIALTY_COLORS.length]);
      }
    });
    return colorMap;
  }, [sessions]);

  const sortedSpecialtyStats = useMemo(() => {
    return [...specialtyStats].sort((a, b) => Number(b.total_hours || 0) - Number(a.total_hours || 0));
  }, [specialtyStats]);

  const maxHours = useMemo(() => {
    return Math.max(...sortedSpecialtyStats.map((specialty) => Number(specialty.total_hours || 0)), 1);
  }, [sortedSpecialtyStats]);

  const renderEmptyState = (tab: ActiveTab) => {
    const copy = getEmptyCopy(tab);

    return (
      <View style={styles.emptyStateCard}>
        <Text style={styles.emptyStateIcon}>{copy.icon}</Text>
        <Text style={styles.emptyStateTitle}>{copy.title}</Text>
        <Text style={styles.emptyStateText}>{copy.text}</Text>
        <TouchableOpacity style={styles.emptyStateButton} onPress={() => router.push('/(tabs)/log')}>
          <Text style={styles.emptyStateButtonText}>Log a Session</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderTimeline = () => {
    if (sessions.length === 0) return renderEmptyState('timeline');

    return (
      <View style={styles.timeline}>
        <View style={styles.timelineLine} />
        {sessions.map((session) => {
          const dotColor = specialtyColorMap.get(session.specialty) || SPECIALTY_COLORS[0];
          const hours = calculateSessionHours(session);

          return (
            <View key={session.id} style={styles.timelineItem}>
              <View style={styles.timelineLeft}>
                <View
                  style={[
                    styles.timelineDot,
                    {
                      backgroundColor: dotColor,
                      shadowColor: dotColor,
                    },
                  ]}
                />
              </View>
              <TouchableOpacity
                style={styles.timelineCard}
                activeOpacity={0.82}
                onPress={() => router.push(`/session/${session.id}`)}
              >
                <Text style={styles.timelineDate}>{formatDate(session.date).toUpperCase()}</Text>
                <Text style={styles.timelineLocation}>{session.location_name || 'Unknown location'}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.specialtyPill}>
                    <Text style={styles.specialtyPillText}>{session.specialty}</Text>
                  </View>
                  <Text style={styles.metaText}>·</Text>
                  <Text style={styles.metaText}>{formatPurpose(session.purpose)}</Text>
                  {session.physician_name ? (
                    <>
                      <Text style={styles.metaText}>·</Text>
                      <Text style={styles.metaText}>Dr. {session.physician_name}</Text>
                    </>
                  ) : null}
                </View>
                <View style={styles.timelineFooter}>
                  {session.notes ? (
                    <Text style={styles.timelineNotes}>{truncate(session.notes, 80)}</Text>
                  ) : (
                    <Text style={styles.timelineNotesEmpty}>No reflection notes yet</Text>
                  )}
                  {hours !== null ? (
                    <View style={styles.timelineHoursBadge}>
                      <Text style={styles.timelineHoursText}>{hours}h</Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>
    );
  };

  const renderLocations = () => {
    if (locationStats.length === 0) return renderEmptyState('locations');

    return locationStats.map((location) => {
      const specialties = getLocationSpecialties(location, sessions);

      return (
        <View key={getLocationKey(location.location_id, location.location_name)} style={styles.locationCard}>
          <View style={styles.locationHeader}>
            <View style={styles.locationIconBox}>
              <Text style={styles.locationIcon}>🏥</Text>
            </View>
            <View style={styles.locationHeaderText}>
              <Text style={styles.locationName}>{location.location_name || 'Unknown location'}</Text>
              <Text style={styles.locationSubtext}>{location.session_count || 0} sessions</Text>
            </View>
          </View>

          <View style={styles.locationStatsRow}>
            <View style={styles.locationStatItem}>
              <Text style={styles.locationStatNumber}>{formatStatHours(location.total_hours)}</Text>
              <Text style={styles.locationStatLabel}>hrs</Text>
            </View>
            <View style={styles.locationStatItem}>
              <Text style={styles.locationStatNumber}>{location.session_count || 0}</Text>
              <Text style={styles.locationStatLabel}>sessions</Text>
            </View>
            <View style={styles.locationStatItem}>
              <Text style={styles.locationStatNumber}>{location.specialty_count || 0}</Text>
              <Text style={styles.locationStatLabel}>specialties</Text>
            </View>
            <View style={[styles.locationStatItem, styles.locationStatItemLast]}>
              <Text style={styles.locationStatNumber}>{location.physician_count || 0}</Text>
              <Text style={styles.locationStatLabel}>physicians</Text>
            </View>
          </View>

          <View style={styles.locationFooter}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {specialties.length === 0 ? (
                <Text style={styles.locationEmptyPills}>No specialties recorded</Text>
              ) : (
                specialties.map((specialty) => (
                  <View key={specialty} style={styles.locationSpecialtyPill}>
                    <Text style={styles.locationSpecialtyText}>{specialty}</Text>
                  </View>
                ))
              )}
            </ScrollView>
            <Text style={styles.locationDateRange}>
              First visit: {location.first_session ? formatDate(location.first_session, false) : '—'}  ·  Last:{' '}
              {location.last_session ? formatDate(location.last_session, false) : '—'}
            </Text>
          </View>
        </View>
      );
    });
  };

  const renderSpecialties = () => {
    if (sortedSpecialtyStats.length === 0) return renderEmptyState('specialties');

    return sortedSpecialtyStats.map((specialty) => {
      const totalHours = Number(specialty.total_hours || 0);
      const barWidth = `${Math.min((totalHours / maxHours) * 100, 100)}%` as `${number}%`;
      const activeRatings = RATING_DIMENSIONS.filter((dimension) => specialty[dimension.key] !== null);
      const interestLevel = specialty.avg_interest_level;

      return (
        <View key={specialty.specialty} style={styles.specialtyCard}>
          <View style={styles.specialtyHeader}>
            <Text style={styles.specialtyTitle}>{specialty.specialty}</Text>
            <Text style={styles.specialtyHours}>{formatStatHours(totalHours)} hrs</Text>
          </View>
          <Text style={styles.specialtySubrow}>{specialty.session_count || 0} sessions</Text>

          <View style={styles.hoursBarBackground}>
            <View style={[styles.hoursBarFill, { width: barWidth }]} />
          </View>

          {activeRatings.length > 0 ? (
            <View style={styles.ratingsGrid}>
              {activeRatings.map((dimension) => {
                const value = specialty[dimension.key];
                return (
                  <View key={dimension.key} style={styles.ratingChip}>
                    <View style={[styles.ratingColorDot, { backgroundColor: dimension.color }]} />
                    <Text style={styles.ratingChipLabel}>
                      {dimension.icon} {dimension.label}
                    </Text>
                    <Text style={styles.ratingChipValue}>
                      {value ? `${Number(value).toFixed(1)}/10` : '—'}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {interestLevel ? (
            <View style={styles.interestBlock}>
              <Text style={styles.interestText}>
                Interest level: {Number(interestLevel).toFixed(1)}/10
              </Text>
              <View style={styles.interestBarBackground}>
                <View
                  style={[
                    styles.interestBarFill,
                    { width: `${Math.min((Number(interestLevel) / 10) * 100, 100)}%` as `${number}%` },
                  ]}
                />
              </View>
            </View>
          ) : null}
        </View>
      );
    });
  };

  const renderContent = () => {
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
          <Text style={styles.errorTitle}>Unable to load experiences</Text>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.tryAgainButton} onPress={() => fetchExperiences()}>
            <Text style={styles.tryAgainButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4F46E5" />
        }
      >
        {activeTab === 'timeline' ? renderTimeline() : null}
        {activeTab === 'locations' ? renderLocations() : null}
        {activeTab === 'specialties' ? renderSpecialties() : null}
        <View style={styles.bottomSpacer} />
        <Text style={styles.hiddenUserText}>{user?.email || 'student'}</Text>
      </ScrollView>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Experiences</Text>
      </View>

      <View style={styles.subTabBar}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.subTabPill, isActive && styles.subTabPillActive]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.82}
            >
              <Text style={[styles.subTabText, isActive && styles.subTabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {renderContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F0F2FF',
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
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
  },
  subTabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
    gap: 8,
  },
  subTabPill: {
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 16,
  },
  subTabPillActive: {
    backgroundColor: '#4F46E5',
  },
  subTabText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '500',
  },
  subTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#F0F2FF',
  },
  scrollContent: {
    padding: 20,
  },
  centerState: {
    flex: 1,
    backgroundColor: '#F0F2FF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  tryAgainButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  tryAgainButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  emptyStateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  emptyStateIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyStateText: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  emptyStateButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginTop: 14,
  },
  emptyStateButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  timeline: {
    position: 'relative',
  },
  timelineLine: {
    position: 'absolute',
    left: 19,
    top: 8,
    bottom: 20,
    width: 2,
    backgroundColor: '#E2E8F0',
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  timelineLeft: {
    width: 40,
    alignItems: 'center',
    paddingTop: 14,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 3,
  },
  timelineCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  timelineDate: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  timelineLocation: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  specialtyPill: {
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  specialtyPillText: {
    color: '#4F46E5',
    fontSize: 12,
    fontWeight: '600',
  },
  metaText: {
    color: '#475569',
    fontSize: 12,
  },
  timelineFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  timelineNotes: {
    flex: 1,
    color: '#64748B',
    fontSize: 12,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  timelineNotesEmpty: {
    flex: 1,
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  timelineHoursBadge: {
    backgroundColor: '#ECFDF5',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  timelineHoursText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '700',
  },
  locationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 14,
    overflow: 'hidden',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: '#F1F5F9',
  },
  locationIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationIcon: {
    fontSize: 22,
  },
  locationHeaderText: {
    flex: 1,
  },
  locationName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  locationSubtext: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  locationStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
  },
  locationStatItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRightWidth: 0.5,
    borderRightColor: '#E2E8F0',
  },
  locationStatItemLast: {
    borderRightWidth: 0,
  },
  locationStatNumber: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  locationStatLabel: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  locationFooter: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  locationSpecialtyPill: {
    backgroundColor: '#EEF2FF',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 6,
  },
  locationSpecialtyText: {
    color: '#4F46E5',
    fontSize: 11,
    fontWeight: '500',
  },
  locationEmptyPills: {
    color: '#94A3B8',
    fontSize: 11,
    fontStyle: 'italic',
  },
  locationDateRange: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 8,
  },
  specialtyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  specialtyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  specialtyTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  specialtyHours: {
    fontSize: 15,
    fontWeight: '800',
    color: '#4F46E5',
  },
  specialtySubrow: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 10,
  },
  hoursBarBackground: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 12,
  },
  hoursBarFill: {
    backgroundColor: '#4F46E5',
    borderRadius: 3,
    height: 6,
  },
  ratingsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ratingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ratingColorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  ratingChipLabel: {
    fontSize: 10,
    color: '#64748B',
  },
  ratingChipValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  interestBlock: {
    borderTopWidth: 0.5,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
    marginTop: 10,
  },
  interestText: {
    fontSize: 13,
    color: '#4F46E5',
    fontWeight: '600',
  },
  interestBarBackground: {
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 7,
  },
  interestBarFill: {
    backgroundColor: '#4F46E5',
    borderRadius: 2,
    height: 4,
  },
  bottomSpacer: {
    height: 100,
  },
  hiddenUserText: {
    height: 0,
    opacity: 0,
  },
});
