import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { User } from '@supabase/supabase-js';
import {
  analyzeGapsAndPatterns,
  extractPersonalStatementThemes,
  generateAMCASDescription,
  generateInterviewAnswer,
  generateWeeklyDigest,
} from '../../lib/gemini';
import { supabase } from '../../lib/supabase';
import type { LocationStats, Session } from '../../types';

type SessionTagJoin = {
  tag_id: string;
  tags: { name: string } | { name: string }[] | null;
};

type SessionWithTags = Session & {
  session_tags?: SessionTagJoin[] | null;
};

type StoryQuestion = {
  question: string;
  keywords: string[];
  icon: string;
};

type GapAnalysisResult = {
  strong: Array<{ theme: string; count: number; insight: string }>;
  gaps: Array<{ theme: string; suggestion: string }>;
  overall_insight: string;
  readiness_score: number;
};

type WeeklyDigestResult = {
  summary: string;
  emerging_theme: string;
  reflection_question: string;
  encouragement: string;
};

type PersonalStatementTheme = {
  theme: string;
  description: string;
  evidence: string;
  ps_angle: string;
};

const ALL_THEMES = [
  'patient communication',
  'clinical decision-making',
  'teamwork',
  'ethics',
  'compassion',
  'health disparities',
  'end-of-life care',
  'cultural competency',
  'leadership',
  'critical thinking',
  'diversity',
];

const INTERVIEW_QUESTIONS = [
  'Tell me about a meaningful clinical experience that influenced your decision to pursue medicine.',
  'Why do you want to be a physician specifically, rather than a PA, NP, or other healthcare provider?',
  'Describe a time you witnessed a difficult patient interaction and what you learned from it.',
];

const STORY_QUESTIONS: StoryQuestion[] = [
  {
    question: INTERVIEW_QUESTIONS[0],
    keywords: ['meaningful', 'patient', 'learned', 'observed', 'experience'],
    icon: '🩺',
  },
  {
    question: INTERVIEW_QUESTIONS[1],
    keywords: ['physician', 'doctor', 'decision', 'diagnosis', 'medicine', 'surgery'],
    icon: '💭',
  },
  {
    question: INTERVIEW_QUESTIONS[2],
    keywords: ['difficult', 'nervous', 'scared', 'worried', 'emotional', 'patient', 'communication'],
    icon: '🤝',
  },
];

function calculateSessionHours(session: Pick<Session, 'start_time' | 'end_time'>): number {
  if (!session.start_time || !session.end_time) return 0;
  const start = new Date(`2000-01-01T${session.start_time}`);
  const end = new Date(`2000-01-01T${session.end_time}`);
  const diff = (end.getTime() - start.getTime()) / 3600000;
  return diff > 0 ? diff : 0;
}

