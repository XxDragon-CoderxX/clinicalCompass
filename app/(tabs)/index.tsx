import React, { useState, useEffect, useCallback } from 'react';
import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { supabase } from '../../lib/supabase';
import type { Session as SupabaseSession } from '@supabase/supabase-js';
import type { Profile, DashboardSummary, Session, SessionRating } from '../../types';

type SessionWithRatings = Session & { session_ratings: SessionRating[] };

const SPECIALTY_COLORS = ['#4F46E5', '#059669', '#F59E0B', '#EF4444', '#8B5CF6', '#0EA5E9'];

const RATING_LABELS = [
  { key: 'work_life_balance', label: 'W-L' },
  { key: 'patient_interaction', label: 'Patient' },
  { key: 'stress_level', label: 'Stress' },
  { key: 'pace', label: 'Pace' },
  { key: 'interest_level', label: 'Interest' },
] as const;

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

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning,';
  if (hour < 17) return 'Good afternoon,';
  return 'Good evening,';
}

function calculateSessionHours(session: Pick<Session, 'start_time' | 'end_time'>): number {
  if (!session.start_time || !session.end_time) return 0;
  const start = new Date(`2000-01-01T${session.start_time}`);
  const end = new Date(`2000-01-01T${session.end_time}`);
  const diff = (end.getTime() - start.getTime()) / 3600000;
  return diff > 0 && Number.isFinite(diff) ? Math.round(diff * 10) / 10 : 0;
}

