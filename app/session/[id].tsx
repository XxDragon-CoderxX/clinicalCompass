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
import { supabase } from '../../lib/supabase';
import type { Session, SessionRating } from '../../types';

type SessionTagJoin = {
  tag_id: string;
  tags: { name: string } | { name: string }[] | null;
};

type SessionDetail = Session & {
  session_ratings?: SessionRating[] | SessionRating | null;
  session_tags?: SessionTagJoin[] | null;
};

type RatingRow = {
  key: keyof Pick<
    SessionRating,
    'work_life_balance' | 'patient_interaction' | 'stress_level' | 'pace' | 'interest_level'
  >;
  label: string;
  color: string;
};

const RATING_ROWS: RatingRow[] = [
  { key: 'work_life_balance', label: 'Work-life balance', color: '#059669' },
  { key: 'patient_interaction', label: 'Patient interaction', color: '#0EA5E9' },
  { key: 'stress_level', label: 'Stress level', color: '#EF4444' },
  { key: 'pace', label: 'Pace', color: '#F59E0B' },
  { key: 'interest_level', label: 'Interest level', color: '#4F46E5' },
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

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(date: string): string {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPurpose(purpose: string): string {
  return PURPOSE_LABELS[purpose] || purpose.replace(/_/g, ' ');
}

function getRating(session: SessionDetail | null): SessionRating | null {
  const rating = session?.session_ratings;
  if (!rating) return null;
  if (Array.isArray(rating)) return rating[0] || null;
  return rating;
}

function getTagName(row: SessionTagJoin): string | null {
  if (Array.isArray(row.tags)) return row.tags[0]?.name || null;
  return row.tags?.name || null;
}

export default function SessionDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessionId = typeof id === 'string' ? id.trim() : '';
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionDetail | null>(null);

  const fetchSession = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError(null);

    try {
      if (!sessionId) {
        setError('Session not found. Please go back and try again.');
        setSession(null);
        return;
      }

      const { data, error: sessionError } = await supabase
        .from('sessions')
        .select('*, session_ratings(*), session_tags(tag_id, tags(name))')
        .eq('id', sessionId)
        .single();

      if (sessionError) {
        setError('Session not found. Please go back and try again.');
        setSession(null);
        return;
      }

      setSession(data as SessionDetail);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load this session';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchSession(false);
  }, [fetchSession]);

  const rating = getRating(session);
  const tags = useMemo(() => {
    return (session?.session_tags || [])
      .map((row) => getTagName(row))
      .filter((tagName): tagName is string => Boolean(tagName));
  }, [session]);

  if (loading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  if (error || !session) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.errorText}>{error || 'Session not found. Please go back and try again.'}</Text>
        <TouchableOpacity style={styles.dashboardButton} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.dashboardButtonText}>Go to Dashboard</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const hours = calculateSessionHours(session);

  return (
    <ScrollView
      style={styles.screen}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4F46E5" />
      }
    >
      <View style={styles.hero}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <Text style={styles.heroTitle}>{session.location_name || 'Unknown location'}</Text>
        <Text style={styles.heroDate}>{formatDate(session.date)}</Text>

        <View style={styles.heroStatsRow}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatNumber}>{hours !== null ? hours : '—'}</Text>
            <Text style={styles.heroStatLabel}>hours</Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatNumber} numberOfLines={1}>
              {session.specialty}
            </Text>
            <Text style={styles.heroStatLabel}>specialty</Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatNumber} numberOfLines={1}>
              {formatPurpose(session.purpose)}
            </Text>
            <Text style={styles.heroStatLabel}>purpose</Text>
          </View>
        </View>
      </View>

      <View style={styles.content}>
        {rating ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Experience Ratings</Text>
            {RATING_ROWS.map((row) => {
              const value = rating[row.key];
              const width = `${Math.min(((value || 0) / 10) * 100, 100)}%` as `${number}%`;
              return (
                <View key={row.key} style={styles.ratingRow}>
                  <View style={styles.ratingLabelRow}>
                    <Text style={styles.ratingLabel}>{row.label}</Text>
                    <Text style={styles.ratingValue}>{value ? `${value}/10` : '—'}</Text>
                  </View>
                  <View style={styles.ratingTrack}>
                    <View style={[styles.ratingFill, { backgroundColor: row.color, width }]} />
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {session.notes ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Reflection Notes</Text>
            <Text style={styles.notesText}>{session.notes}</Text>
          </View>
        ) : null}

        {tags.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Theme Tags</Text>
            <View style={styles.tagsWrap}>
              {tags.map((tag) => (
                <View key={tag} style={styles.tagPill}>
                  <Text style={styles.tagPillText}>{tag}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Metadata</Text>
          <View style={styles.metadataRow}>
            <Text style={styles.metadataLabel}>Physician</Text>
            <Text style={styles.metadataValue}>{session.physician_name || 'Not recorded'}</Text>
          </View>
          <View style={styles.metadataRow}>
            <Text style={styles.metadataLabel}>Location type</Text>
            <Text style={styles.metadataValue}>Clinical site</Text>
          </View>
          <View style={styles.metadataRow}>
            <Text style={styles.metadataLabel}>Date logged</Text>
            <Text style={styles.metadataValue}>{formatDateTime(session.created_at)}</Text>
          </View>
        </View>

        <View style={styles.bottomSpacer} />
      </View>
    </ScrollView>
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
  errorText: {
    color: '#475569',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  dashboardButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    marginTop: 16,
  },
  dashboardButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  hero: {
    backgroundColor: '#4F46E5',
    paddingTop: 56,
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 15,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 16,
  },
  heroDate: {
    color: '#FFFFFF',
    opacity: 0.8,
    fontSize: 14,
    marginTop: 4,
  },
  heroStatsRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 16,
  },
  heroStat: {
    flex: 1,
    alignItems: 'center',
  },
  heroStatNumber: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  heroStatLabel: {
    color: '#FFFFFF',
    opacity: 0.7,
    fontSize: 11,
    marginTop: 2,
  },
  content: {
    padding: 20,
    gap: 16,
  },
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
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  ratingRow: {
    marginBottom: 14,
  },
  ratingLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 12,
  },
  ratingLabel: {
    fontSize: 13,
    color: '#475569',
    flex: 1,
  },
  ratingValue: {
    fontSize: 13,
    color: '#4F46E5',
    fontWeight: '700',
  },
  ratingTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  ratingFill: {
    height: 6,
    borderRadius: 3,
  },
  notesText: {
    fontSize: 15,
    color: '#334155',
    lineHeight: 24,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagPill: {
    backgroundColor: '#EEF2FF',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  tagPillText: {
    color: '#4F46E5',
    fontSize: 12,
    fontWeight: '600',
  },
  metadataRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
    gap: 16,
  },
  metadataLabel: {
    color: '#94A3B8',
    fontSize: 13,
  },
  metadataValue: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  bottomSpacer: {
    height: 100,
  },
});
