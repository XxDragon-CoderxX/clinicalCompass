import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import type { Session, SessionRating } from '../../types';

type SessionTagJoin = {
  tag_id: string;
  tags: { name: string } | null;
};

type SessionWithRatings = Session & {
  session_ratings: SessionRating[];
  session_tags?: SessionTagJoin[] | null;
};

function getSessionTagNames(session: SessionWithRatings): string[] {
  return (session.session_tags || [])
    .map((st) => st.tags?.name)
    .filter(Boolean) as string[];
}

const RATING_LABELS = [
  { key: 'work_life_balance', label: 'W-L' },
  { key: 'patient_interaction', label: 'Patient' },
  { key: 'stress_level', label: 'Stress' },
  { key: 'pace', label: 'Pace' },
  { key: 'interest_level', label: 'Interest' },
] as const;

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function ReflectionsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sessions, setSessions] = useState<SessionWithRatings[]>([]);
  const [searchText, setSearchText] = useState('');
  const [selectedTag, setSelectedTag] = useState('All');

  const fetchSessions = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: sessionsData, error } = await supabase
        .from('sessions')
        .select(`
          *,
          session_ratings(*),
          session_tags(
            tag_id,
            tags(name)
          )
        `)
        .eq('user_id', user.id)
        .order('date', { ascending: false });

      if (error) {
        console.error('Reflections fetch error:', error);
        return;
      }

      if (sessionsData) setSessions(sessionsData as SessionWithRatings[]);
    } catch (err) {
      console.error('Reflections fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchSessions();
  }, [fetchSessions]);

  const uniqueTags = useMemo(() => {
    const allTagNames = new Set<string>();
    sessions.forEach((session) => {
      getSessionTagNames(session).forEach((name) => allTagNames.add(name));
    });
    return ['All', ...Array.from(allTagNames)];
  }, [sessions]);

  const filteredSessions = sessions.filter((session) => {
    const matchesSearch =
      !searchText ||
      session.notes?.toLowerCase().includes(searchText.toLowerCase()) ||
      session.specialty?.toLowerCase().includes(searchText.toLowerCase()) ||
      session.location_name?.toLowerCase().includes(searchText.toLowerCase());

    const matchesTag =
      selectedTag === 'All' ||
      (session.session_tags || []).some((st) => st.tags?.name === selectedTag);

    return matchesSearch && matchesTag;
  });

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Reflections</Text>
      </View>

      {/* Search Bar */}
      <View style={styles.searchBar}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search notes, themes, specialties..."
          placeholderTextColor="#94A3B8"
          value={searchText}
          onChangeText={setSearchText}
        />
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterContent}
      >
        {uniqueTags.map((chip) => (
          <TouchableOpacity
            key={chip}
            style={[
              styles.filterChip,
              selectedTag === chip && styles.filterChipActive,
            ]}
            onPress={() => setSelectedTag(chip)}
          >
            <Text
              style={[
                styles.filterChipText,
                selectedTag === chip && styles.filterChipTextActive,
              ]}
            >
              {chip}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4F46E5" />
        }
      >
        {filteredSessions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>📓</Text>
            <Text style={styles.emptyTitle}>No reflections yet</Text>
            <Text style={styles.emptySubtitle}>
              Log your first session to see your journal here
            </Text>
            <TouchableOpacity
              style={styles.emptyButton}
              onPress={() => router.push('/(tabs)/log')}
            >
              <Text style={styles.emptyButtonText}>Log a Session</Text>
            </TouchableOpacity>
          </View>
        ) : (
          filteredSessions.map((session) => {
            const ratings =
              session.session_ratings && session.session_ratings.length > 0
                ? session.session_ratings[0]
                : null;
            const tagNames = getSessionTagNames(session);

            return (
              <View key={session.id} style={styles.entryCard}>
                {/* Header row */}
                <View style={styles.entryHeader}>
                  <Text style={styles.entryLocation} numberOfLines={1}>
                    📍 {session.location_name || 'Unknown Location'}
                  </Text>
                  <View style={styles.hoursBadge}>
                    <Text style={styles.hoursBadgeText}>
                      {Number(session.total_hours || 0).toFixed(1)}h
                    </Text>
                  </View>
                </View>

                {/* Meta row */}
                <Text style={styles.entryMeta}>
                  {formatDate(session.date)} · {session.specialty}
                </Text>

                {/* Notes */}
                {session.notes ? (
                  <Text style={styles.entryNotes} numberOfLines={4}>
                    {session.notes.length > 120
                      ? session.notes.substring(0, 120) + '...'
                      : session.notes}
                  </Text>
                ) : (
                  <Text style={styles.entryNoNotes}>No reflection written</Text>
                )}

                {tagNames.length > 0 ? (
                  <View style={styles.tagPillsRow}>
                    {tagNames.map((tagName) => (
                      <View key={`${session.id}-${tagName}`} style={styles.tagPill}>
                        <Text style={styles.tagPillText}>{tagName}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* Rating bars */}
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
              </View>
            );
          })
        )}

        <View style={{ height: 30 }} />
      </ScrollView>
    </View>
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

  // ── Header ──
  header: {
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0F172A',
  },

  // ── Search Bar ──
  searchBar: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  searchInput: {
    fontSize: 14,
    color: '#0F172A',
    flex: 1,
  },

  // ── Filter Chips ──
  filterScroll: {
    maxHeight: 40,
    marginBottom: 8,
  },
  filterContent: {
    paddingHorizontal: 16,
    gap: 8,
    flexDirection: 'row',
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },

  // ── List ──
  listScroll: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },

  // ── Entry Card ──
  entryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  entryLocation: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    flex: 1,
  },
  hoursBadge: {
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 8,
  },
  hoursBadgeText: {
    color: '#4F46E5',
    fontSize: 11,
    fontWeight: '700',
  },
  entryMeta: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  entryNotes: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
    marginTop: 8,
  },
  entryNoNotes: {
    fontSize: 13,
    color: '#94A3B8',
    fontStyle: 'italic',
    marginTop: 8,
  },
  tagPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tagPill: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagPillText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#4F46E5',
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

  // ── Empty State ──
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 40,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  emptyButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