export default function DashboardScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentSessions, setRecentSessions] = useState<SessionWithRatings[]>([]);
  const [userEmail, setUserEmail] = useState<string>('');

  const fetchData = useCallback(async () => {
    try {
      // 1. Get current user
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) return;

      setUserEmail(user.email || '');

      // 2. Get profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();
      if (profileData) setProfile(profileData as Profile);

      // 3. Get dashboard summary
      const { data: summaryData, error: summaryError } = await supabase
        .from('dashboard_summary')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      if (summaryError) {
        console.error('Dashboard summary fetch error:', summaryError);
      }
      setSummary(summaryData ? (summaryData as DashboardSummary) : createEmptySummary(user.id));

      // 4. Get recent sessions with ratings
      const { data: sessionsData } = await supabase
        .from('sessions')
        .select('*, session_ratings(*)')
        .eq('user_id', user.id)
        .order('date', { ascending: false })
        .limit(3);
      if (sessionsData) setRecentSessions(sessionsData as SessionWithRatings[]);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const totalHours = Number(summary?.total_hours || 0);
  const goalHrs = profile?.amcas_goal_hrs || 200;
  const percentage = Math.min(Math.round((totalHours / goalHrs) * 100), 100);
  const displayName = profile?.full_name
    ? profile.full_name.split(' ')[0]
    : userEmail.split('@')[0] || 'Student';

  // SVG ring calculations
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDasharray = `${(percentage / 100) * circumference} ${circumference}`;

  // Unique specialties from recent sessions
  const specialtyMap = new Map<string, number>();
  recentSessions.forEach((s) => {
    const existing = specialtyMap.get(s.specialty) || 0;
    specialtyMap.set(s.specialty, existing + calculateSessionHours(s));
  });
  const specialties = Array.from(specialtyMap.entries());

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4F46E5" />
      }
    >
      {/* ── HERO SECTION ── */}
      <View style={styles.hero}>
        <View style={styles.heroRow}>
          <View>
            <Text style={styles.heroGreeting}>{getGreeting()}</Text>
            <Text style={styles.heroName}>{displayName} 👋</Text>
          </View>
          <TouchableOpacity style={styles.notifBtn} onPress={() => router.push('/profile')}>
            <Text style={styles.notifIcon}>🔔</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── HERO STATS CARD ── */}
      <View style={styles.heroCard}>
        <View style={styles.heroCardTop}>
          {/* SVG Ring */}
          <View>
            <Svg width={80} height={80}>
              <Circle
                cx={40}
                cy={40}
                r={radius}
                stroke="#E2E8F0"
                strokeWidth={7}
                fill="none"
              />
              <Circle
                cx={40}
                cy={40}
                r={radius}
                stroke="#4F46E5"
                strokeWidth={7}
                fill="none"
                strokeDasharray={strokeDasharray}
                strokeLinecap="round"
                transform="rotate(-90 40 40)"
              />
            </Svg>
            <View style={styles.ringCenter}>
              <Text style={styles.ringText}>{percentage}%</Text>
            </View>
          </View>

          {/* Stats */}
          <View style={styles.heroStats}>
            <Text style={styles.heroStatsLabel}>Shadowing hours</Text>
            <Text style={styles.heroStatsValue}>{totalHours.toFixed(1)}</Text>
            <Text style={styles.heroStatsGoal}>
              toward {goalHrs}h AMCAS goal
            </Text>
          </View>
        </View>

        {/* Mini stats row */}
        <View style={styles.miniStatsRow}>
          <View style={styles.miniStat}>
            <Text style={styles.miniStatValue}>{summary?.total_sessions || 0}</Text>
            <Text style={styles.miniStatLabel}>Sessions</Text>
          </View>
          <View style={styles.miniStatDivider} />
          <View style={styles.miniStat}>
            <Text style={styles.miniStatValue}>{summary?.specialty_count || 0}</Text>
            <Text style={styles.miniStatLabel}>Specialties</Text>
          </View>
          <View style={styles.miniStatDivider} />
          <View style={styles.miniStat}>
            <Text style={styles.miniStatValue}>{summary?.reflection_count || 0}</Text>
            <Text style={styles.miniStatLabel}>Reflections</Text>
          </View>
        </View>
      </View>

      {/* ── CONTENT AREA ── */}
      <View style={styles.content}>
        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => router.push('/(tabs)/log')}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#EEF2FF' }]}>
              <Text style={[styles.quickActionIconText, { color: '#4F46E5' }]}>+</Text>
            </View>
            <Text style={styles.quickActionLabel}>Log Session</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => router.push('/(tabs)/reflections')}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#ECFDF5' }]}>
              <Text style={styles.quickActionIconText}>📓</Text>
            </View>
            <Text style={styles.quickActionLabel}>Reflections</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => router.push('/(tabs)/insights')}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#F5F3FF' }]}>
              <Text style={styles.quickActionIconText}>✨</Text>
            </View>
            <Text style={styles.quickActionLabel}>AI Insights</Text>
          </TouchableOpacity>
        </View>

        {/* AMCAS Goal Progress Card */}
        <View style={styles.goalCard}>
          <View style={styles.goalHeader}>
            <Text style={styles.goalTitle}>AMCAS Goal Progress</Text>
            <Text style={styles.goalSubtitle}>
              {totalHours.toFixed(1)} / {goalHrs} hrs
            </Text>
          </View>
          <View style={styles.progressBarBg}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${Math.min(percentage, 100)}%` as any },
              ]}
            />
          </View>
          <Text style={styles.goalEncouragement}>
            🔥 On track — keep logging your sessions!
          </Text>
        </View>

        {/* Specialties Section */}
        <View>
          <Text style={styles.sectionLabel}>SPECIALTIES EXPLORED</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {specialties.length === 0 ? (
              <View style={styles.emptyChip}>
                <Text style={styles.emptyChipText}>
                  Log your first session to see specialties
                </Text>
              </View>
            ) : (
              specialties.map(([name, hours], index) => (
                <TouchableOpacity
                  key={name}
                  style={styles.specialtyChip}
                  onPress={() => router.push('/(tabs)/experiences?tab=specialties')}
                  activeOpacity={0.82}
                >
                  <View
                    style={[
                      styles.specialtyDot,
                      { backgroundColor: SPECIALTY_COLORS[index % SPECIALTY_COLORS.length] },
                    ]}
                  />
                  <Text style={styles.specialtyName}>{name}</Text>
                  <Text style={styles.specialtyHours}>{Number(hours).toFixed(1)}h</Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>

        {/* Recent Sessions */}
        <View style={styles.recentSection}>
          <Text style={styles.sectionLabel}>RECENT SESSIONS</Text>
          {recentSessions.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>
                No sessions yet — tap Log to get started 🩺
              </Text>
            </View>
          ) : (
            recentSessions.map((session) => {
              const ratings =
                session.session_ratings && session.session_ratings.length > 0
                  ? session.session_ratings[0]
                  : null;

              return (
                <TouchableOpacity
                  key={session.id}
                  style={styles.sessionCard}
                  onPress={() => router.push(`/session/${session.id}`)}
                  activeOpacity={0.82}
                >
                  <View style={styles.sessionHeader}>
                    <Text style={styles.sessionLocation} numberOfLines={1}>
                      {session.location_name || 'Unknown Location'}
                    </Text>
                    <Text style={styles.sessionDate}>{formatDate(session.date)}</Text>
                  </View>

                  <View style={styles.sessionBadges}>
                    <View style={styles.specialtyBadge}>
                      <Text style={styles.specialtyBadgeText}>{session.specialty}</Text>
                    </View>
                    <View style={styles.hoursBadge}>
                      <Text style={styles.hoursBadgeText}>
                        {calculateSessionHours(session).toFixed(1)}h
                      </Text>
                    </View>
                  </View>

                  {session.notes ? (
                    <Text style={styles.sessionNotes} numberOfLines={3}>
                      {session.notes.length > 80
                        ? session.notes.substring(0, 80) + '...'
                        : session.notes}
                    </Text>
                  ) : null}

                  {ratings && (
                    <View style={styles.ratingsRow}>
                      {RATING_LABELS.map(({ key, label }) => {
                        const value = (ratings as any)[key] as number | null;
                        const pct = value ? (value / 10) * 100 : 0;
                        return (
                          <View key={key} style={styles.ratingItem}>
                            <Text style={styles.ratingLabel}>{label}</Text>
                            <View style={styles.ratingBarBg}>
                              <View
                                style={[
                                  styles.ratingBarFill,
                                  { width: `${pct}%` as any },
                                ]}
                              />
                            </View>
                            <Text style={styles.ratingValue}>{value || '-'}</Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </View>

      {/* Bottom spacer for tab bar */}
      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F0F2FF',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F0F2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Hero ──
  hero: {
    backgroundColor: '#4F46E5',
    paddingTop: 56,
    paddingBottom: 80,
    paddingHorizontal: 20,
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  heroGreeting: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 14,
  },
  heroName: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  notifBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifIcon: {
    fontSize: 18,
  },

  // ── Hero Card ──
  heroCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    marginTop: -60,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 8,
  },
  heroCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    height: 80,
  },
  ringText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4F46E5',
  },
  heroStats: {
    flex: 1,
  },
  heroStatsLabel: {
    color: '#475569',
    fontSize: 13,
  },
  heroStatsValue: {
    fontSize: 32,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -1,
  },
  heroStatsGoal: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },

  // ── Mini Stats ──
  miniStatsRow: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 0.5,
    borderTopColor: '#E2E8F0',
  },
  miniStat: {
    flex: 1,
    alignItems: 'center',
  },
  miniStatValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  miniStatLabel: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  miniStatDivider: {
    width: 0.5,
    backgroundColor: '#E2E8F0',
  },

  // ── Content ──
  content: {
    padding: 20,
    gap: 20,
  },

  // ── Quick Actions ──
  quickActions: {
    flexDirection: 'row',
    gap: 10,
  },
  quickActionBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  quickActionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionIconText: {
    fontSize: 24,
  },
  quickActionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },

  // ── Goal Card ──
  goalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  goalSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
  },
  progressBarBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
    marginTop: 10,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4F46E5',
  },
  goalEncouragement: {
    fontSize: 11,
    color: '#475569',
    marginTop: 8,
  },

  // ── Specialties ──
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  specialtyChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginRight: 8,
    minWidth: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  specialtyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginBottom: 6,
  },
  specialtyName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  specialtyHours: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  emptyChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  emptyChipText: {
    fontSize: 13,
    color: '#94A3B8',
  },

  // ── Recent Sessions ──
  recentSection: {
    marginTop: 0,
  },
  sessionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  sessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sessionLocation: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    flex: 1,
  },
  sessionDate: {
    fontSize: 12,
    color: '#94A3B8',
    marginLeft: 8,
  },
  sessionBadges: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  specialtyBadge: {
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  specialtyBadgeText: {
    color: '#4F46E5',
    fontSize: 11,
    fontWeight: '600',
  },
  hoursBadge: {
    backgroundColor: '#ECFDF5',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  hoursBadgeText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '600',
  },
  sessionNotes: {
    fontSize: 13,
    color: '#475569',
    marginTop: 8,
    lineHeight: 20,
  },

  // ── Rating bars ──
  ratingsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: '#E2E8F0',
  },
  ratingItem: {
    flex: 1,
    alignItems: 'center',
  },
  ratingLabel: {
    fontSize: 9,
    color: '#94A3B8',
    marginBottom: 3,
  },
  ratingBarBg: {
    height: 3,
    width: '100%',
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    overflow: 'hidden',
  },
  ratingBarFill: {
    height: 3,
    backgroundColor: '#4F46E5',
    borderRadius: 2,
  },
  ratingValue: {
    fontSize: 10,
    fontWeight: '600',
    color: '#334155',
    marginTop: 2,
  },

  // ── Empty card ──
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  emptyCardText: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
  },
});
