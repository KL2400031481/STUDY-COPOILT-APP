import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Button, Card, Section } from "@/src/components/UI";
import ScoreRing from "@/src/components/ScoreRing";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, fonts, radius, ringColors, spacing, type } from "@/src/theme";

interface Summary {
  study_minutes_today: number;
  study_minutes_week: number;
  study_score: number;
  focus_score: number;
  life_score: number;
  attendance_pct: number;
  assignments_pending: number;
  assignments_done: number;
  upcoming_assignments: { assignment_id: string; title: string; due_date: string; priority: string; subject_name?: string }[];
  user_name?: string;
}

interface Gamification {
  xp: number;
  level: number;
  next_level_xp: number;
  level_progress: number;
  streak: number;
  active_today: boolean;
}

interface Plan {
  date: string;
  plan: string;
}

export default function Dashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [gam, setGam] = useState<Gamification | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, p, g] = await Promise.all([
        api.get<Summary>("/dashboard/summary"),
        api.get<{ plan: Plan | null }>("/ai/plan"),
        api.get<Gamification>("/gamification/summary"),
      ]);
      setSummary(s);
      setPlan(p.plan);
      setGam(g);
    } catch (e) {
      // ignore — keep last
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const generatePlan = async () => {
    setPlanLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await api.post<{ date: string; plan: string }>("/ai/generate-plan", { date: today });
      setPlan(res);
    } catch (e) {
      // surface error inline below
    } finally {
      setPlanLoading(false);
    }
  };

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        testID="dashboard-screen"
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>{greeting},</Text>
            <Text style={styles.name} numberOfLines={1}>
              {user?.display_name?.split(" ")[0] || "Student"}.
            </Text>
          </View>
          <Pressable
            onPress={() => router.push("/profile")}
            style={styles.avatar}
            testID="dashboard-avatar"
          >
            <Text style={styles.avatarLetter}>
              {(user?.display_name || "S").slice(0, 1).toUpperCase()}
            </Text>
          </Pressable>
        </View>

        {loading && !summary ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : null}

        {summary ? (
          <>
            {gam ? (
              <View style={styles.gamRow} testID="gamification-row">
                <View style={styles.gamCard}>
                  <View style={styles.streakIconWrap}>
                    <Ionicons name="flame" size={20} color={gam.streak > 0 ? "#FF6A00" : colors.textTertiary} />
                  </View>
                  <View>
                    <Text style={styles.gamValue}>{gam.streak}d</Text>
                    <Text style={styles.gamLabel}>Streak</Text>
                  </View>
                </View>
                <View style={styles.gamCard}>
                  <View style={styles.xpIconWrap}>
                    <Ionicons name="trophy" size={18} color={colors.warning} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gamValue}>Lv {gam.level}</Text>
                    <View style={styles.xpBarBg}>
                      <View style={[styles.xpBarFill, { width: `${Math.round(gam.level_progress * 100)}%` }]} />
                    </View>
                    <Text style={styles.gamSub}>{gam.xp} XP</Text>
                  </View>
                </View>
              </View>
            ) : null}

            <Card style={{ marginTop: spacing.lg }} testID="scores-card">
              <View style={styles.ringsRow}>
                <ScoreRing
                  value={summary.life_score}
                  color={ringColors.life}
                  label="Life"
                  size={104}
                  testID="ring-life"
                />
                <ScoreRing
                  value={summary.study_score}
                  color={ringColors.study}
                  label="Study"
                  size={104}
                  testID="ring-study"
                />
                <ScoreRing
                  value={summary.focus_score}
                  color={ringColors.focus}
                  label="Focus"
                  size={104}
                  testID="ring-focus"
                />
              </View>
              <View style={styles.statsRow}>
                <Stat label="Today" value={`${summary.study_minutes_today}m`} />
                <Stat label="This week" value={`${Math.round(summary.study_minutes_week / 60)}h ${summary.study_minutes_week % 60}m`} />
                <Stat label="Attendance" value={`${summary.attendance_pct}%`} />
              </View>
            </Card>

            <Section
              title="Today's AI Plan"
              action={
                <Pressable onPress={generatePlan} testID="generate-plan-button">
                  <Text style={styles.linkAction}>
                    {plan ? "Regenerate" : "Generate"}
                  </Text>
                </Pressable>
              }
            >
              <Card testID="ai-plan-card">
                {planLoading ? (
                  <View style={{ paddingVertical: 24, alignItems: "center" }}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={[styles.muted, { marginTop: 8 }]}>
                      Claude is drafting your day…
                    </Text>
                  </View>
                ) : plan?.plan ? (
                  <Text style={styles.planText}>{plan.plan}</Text>
                ) : (
                  <View>
                    <Text style={styles.muted}>
                      Tap Generate and let your AI coach build a focused plan from your goals,
                      assignments and recent sessions.
                    </Text>
                  </View>
                )}
              </Card>
            </Section>

            <Section
              title="Upcoming assignments"
              action={
                <Pressable onPress={() => router.push("/(tabs)/tasks")} testID="view-all-tasks">
                  <Text style={styles.linkAction}>View all</Text>
                </Pressable>
              }
            >
              {summary.upcoming_assignments.length === 0 ? (
                <Card>
                  <Text style={styles.muted}>Nothing due. Get ahead — start a study session.</Text>
                </Card>
              ) : (
                <View style={{ gap: 10 }}>
                  {summary.upcoming_assignments.map((a) => (
                    <Card key={a.assignment_id} style={styles.assignmentRow}>
                      <View
                        style={[
                          styles.priorityDot,
                          {
                            backgroundColor:
                              a.priority === "high"
                                ? colors.primary
                                : a.priority === "low"
                                ? colors.success
                                : colors.warning,
                          },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.assignmentTitle} numberOfLines={1}>
                          {a.title}
                        </Text>
                        <Text style={styles.assignmentMeta}>
                          {a.subject_name ? `${a.subject_name} • ` : ""}
                          Due {a.due_date.slice(0, 10)}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                    </Card>
                  ))}
                </View>
              )}
            </Section>

            <Section title="Quick actions">
              <View style={styles.actionsRow}>
                <ActionTile
                  icon="timer-outline"
                  label="Focus session"
                  onPress={() => router.push("/(tabs)/study")}
                  testID="qa-study"
                />
                <ActionTile
                  icon="checkbox-outline"
                  label="New task"
                  onPress={() => router.push("/(tabs)/tasks")}
                  testID="qa-tasks"
                />
                <ActionTile
                  icon="calendar-outline"
                  label="Attendance"
                  onPress={() => router.push("/attendance")}
                  testID="qa-attendance"
                />
                <ActionTile
                  icon="sparkles-outline"
                  label="Talk to coach"
                  onPress={() => router.push("/(tabs)/coach")}
                  testID="qa-coach"
                />
              </View>
            </Section>

            <View style={{ height: 32 }} />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ActionTile({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}
      testID={testID}
    >
      <View style={styles.tileIcon}>
        <Ionicons name={icon} size={22} color={colors.text} />
      </View>
      <Text style={styles.tileLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.screenPad, paddingBottom: 100 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  greeting: { fontFamily: fonts.body, fontSize: 14, color: colors.textSecondary },
  name: { fontFamily: fonts.headingBold, fontSize: 28, color: colors.text, marginTop: 2, letterSpacing: -0.5 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLetter: { fontFamily: fonts.headingBold, color: colors.text, fontSize: 18 },
  ringsRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stat: { alignItems: "center", flex: 1 },
  statValue: { fontFamily: fonts.headingBold, fontSize: 18, color: colors.text },
  statLabel: { fontFamily: fonts.body, fontSize: 11, color: colors.textTertiary, marginTop: 2, letterSpacing: 0.4, textTransform: "uppercase" },
  linkAction: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 13 },
  planText: { fontFamily: fonts.body, fontSize: 14, color: colors.text, lineHeight: 22 },
  muted: { fontFamily: fonts.body, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  assignmentRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  priorityDot: { width: 10, height: 10, borderRadius: 5 },
  assignmentTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.text },
  assignmentMeta: { fontFamily: fonts.body, fontSize: 12, color: colors.textTertiary, marginTop: 2 },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    width: "47%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  tileLabel: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 14, flex: 1 },
  gamRow: { flexDirection: "row", gap: 10, marginTop: spacing.lg },
  gamCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  streakIconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,106,0,0.15)", alignItems: "center", justifyContent: "center" },
  xpIconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,183,3,0.12)", alignItems: "center", justifyContent: "center" },
  gamValue: { fontFamily: fonts.headingBold, color: colors.text, fontSize: 18 },
  gamLabel: { fontFamily: fonts.bodyMedium, color: colors.textTertiary, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" },
  gamSub: { fontFamily: fonts.bodyMedium, color: colors.textTertiary, fontSize: 11, marginTop: 2 },
  xpBarBg: { height: 5, borderRadius: 3, backgroundColor: colors.border, marginTop: 4, overflow: "hidden" },
  xpBarFill: { height: "100%", backgroundColor: colors.warning, borderRadius: 3 },
});