function formatHours(hours: number): string {
  return `${Math.round(hours * 10) / 10}`;
}

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatDateRange(): string {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 6);
  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString('en-US', options)} - ${end.toLocaleDateString('en-US', options)}`;
}

function getSevenDaysAgo(): Date {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  return sevenDaysAgo;
}

function getTagName(row: SessionTagJoin): string | null {
  if (Array.isArray(row.tags)) return row.tags[0]?.name || null;
  return row.tags?.name || null;
}

function getSessionTags(session: SessionWithTags): SessionTagJoin[] {
  return Array.isArray(session.session_tags) ? session.session_tags : [];
}

function truncate(text: string, length: number): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= length) return compact;
  return `${compact.slice(0, length).trim()}...`;
}

function findRelevantSession(sessions: SessionWithTags[], question: StoryQuestion): SessionWithTags | null {
  const sessionsWithNotes = sessions.filter((session) => session.notes?.trim());
  if (sessionsWithNotes.length === 0) return null;

  let bestSession = sessionsWithNotes[0];
  let bestScore = -1;

  sessionsWithNotes.forEach((session) => {
    const notes = session.notes?.toLowerCase() || '';
    const score = question.keywords.reduce((total, keyword) => {
      return notes.includes(keyword.toLowerCase()) ? total + 1 : total;
    }, 0);

    if (score > bestScore) {
      bestScore = score;
      bestSession = session;
    }
  });

  return bestSession;
}

function getLocationKey(location: LocationStats): string {
  return location.location_id || location.location_name || 'unknown-location';
}

export default function InsightsScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionWithTags[]>([]);
  const [tagFrequencies, setTagFrequencies] = useState<Record<string, number>>({});
  const [locationStats, setLocationStats] = useState<LocationStats[]>([]);
  const [weekSessions, setWeekSessions] = useState<SessionWithTags[]>([]);
  const [totalHours, setTotalHours] = useState(0);
  const [user, setUser] = useState<User | null>(null);

  const [gapAnalysis, setGapAnalysis] = useState<GapAnalysisResult | null>(null);
  const [gapLoading, setGapLoading] = useState(false);
  const [amcasDescriptions, setAmcasDescriptions] = useState<Record<string, string>>({});
  const [amcasLoading, setAmcasLoading] = useState<Record<string, boolean>>({});
  const [interviewAnswers, setInterviewAnswers] = useState<Record<number, string>>({});
  const [interviewLoading, setInterviewLoading] = useState<Record<number, boolean>>({});
  const [psThemes, setPsThemes] = useState<PersonalStatementTheme[]>([]);
  const [psLoading, setPsLoading] = useState(false);
  const [weeklyDigest, setWeeklyDigest] = useState<WeeklyDigestResult | null>(null);
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestGenerated, setDigestGenerated] = useState(false);

  const fetchInsights = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError(null);

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const currentUser = userData.user;

      if (userError || !currentUser) {
        setError('Not authenticated');
        setSessions([]);
        setTagFrequencies({});
        setLocationStats([]);
        setWeekSessions([]);
        setTotalHours(0);
        return;
      }

      setUser(currentUser);

      const { data: sessionsData, error: sessionsError } = await supabase
        .from('sessions')
        .select(`
          *,
          session_tags(
            tag_id,
            tags(name)
          )
        `)
        .eq('user_id', currentUser.id)
        .order('date', { ascending: false });

      if (sessionsError) {
        console.log('Sessions error:', sessionsError);
      }

      const allSessions = ((sessionsData || []) as unknown as SessionWithTags[]) || [];
      setSessions(allSessions);

      const freqMap: Record<string, number> = {};
      allSessions.forEach((session) => {
        const sessionTags = session.session_tags || [];
        sessionTags.forEach((st) => {
          const name = getTagName(st);
          if (name) {
            freqMap[name] = (freqMap[name] || 0) + 1;
          }
        });
      });
      setTagFrequencies(freqMap);

      const { data: locData, error: locationError } = await supabase
        .from('location_stats')
        .select('*')
        .eq('user_id', currentUser.id);

      if (locationError) {
        console.log('Location stats error:', locationError);
      }
      setLocationStats((locData || []) as LocationStats[]);

      const sevenDaysAgo = getSevenDaysAgo();
      const weekSess = allSessions.filter((session) => {
        return new Date(`${session.date}T12:00:00`) >= sevenDaysAgo;
      });
      setWeekSessions(weekSess);

      const hours = allSessions.reduce((sum, session) => sum + calculateSessionHours(session), 0);
      setTotalHours(Math.round(hours * 10) / 10);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load insights';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchInsights();
  }, [fetchInsights]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchInsights(false);
  }, [fetchInsights]);

  const weekHours = useMemo(() => {
    const hours = weekSessions.reduce((sum, session) => sum + calculateSessionHours(session), 0);
    return Math.round(hours * 10) / 10;
  }, [weekSessions]);

  const themeBuckets = useMemo(() => {
    return {
      strong: ALL_THEMES.filter((theme) => (tagFrequencies[theme] || 0) >= 2),
      low: ALL_THEMES.filter((theme) => (tagFrequencies[theme] || 0) === 1),
      missing: ALL_THEMES.filter((theme) => !tagFrequencies[theme]),
    };
  }, [tagFrequencies]);

  const topThemes = useMemo(() => {
    return Object.entries(tagFrequencies)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }, [tagFrequencies]);

  const handleGapAnalysis = async () => {
    if (Object.keys(tagFrequencies).length === 0) {
      Alert.alert(
        'No tags found',
        'Tag your sessions with themes (like "patient communication" or "ethics") when logging sessions. Then run the analysis.',
        [{ text: 'Got it' }]
      );
      return;
    }

    setGapLoading(true);
    try {
      const result = await analyzeGapsAndPatterns({
        tag_frequencies: tagFrequencies,
        total_sessions: sessions.length,
        specialties: [...new Set(sessions.map((s) => s.specialty).filter(Boolean))],
      });
      setGapAnalysis(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI request failed';
      Alert.alert('AI Error', message);
    } finally {
      setGapLoading(false);
    }
  };

  const handleGenerateInterviewAnswer = async (index: number) => {
    setInterviewLoading((prev) => ({ ...prev, [index]: true }));
    try {
      const relevantSessions = sessions
        .filter((s) => s.notes && s.notes.length > 20)
        .slice(0, 5)
        .map((s) => ({
          date: s.date,
          location: s.location_name || '',
          notes: s.notes || '',
          specialty: s.specialty || '',
        }));

      const answer = await generateInterviewAnswer(INTERVIEW_QUESTIONS[index], relevantSessions);
      setInterviewAnswers((prev) => ({ ...prev, [index]: answer }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      Alert.alert('AI Error', `Could not generate answer. Please try again.\n${message}`);
    } finally {
      setInterviewLoading((prev) => ({ ...prev, [index]: false }));
    }
  };

  const handleGenerateAmcas = async (location: LocationStats) => {
    const key = getLocationKey(location);
    setAmcasLoading((prev) => ({ ...prev, [key]: true }));
    try {
      const locationSessions = sessions.filter((s) => s.location_name === location.location_name);
      const notesSummary = locationSessions
        .filter((s) => s.notes)
        .map((s) => s.notes)
        .join(' ')
        .slice(0, 1000);
      const specialties = [
        ...new Set(locationSessions.map((s) => s.specialty).filter(Boolean)),
      ] as string[];
      const physicians = [
        ...new Set(locationSessions.map((s) => s.physician_name).filter(Boolean)),
      ] as string[];

      const description = await generateAMCASDescription({
        location_name: location.location_name || 'Clinical Site',
        total_hours: Number(location.total_hours || 0),
        session_count: Number(location.session_count || 0),
        specialties,
        physicians,
        notes_summary: notesSummary,
      });

      setAmcasDescriptions((prev) => ({ ...prev, [key]: description }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      Alert.alert('AI Error', `Could not generate description.\n${message}`);
    } finally {
      setAmcasLoading((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleExtractThemes = async () => {
    setPsLoading(true);
    try {
      const reflectionsData = sessions
        .filter((s) => s.notes && s.notes.trim().length > 10)
        .map((s) => ({
          date: s.date,
          specialty: s.specialty || '',
          location: s.location_name || '',
          notes: s.notes || '',
        }));

      if (reflectionsData.length < 1) {
        Alert.alert(
          'No reflections found',
          'Log at least one session with reflection notes to extract themes.',
          [{ text: 'OK' }]
        );
        return;
      }

      const uniqueSpecialties = [
        ...new Set(sessions.map((s) => s.specialty).filter(Boolean)),
      ] as string[];

      const themes = await extractPersonalStatementThemes({
        reflections: reflectionsData,
        total_hours: totalHours,
        specialties: uniqueSpecialties,
      });

      if (themes && themes.length > 0) {
        setPsThemes(themes);
      } else {
        Alert.alert(
          'No themes found',
          'Add more detailed reflection notes to your sessions and try again.',
          [{ text: 'OK' }]
        );
      }
    } catch (err) {
      console.error('PS themes error:', err);
      const message = err instanceof Error ? err.message : 'Could not extract themes. Please try again.';
      Alert.alert('AI Error', message, [{ text: 'OK' }]);
    } finally {
      setPsLoading(false);
    }
  };

  const handleGenerateDigest = async () => {
    setDigestLoading(true);
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const weekSess = sessions.filter((s) => new Date(`${s.date}T12:00:00`) >= sevenDaysAgo);

      if (weekSess.length === 0) {
        Alert.alert(
          'No sessions this week',
          'Log some shadowing sessions this week to generate your weekly digest.'
        );
        setDigestLoading(false);
        return;
      }

      const weekHoursCalc = weekSess.reduce((sum, s) => sum + calculateSessionHours(s), 0);

      const digest = await generateWeeklyDigest({
        sessions: weekSess.map((s) => ({
          date: s.date,
          specialty: s.specialty,
          location: s.location_name,
          notes: s.notes?.slice(0, 300),
        })),
        total_hours: Math.round(weekHoursCalc * 10) / 10,
        session_count: weekSess.length,
        specialties: [...new Set(weekSess.map((s) => s.specialty).filter(Boolean))],
      });
      setWeeklyDigest(digest);
      setDigestGenerated(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI request failed';
      Alert.alert('AI Error', message);
    } finally {
      setDigestLoading(false);
    }
  };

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
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorMessage}>{error}</Text>
        <TouchableOpacity style={styles.tryAgainButton} onPress={() => fetchInsights()}>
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
      <View style={styles.header}>
        <Text style={styles.headerTitle}>✨ AI Insights</Text>
      </View>

      <View style={styles.weeklyCard}>
        <View style={styles.weeklyHeader}>
          <Text style={styles.weeklyTitle}>☀️ This Week</Text>
          <Text style={styles.weeklyRange}>{formatDateRange()}</Text>
        </View>
        <View style={styles.weeklyStatsRow}>
          <View style={styles.weeklyStatBox}>
            <Text style={styles.weeklyStatNumber}>{weekSessions.length}</Text>
            <Text style={styles.weeklyStatLabel}>sessions</Text>
          </View>
          <View style={styles.weeklyStatBox}>
            <Text style={styles.weeklyStatNumber}>{formatHours(weekHours)}</Text>
            <Text style={styles.weeklyStatLabel}>hours</Text>
          </View>
        </View>
        {weekSessions.length === 0 ? (
          <Text style={styles.weeklyEmptyText}>No sessions this week — get out there and shadow! 🩺</Text>
        ) : null}

        {!digestGenerated ? (
          <TouchableOpacity
            style={styles.digestGenerateButton}
            onPress={handleGenerateDigest}
            disabled={digestLoading}
          >
            {digestLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.digestGenerateText}>Generate Digest ✨</Text>
            )}
          </TouchableOpacity>
        ) : null}

        {weeklyDigest ? (
          <View style={styles.digestContent}>
            <Text style={styles.digestSummary}>{weeklyDigest.summary}</Text>

            <View style={styles.digestBox}>
              <Text style={styles.digestBoxLabel}>🌱 Emerging Theme</Text>
              <Text style={styles.digestBoxText}>{weeklyDigest.emerging_theme}</Text>
            </View>

            <View style={styles.digestBox}>
              <Text style={styles.digestBoxLabel}>💭 Reflect Before Your Next Session</Text>
              <Text style={[styles.digestBoxText, styles.digestQuestionText]}>
                {weeklyDigest.reflection_question}
              </Text>
            </View>

            <Text style={styles.digestEncouragement}>💪 {weeklyDigest.encouragement}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>GAP & PATTERN ANALYSIS</Text>
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardIconBox}>
              <Text style={styles.cardIcon}>📊</Text>
            </View>
            <Text style={styles.cardHeaderTitle}>Theme Tracker</Text>
          </View>

          {Object.keys(tagFrequencies).length === 0 ? (
            <Text style={styles.noTagsAnalysisText}>
              Tag your sessions with themes to see your analysis here.
            </Text>
          ) : (
            <>
              <Text style={styles.themeListTitle}>Strong themes</Text>
              {themeBuckets.strong.length === 0 ? (
                <Text style={styles.emptyInlineText}>No strong themes yet.</Text>
              ) : (
                themeBuckets.strong.map((theme) => (
                  <View key={theme} style={styles.strongThemeRow}>
                    <Text style={styles.themeRowIcon}>✅</Text>
                    <Text style={styles.themeRowText}>{theme}</Text>
                    <View style={styles.greenCountBadge}>
                      <Text style={styles.greenCountText}>{tagFrequencies[theme]}</Text>
                    </View>
                  </View>
                ))
              )}

              <Text style={styles.themeListTitle}>Low themes</Text>
              {themeBuckets.low.length === 0 ? (
                <Text style={styles.emptyInlineText}>No one-off themes right now.</Text>
              ) : (
                themeBuckets.low.map((theme) => (
                  <View key={theme} style={styles.lowThemeRow}>
                    <Text style={styles.themeRowIcon}>⚠️</Text>
                    <Text style={styles.themeRowText}>{theme}</Text>
                    <View style={styles.amberCountBadge}>
                      <Text style={styles.amberCountText}>{tagFrequencies[theme]}</Text>
                    </View>
                  </View>
                ))
              )}

              <Text style={styles.themeListTitle}>Missing themes</Text>
              {themeBuckets.missing.map((theme) => (
                <View key={theme} style={styles.missingThemeRow}>
                  <Text style={styles.themeRowIcon}>🔴</Text>
                  <Text style={styles.themeRowText}>{theme}</Text>
                  <View style={styles.redCountBadge}>
                    <Text style={styles.redCountText}>Missing</Text>
                  </View>
                </View>
              ))}
            </>
          )}

          <TouchableOpacity
            style={styles.gapAnalysisButton}
            onPress={handleGapAnalysis}
            disabled={gapLoading}
          >
            {gapLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.gapAnalysisButtonText}>🔍 Run AI Gap Analysis</Text>
            )}
          </TouchableOpacity>

          {gapAnalysis ? (
            <View style={styles.aiResultsCard}>
              <Text style={styles.aiResultsHeader}>✨ AI Analysis</Text>

              <Text style={styles.readinessLabel}>Application Readiness</Text>
              <Text style={styles.readinessScore}>{gapAnalysis.readiness_score}/10</Text>
              <View style={styles.readinessBarTrack}>
                <View
                  style={[
                    styles.readinessBarFill,
                    { width: `${(gapAnalysis.readiness_score / 10) * 100}%` },
                  ]}
                />
              </View>

              <View style={styles.overallInsightBox}>
                <Text style={styles.overallInsightText}>💡 {gapAnalysis.overall_insight}</Text>
              </View>

              {gapAnalysis.strong.length > 0 ? (
                <>
                  <Text style={styles.strongAreasLabel}>STRONG AREAS</Text>
                  {gapAnalysis.strong.map((item) => (
                    <View key={item.theme} style={styles.strongAreaItem}>
                      <Text style={styles.strongAreaText}>
                        ✅ {item.theme} — {item.insight}
                      </Text>
                    </View>
                  ))}
                </>
              ) : null}

              {gapAnalysis.gaps.length > 0 ? (
                <>
                  <Text style={styles.gapsLabel}>AREAS TO DEVELOP</Text>
                  {gapAnalysis.gaps.map((item) => (
                    <View key={item.theme} style={styles.gapItem}>
                      <Text style={styles.gapThemeText}>🔴 {item.theme}</Text>
                      <Text style={styles.gapSuggestionText}>{item.suggestion}</Text>
                    </View>
                  ))}
                </>
              ) : null}
            </View>
          ) : null}

          <View style={styles.aiTipBox}>
            <Text style={styles.aiTipText}>
              <Text style={styles.aiTipLead}>💡 AI Tip: </Text>
              Tag your sessions consistently to build your interview story bank.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>INTERVIEW STORY BANK</Text>
        {STORY_QUESTIONS.map((storyQuestion, index) => {
          const relevantSession = findRelevantSession(sessions, storyQuestion);
          const matchCount = sessions.filter((session) => {
            const notes = session.notes?.toLowerCase() || '';
            return storyQuestion.keywords.some((keyword) => notes.includes(keyword));
          }).length;
          const answer = interviewAnswers[index];
          const isLoading = interviewLoading[index];

          return (
            <View key={storyQuestion.question} style={styles.storyCard}>
              <View style={styles.storyHeader}>
                <View style={styles.storyIconBox}>
                  <Text style={styles.storyIcon}>{storyQuestion.icon}</Text>
                </View>
                <Text style={styles.storyQuestion}>{storyQuestion.question}</Text>
                <Text style={styles.storyMatchCount}>({matchCount} reflections)</Text>
              </View>
              <View style={styles.storyBody}>
                {relevantSession ? (
                  <>
                    <Text style={styles.storyMeta}>
                      {relevantSession.location_name || 'Unknown location'} ·{' '}
                      {formatDate(relevantSession.date)}
                    </Text>
                    <Text style={styles.storyQuote}>{truncate(relevantSession.notes || '', 140)}</Text>
                  </>
                ) : (
                  <Text style={styles.storyEmptyText}>No matching reflections yet — keep logging!</Text>
                )}

                <TouchableOpacity
                  style={styles.generateAnswerButton}
                  onPress={() => handleGenerateInterviewAnswer(index)}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <ActivityIndicator color="#4F46E5" />
                  ) : (
                    <Text style={styles.generateAnswerText}>
                      {answer ? 'Regenerate ↺' : '✨ Generate Answer'}
                    </Text>
                  )}
                </TouchableOpacity>

                {answer ? (
                  <View style={styles.generatedAnswerBox}>
                    <View style={styles.generatedAnswerHeader}>
                      <Text style={styles.generatedAnswerLabel}>✨ AI Generated Answer</Text>
                      <TouchableOpacity
                        onPress={() => {
                          Clipboard.setString(answer);
                          Alert.alert('Copied!', 'Answer copied to clipboard');
                        }}
                      >
                        <Text style={styles.copyLinkText}>Copy</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.generatedAnswerText}>{answer}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>AMCAS ACTIVITY DESCRIPTIONS</Text>
        {locationStats.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyCardText}>
              Log sessions at specific locations to generate AMCAS descriptions
            </Text>
          </View>
        ) : (
          locationStats.slice(0, 5).map((location) => {
            const key = getLocationKey(location);
            const description = amcasDescriptions[key];
            const isLoading = amcasLoading[key];
            const charCount = description?.length || 0;

            return (
              <View key={key} style={styles.amcasCard}>
                <View style={styles.amcasHeader}>
                  <Text style={styles.amcasLocationName}>{location.location_name || 'Unknown location'}</Text>
                  <Text style={styles.amcasHoursText}>
                    {formatHours(Number(location.total_hours || 0))} hours
                  </Text>
                  <Text style={styles.amcasLabel}>✍️ AMCAS Description</Text>
                </View>
                <View style={styles.amcasBody}>
                  {description ? (
                    <>
                      <Text style={styles.amcasDescriptionText}>{description}</Text>
                      <Text
                        style={[
                          styles.characterCount,
                          charCount > 700 ? styles.characterCountOver : styles.characterCountOk,
                        ]}
                      >
                        {charCount}/700
                      </Text>
                      <TouchableOpacity
                        style={styles.amcasCopyButton}
                        onPress={() => {
                          Clipboard.setString(description);
                          Alert.alert('Copied!', 'AMCAS description copied to clipboard');
                        }}
                      >
                        <Text style={styles.amcasCopyButtonText}>📋 Copy to Clipboard</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <Text style={styles.amcasPlaceholder}>
                        Tap Generate to create a 700-character AMCAS activity description for your time at{' '}
                        {location.location_name || 'this location'}.
                      </Text>
                      <Text style={styles.characterHint}>Max 700 characters</Text>
                    </>
                  )}
                  <View style={styles.amcasButtonRow}>
                    <TouchableOpacity
                      style={styles.amcasGenerateButton}
                      onPress={() => handleGenerateAmcas(location)}
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.amcasGenerateText}>
                          {description ? '✨ Regenerate (AI)' : '✨ Generate (AI)'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>PERSONAL STATEMENT THEMES</Text>
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.themeExtractorIcon}>📝</Text>
            <Text style={styles.cardHeaderTitle}>Theme Extractor</Text>
          </View>

          <View style={styles.themePillsWrap}>
            {topThemes.length === 0 ? (
              <Text style={styles.noThemesText}>Tag your sessions to extract personal statement themes</Text>
            ) : (
              topThemes.map(([tagName]) => (
                <View key={tagName} style={styles.themePill}>
                  <Text style={styles.themePillText}>{tagName}</Text>
                </View>
              ))
            )}
          </View>

          <TouchableOpacity
            style={[styles.psButton, psLoading && styles.psButtonLoading]}
            onPress={handleExtractThemes}
            disabled={psLoading}
            activeOpacity={0.8}
          >
            {psLoading ? (
              <View style={styles.psButtonLoadingRow}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.psButtonText}>Analyzing reflections...</Text>
              </View>
            ) : (
              <Text style={styles.psButtonText}>✨ Extract My Themes (AI)</Text>
            )}
          </TouchableOpacity>

          {psThemes.length > 0
            ? psThemes.map((theme, index) => (
                <View key={`${theme.theme}-${index}`} style={styles.psThemeCard}>
                  <Text style={styles.psThemeTitle}>
                    #{index + 1} {theme.theme}
                  </Text>
                  <Text style={styles.psThemeDescription}>{theme.description}</Text>
                  <View style={styles.psEvidenceBox}>
                    <Text style={styles.psEvidenceText}>&quot;{theme.evidence}&quot;</Text>
                  </View>
                  <View style={styles.psAngleRow}>
                    <Text style={styles.psAngleLabel}>📝 PS angle: </Text>
                    <Text style={styles.psAngleText}>{theme.ps_angle}</Text>
                  </View>
                </View>
              ))
            : null}
        </View>
      </View>

      <Text style={styles.hiddenSummary}>Total logged hours: {formatHours(totalHours)}</Text>
      <Text style={styles.hiddenSummary}>Signed in as: {user?.email || 'student'}</Text>
    </ScrollView>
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
  errorIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  errorMessage: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  tryAgainButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
  },
  tryAgainText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingTop: 56,
    paddingBottom: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
  },
  weeklyCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    margin: 20,
    marginBottom: 0,
    padding: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  weeklyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  weeklyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#92400E',
  },
  weeklyRange: {
    fontSize: 12,
    color: '#B45309',
  },
  weeklyStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  weeklyStatBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  weeklyStatNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  weeklyStatLabel: {
    fontSize: 11,
    color: '#92400E',
    marginTop: 2,
  },
  weeklyEmptyText: {
    fontSize: 13,
    color: '#92400E',
    marginTop: 10,
  },
  digestGenerateButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 14,
  },
  digestGenerateText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  digestContent: {
    marginTop: 14,
  },
  digestSummary: {
    fontSize: 14,
    color: '#92400E',
    lineHeight: 22,
    marginBottom: 14,
  },
  digestBox: {
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  digestBoxLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
  },
  digestBoxText: {
    fontSize: 13,
    color: '#78350F',
    marginTop: 4,
    fontWeight: '500',
  },
  digestQuestionText: {
    fontStyle: 'italic',
  },
  digestEncouragement: {
    fontSize: 13,
    color: '#92400E',
    marginTop: 10,
    fontStyle: 'italic',
  },
  section: {
    padding: 20,
    paddingBottom: 0,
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
    padding: 16,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  cardIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIcon: {
    fontSize: 16,
  },
  cardHeaderTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  themeListTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 7,
    marginTop: 6,
  },
  strongThemeRow: {
    backgroundColor: '#ECFDF5',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  lowThemeRow: {
    backgroundColor: '#FFFBEB',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  missingThemeRow: {
    backgroundColor: '#FEF2F2',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  themeRowIcon: {
    fontSize: 13,
  },
  themeRowText: {
    flex: 1,
    color: '#0F172A',
    fontSize: 13,
    textTransform: 'capitalize',
  },
  greenCountBadge: {
    backgroundColor: '#D1FAE5',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  greenCountText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '600',
  },
  amberCountBadge: {
    backgroundColor: '#FEF3C7',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  amberCountText: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '600',
  },
  redCountBadge: {
    backgroundColor: '#FEE2E2',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  redCountText: {
    color: '#EF4444',
    fontSize: 11,
    fontWeight: '600',
  },
  emptyInlineText: {
    color: '#94A3B8',
    fontSize: 12,
    fontStyle: 'italic',
    marginBottom: 6,
  },
  noTagsAnalysisText: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    padding: 16,
    fontStyle: 'italic',
  },
  gapAnalysisButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  gapAnalysisButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  aiResultsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  aiResultsHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4F46E5',
    marginBottom: 12,
  },
  readinessLabel: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 8,
    textAlign: 'center',
  },
  readinessScore: {
    fontSize: 42,
    fontWeight: '800',
    color: '#4F46E5',
    textAlign: 'center',
  },
  readinessBarTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    marginTop: 8,
    overflow: 'hidden',
  },
  readinessBarFill: {
    height: 8,
    backgroundColor: '#4F46E5',
    borderRadius: 4,
  },
  overallInsightBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  overallInsightText: {
    fontSize: 13,
    color: '#3730A3',
    lineHeight: 20,
  },
  strongAreasLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
    marginTop: 14,
    marginBottom: 8,
  },
  strongAreaItem: {
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  strongAreaText: {
    fontSize: 12,
    color: '#065F46',
  },
  gapsLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
    marginTop: 14,
    marginBottom: 8,
  },
  gapItem: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  gapThemeText: {
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '600',
  },
  gapSuggestionText: {
    fontSize: 11,
    color: '#991B1B',
    fontStyle: 'italic',
    marginTop: 4,
    lineHeight: 16,
  },
  aiTipBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  aiTipText: {
    fontSize: 13,
    color: '#3730A3',
    lineHeight: 20,
  },
  aiTipLead: {
    fontWeight: '700',
    color: '#4F46E5',
  },
  storyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  storyHeader: {
    backgroundColor: '#EEF2FF',
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  storyIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  storyIcon: {
    fontSize: 16,
  },
  storyQuestion: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 18,
  },
  storyMatchCount: {
    fontSize: 11,
    color: '#94A3B8',
  },
  storyBody: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  storyMeta: {
    fontSize: 11,
    color: '#94A3B8',
    marginBottom: 8,
  },
  storyQuote: {
    borderLeftWidth: 2,
    borderLeftColor: '#C7D2FE',
    paddingLeft: 10,
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  storyEmptyText: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  generateAnswerButton: {
    marginTop: 12,
    alignSelf: 'flex-end',
    backgroundColor: '#EEF2FF',
    borderRadius: 9,
    paddingVertical: 6,
    paddingHorizontal: 12,
    minWidth: 140,
    alignItems: 'center',
  },
  generateAnswerText: {
    color: '#4F46E5',
    fontSize: 12,
    fontWeight: '600',
  },
  generatedAnswerBox: {
    backgroundColor: '#F0F9FF',
    borderRadius: 12,
    padding: 14,
    marginTop: 10,
  },
  generatedAnswerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  generatedAnswerLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0369A1',
  },
  copyLinkText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0369A1',
  },
  generatedAnswerText: {
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 22,
    marginTop: 8,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  emptyCardText: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 19,
  },
  amcasCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  amcasHeader: {
    backgroundColor: '#3730A3',
    padding: 16,
  },
  amcasLocationName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  amcasHoursText: {
    color: '#FFFFFF',
    fontSize: 12,
    opacity: 0.8,
    marginTop: 2,
  },
  amcasLabel: {
    color: '#FFFFFF',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 6,
    opacity: 0.7,
  },
  amcasBody: {
    padding: 16,
  },
  amcasPlaceholder: {
    color: '#94A3B8',
    fontSize: 13,
    fontStyle: 'italic',
    lineHeight: 19,
  },
  amcasDescriptionText: {
    fontSize: 14,
    color: '#0F172A',
    lineHeight: 22,
  },
  characterHint: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
  },
  characterCount: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
    marginTop: 4,
  },
  characterCountOk: {
    color: '#059669',
  },
  characterCountOver: {
    color: '#EF4444',
  },
  amcasCopyButton: {
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 12,
  },
  amcasCopyButtonText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  amcasButtonRow: {
    flexDirection: 'row',
    marginTop: 14,
  },
  amcasGenerateButton: {
    flex: 1,
    backgroundColor: '#4F46E5',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  amcasGenerateText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  themeExtractorIcon: {
    fontSize: 18,
  },
  themePillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  themePill: {
    backgroundColor: '#EEF2FF',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
  },
  themePillText: {
    color: '#4F46E5',
    fontSize: 13,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  noThemesText: {
    fontSize: 13,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  extractThemesButton: {
    backgroundColor: '#4F46E5',
    marginTop: 14,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extractThemesText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  psButton: {
    backgroundColor: '#4F46E5',
    marginTop: 14,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  psButtonLoading: {
    opacity: 0.7,
  },
  psButtonLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  psButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  psThemeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginTop: 12,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  psThemeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#4F46E5',
    marginBottom: 8,
  },
  psThemeDescription: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
    marginBottom: 10,
  },
  psEvidenceBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#4F46E5',
  },
  psEvidenceText: {
    fontSize: 12,
    color: '#3730A3',
    fontStyle: 'italic',
    lineHeight: 18,
  },
  psAngleRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: '#E2E8F0',
  },
  psAngleLabel: {
    fontWeight: '600',
    color: '#475569',
    fontSize: 12,
  },
  psAngleText: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  hiddenSummary: {
    height: 0,
    opacity: 0,
  },
});
