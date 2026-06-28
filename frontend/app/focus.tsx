import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Button, Card } from "@/src/components/UI";
import ScreenHeader from "@/src/components/ScreenHeader";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

const PRESETS = [
  { label: "25 min", minutes: 25, mode: "pomodoro" },
  { label: "50 min", minutes: 50, mode: "deep" },
  { label: "90 min", minutes: 90, mode: "deep" },
];

const AMBIENTS = ["silence", "rain", "cafe", "forest"] as const;

export default function FocusScreen() {
  const [target, setTarget] = useState<number | null>(null);
  const [mode, setMode] = useState<string>("deep");
  const [ambient, setAmbient] = useState<typeof AMBIENTS[number]>("silence");
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [saved, setSaved] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (running) {
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [running]);

  const start = (mins: number, m: string) => {
    setTarget(mins * 60);
    setMode(m);
    setElapsed(0);
    setSaved(false);
    setRunning(true);
  };

  const stopAndSave = async () => {
    setRunning(false);
    const minutes = Math.max(1, Math.round(elapsed / 60));
    try {
      await api.post("/focus-sessions", { duration_minutes: minutes, mode, ambient });
      setSaved(true);
    } catch (e) {
      // ignore
    }
  };

  const reset = () => {
    setRunning(false);
    setTarget(null);
    setElapsed(0);
    setSaved(false);
  };

  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const targetReached = target !== null && elapsed >= target;
  const progress = target ? Math.min(1, elapsed / target) : 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Focus Mode" subtitle="One block. No distractions." />
      <ScrollView contentContainerStyle={styles.body} testID="focus-screen">
        {target === null ? (
          <>
            <Card>
              <Text style={styles.cardTitle}>Pick a duration</Text>
              <View style={styles.presetRow}>
                {PRESETS.map((p) => (
                  <Pressable
                    key={p.label}
                    onPress={() => start(p.minutes, p.mode)}
                    style={styles.preset}
                    testID={`focus-preset-${p.minutes}`}
                  >
                    <Ionicons name="leaf-outline" size={24} color={colors.text} />
                    <Text style={styles.presetLabel}>{p.label}</Text>
                    <Text style={styles.presetSub}>{p.mode}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>

            <Card style={{ marginTop: spacing.md }}>
              <Text style={styles.cardTitle}>Ambient</Text>
              <View style={styles.ambientRow}>
                {AMBIENTS.map((a) => (
                  <Pressable
                    key={a}
                    onPress={() => setAmbient(a)}
                    style={[styles.ambient, ambient === a && styles.ambientOn]}
                    testID={`ambient-${a}`}
                  >
                    <Text style={[styles.ambientText, ambient === a && { color: colors.text }]}>{a}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.note}>
                Ambient choice is logged with each session. Sounds will play in a future native build.
              </Text>
            </Card>
          </>
        ) : (
          <View style={styles.timerWrap} testID="focus-active">
            <Text style={styles.timerMode}>{mode.toUpperCase()} • {ambient}</Text>
            <Text style={[styles.timerValue, targetReached && { color: colors.success }]}>
              {fmt(elapsed)}
            </Text>
            <Text style={styles.timerTarget}>
              {target ? `Target ${Math.floor(target / 60)} min` : ""}
              {targetReached ? " — reached " : ""}
            </Text>
            <View style={styles.progressBg}>
              <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>

            {saved ? (
              <View style={styles.savedBox}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={styles.savedText}>Session saved. +XP added.</Text>
              </View>
            ) : null}

            <View style={styles.controls}>
              <Button
                title={running ? "Pause" : "Resume"}
                onPress={() => setRunning(!running)}
                variant="secondary"
                testID="focus-toggle"
              />
              {!saved ? (
                <Button title="Save session" onPress={stopAndSave} testID="focus-save" />
              ) : (
                <Button title="Done" onPress={reset} testID="focus-done" />
              )}
              <Pressable onPress={reset} testID="focus-cancel">
                <Ionicons name="close-circle" size={32} color={colors.textTertiary} />
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenPad, paddingBottom: 100 },
  cardTitle: { ...type.h4, marginBottom: spacing.md },
  presetRow: { flexDirection: "row", gap: 10 },
  preset: { flex: 1, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 18, alignItems: "center", gap: 4 },
  presetLabel: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 14, marginTop: 4 },
  presetSub: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 },
  ambientRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  ambient: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  ambientOn: { backgroundColor: "rgba(52,199,89,0.15)", borderColor: colors.success },
  ambientText: { fontFamily: fonts.bodyMedium, color: colors.textSecondary, fontSize: 13, textTransform: "capitalize" },
  note: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginTop: spacing.md, lineHeight: 18 },
  timerWrap: { alignItems: "center", paddingVertical: 24 },
  timerMode: { fontFamily: fonts.bodyMedium, color: colors.textSecondary, fontSize: 11, letterSpacing: 1.4, textTransform: "uppercase" },
  timerValue: { fontFamily: fonts.headingBold, fontSize: 88, color: colors.text, letterSpacing: -2, marginTop: 12 },
  timerTarget: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 13, marginTop: 4 },
  progressBg: { height: 6, borderRadius: 3, backgroundColor: colors.border, width: "100%", marginTop: 28, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.success },
  savedBox: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.lg, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "rgba(52,199,89,0.12)", borderRadius: 100, borderWidth: 1, borderColor: "rgba(52,199,89,0.4)" },
  savedText: { fontFamily: fonts.bodyBold, color: colors.success, fontSize: 13 },
  controls: { flexDirection: "row", gap: 10, marginTop: spacing.xl, alignItems: "center" },
});
