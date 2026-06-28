import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Button, Card, Section } from "@/src/components/UI";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface Subject {
  subject_id: string;
  name: string;
  code?: string | null;
  target_attendance?: number;
}
interface StudySession {
  session_id: string;
  subject_name?: string;
  duration_minutes: number;
  started_at: string;
  focus_score?: number | null;
  notes?: string | null;
}
interface Analytics {
  days: string[];
  minutes_by_day: number[];
  total_minutes: number;
  by_subject: Record<string, number>;
}

const PRESETS = [
  { label: "25m focus", minutes: 25 },
  { label: "45m deep", minutes: 45 },
  { label: "60m exam", minutes: 60 },
];

export default function StudyScreen() {
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [adding, setAdding] = useState(false);
  const [newSubject, setNewSubject] = useState("");

  // Timer state
  const [activeSubject, setActiveSubject] = useState<string | null>(null);
  const [target, setTarget] = useState<number | null>(null); // total seconds
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const load = useCallback(async () => {
    const [s, ss, a] = await Promise.all([
      api.get<{ items: Subject[] }>("/subjects"),
      api.get<{ items: StudySession[] }>("/study-sessions"),
      api.get<Analytics>("/study-sessions/analytics"),
    ]);
    setSubjects(s.items);
    setSessions(ss.items);
    setAnalytics(a);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (running) {
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [running]);

  const startTimer = (mins: number, subjectName: string | null) => {
    setTarget(mins * 60);
    setElapsed(0);
    setActiveSubject(subjectName);
    setRunning(true);
  };

  const stopAndSave = async () => {
    setRunning(false);
    const minutes = Math.max(1, Math.round(elapsed / 60));
    try {
      await api.post("/study-sessions", {
        subject_name: activeSubject || "General",
        duration_minutes: minutes,
        started_at: new Date().toISOString(),
        focus_score: 8,
      });
      setTarget(null);
      setElapsed(0);
      setActiveSubject(null);
      await load();
    } catch (e) {
      // ignore
    }
  };

  const cancelTimer = () => {
    setRunning(false);
    setElapsed(0);
    setTarget(null);
    setActiveSubject(null);
  };

  const addSubject = async () => {
    if (!newSubject.trim()) return;
    await api.post("/subjects", { name: newSubject.trim(), target_attendance: 75 });
    setNewSubject("");
    setAdding(false);
    load();
  };

  const removeSubject = async (id: string) => {
    await api.del(`/subjects/${id}`);
    load();
  };

  const maxMin = Math.max(60, analytics ? Math.max(...analytics.minutes_by_day, 1) : 1);

  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const targetReached = target !== null && elapsed >= target;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} testID="study-screen">
        <Text style={styles.title}>Study</Text>
        <Text style={styles.sub}>Focused sessions stack into hours that stack into grades.</Text>

        {target !== null ? (
          <Card style={{ marginTop: spacing.lg, alignItems: "center" }} testID="active-timer-card">
            <Text style={styles.timerSubject}>{activeSubject || "General"}</Text>
            <Text style={[styles.timerValue, targetReached && { color: colors.success }]}>
              {fmt(elapsed)}
            </Text>
            <Text style={styles.timerTarget}>
              Target {Math.floor(target / 60)} min{targetReached ? " — reached " : ""}
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: spacing.md }}>
              <Button
                title={running ? "Pause" : "Resume"}
                onPress={() => setRunning(!running)}
                variant="secondary"
                testID="timer-toggle"
              />
              <Button title="Save session" onPress={stopAndSave} testID="timer-save" />
              <Pressable onPress={cancelTimer} testID="timer-cancel">
                <Ionicons name="close-circle" size={32} color={colors.textTertiary} />
              </Pressable>
            </View>
          </Card>
        ) : (
          <Card style={{ marginTop: spacing.lg }} testID="timer-presets-card">
            <Text style={styles.cardTitle}>Start a focus session</Text>
            <View style={styles.presetRow}>
              {PRESETS.map((p) => (
                <Pressable
                  key={p.label}
                  onPress={() => startTimer(p.minutes, subjects[0]?.name || null)}
                  style={styles.preset}
                  testID={`preset-${p.minutes}`}
                >
                  <Ionicons name="timer-outline" size={20} color={colors.text} />
                  <Text style={styles.presetLabel}>{p.label}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
        )}

        <Section
          title="Subjects"
          action={
            <Pressable onPress={() => setAdding(true)} testID="add-subject-button">
              <Ionicons name="add-circle" size={26} color={colors.primary} />
            </Pressable>
          }
        >
          {subjects.length === 0 ? (
            <Card>
              <Text style={styles.muted}>Add your first subject to start tracking sessions and attendance.</Text>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {subjects.map((s) => (
                <Card key={s.subject_id} style={styles.subjectRow}>
                  <View style={styles.subjectDot} />
                  <Text style={styles.subjectName}>{s.name}</Text>
                  <Pressable
                    onPress={() => startTimer(45, s.name)}
                    testID={`start-${s.subject_id}`}
                  >
                    <Text style={styles.linkAction}>Start</Text>
                  </Pressable>
                  <Pressable onPress={() => removeSubject(s.subject_id)} testID={`del-${s.subject_id}`}>
                    <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
                  </Pressable>
                </Card>
              ))}
            </View>
          )}
        </Section>

        <Section
          title="Attendance"
          action={
            <Pressable onPress={() => router.push("/attendance")} testID="open-attendance">
              <Text style={styles.linkAction}>Open</Text>
            </Pressable>
          }
        >
          <Card>
            <Text style={styles.muted}>Mark today&apos;s classes present/absent and stay above your 75% threshold.</Text>
          </Card>
        </Section>

        <Section title="Last 7 days">
          <Card>
            {analytics ? (
              <View style={styles.chart}>
                {analytics.minutes_by_day.map((m, i) => (
                  <View key={i} style={styles.barCol}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: Math.max(4, (m / maxMin) * 90),
                          backgroundColor: m > 0 ? colors.success : colors.border,
                        },
                      ]}
                    />
                    <Text style={styles.barLabel}>
                      {new Date(analytics.days[i]).toLocaleDateString(undefined, { weekday: "short" }).slice(0, 1)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={[styles.muted, { marginTop: spacing.sm }]}>
              Total this week:{" "}
              <Text style={{ color: colors.text, fontFamily: fonts.bodyBold }}>
                {analytics ? Math.round(analytics.total_minutes / 60) : 0}h {analytics ? analytics.total_minutes % 60 : 0}m
              </Text>
            </Text>
          </Card>
        </Section>

        <Section title="Recent sessions">
          {sessions.length === 0 ? (
            <Card>
              <Text style={styles.muted}>No sessions yet. Hit Start above.</Text>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {sessions.slice(0, 6).map((s) => (
                <Card key={s.session_id} style={styles.sessionRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sessionTitle}>{s.subject_name || "General"}</Text>
                    <Text style={styles.muted}>
                      {s.duration_minutes} min • {s.started_at.slice(0, 10)}
                    </Text>
                  </View>
                  {s.focus_score ? (
                    <View style={styles.focusPill}>
                      <Text style={styles.focusText}>Focus {s.focus_score}/10</Text>
                    </View>
                  ) : null}
                </Card>
              ))}
            </View>
          )}
        </Section>

        <View style={{ height: 32 }} />
      </ScrollView>

      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setAdding(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.cardTitle}>Add subject</Text>
              <TextInput
                testID="new-subject-input"
                style={styles.input}
                placeholder="e.g. Operating Systems"
                placeholderTextColor={colors.textTertiary}
                value={newSubject}
                onChangeText={setNewSubject}
              />
              <View style={{ flexDirection: "row", gap: 10, marginTop: spacing.md }}>
                <Button title="Cancel" variant="secondary" onPress={() => setAdding(false)} style={{ flex: 1 }} />
                <Button title="Add" onPress={addSubject} style={{ flex: 1 }} testID="save-subject" />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.screenPad, paddingBottom: 100 },
  title: { ...type.h1 },
  sub: { ...type.bodyLg, color: colors.textSecondary, marginTop: 4 },
  cardTitle: { fontFamily: fonts.heading, fontSize: 18, color: colors.text, marginBottom: spacing.md },
  presetRow: { flexDirection: "row", gap: 10 },
  preset: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 16,
    alignItems: "center",
    gap: 8,
  },
  presetLabel: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 13 },
  timerSubject: { fontFamily: fonts.bodyMedium, color: colors.textSecondary, fontSize: 12, letterSpacing: 1.2, textTransform: "uppercase" },
  timerValue: { fontFamily: fonts.headingBold, fontSize: 64, color: colors.text, letterSpacing: -2, marginTop: 4 },
  timerTarget: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 13 },
  subjectRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  subjectDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success },
  subjectName: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 15, flex: 1 },
  linkAction: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 13 },
  muted: { fontFamily: fonts.body, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  chart: { flexDirection: "row", height: 110, alignItems: "flex-end", justifyContent: "space-between" },
  barCol: { alignItems: "center", flex: 1 },
  bar: { width: 12, borderRadius: 6 },
  barLabel: { fontFamily: fonts.bodyMedium, color: colors.textTertiary, fontSize: 10, marginTop: 6 },
  sessionRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  sessionTitle: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 14 },
  focusPill: {
    backgroundColor: "rgba(52,199,89,0.15)",
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  focusText: { color: colors.success, fontFamily: fonts.bodyBold, fontSize: 11 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxHeight: "70%",
  },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
  },
});
