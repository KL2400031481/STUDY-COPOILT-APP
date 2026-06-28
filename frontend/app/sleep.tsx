import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Button, Card, Section } from "@/src/components/UI";
import ScreenHeader from "@/src/components/ScreenHeader";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface SleepLog {
  date: string;
  hours: number;
  quality: number;
  notes?: string | null;
}

interface Summary {
  days: string[];
  hours_by_day: number[];
  avg_hours: number;
  avg_quality: number;
}

export default function SleepScreen() {
  const [items, setItems] = useState<SleepLog[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [hours, setHours] = useState("7");
  const [quality, setQuality] = useState(7);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      api.get<{ items: SleepLog[] }>("/sleep"),
      api.get<Summary>("/sleep/summary"),
    ]);
    setItems(a.items);
    setSummary(b);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    const hoursNum = parseFloat(hours);
    if (isNaN(hoursNum) || hoursNum <= 0 || hoursNum > 16) return;
    setSaving(true);
    try {
      await api.post("/sleep", { date, hours: hoursNum, quality });
      load();
    } finally {
      setSaving(false);
    }
  };

  const maxH = 10;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Sleep" subtitle="Aim for 7-9 hours, every night." />
      <ScrollView contentContainerStyle={styles.body} testID="sleep-screen">
        {summary ? (
          <View style={styles.statsRow}>
            <Stat label="Avg hours" value={`${summary.avg_hours}h`} />
            <Stat label="Avg quality" value={`${summary.avg_quality}/10`} />
          </View>
        ) : null}

        <Card style={{ marginTop: spacing.md }}>
          <Text style={styles.cardTitle}>Last 7 nights</Text>
          {summary ? (
            <View style={styles.chart}>
              {summary.hours_by_day.map((h, i) => {
                const safe = h >= 7;
                return (
                  <View key={i} style={styles.barCol}>
                    <Text style={styles.barValue}>{h > 0 ? `${h}h` : "—"}</Text>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: Math.max(4, (h / maxH) * 100),
                          backgroundColor: h === 0 ? colors.border : safe ? colors.secondary : colors.warning,
                        },
                      ]}
                    />
                    <Text style={styles.barLabel}>
                      {new Date(summary.days[i]).toLocaleDateString(undefined, { weekday: "short" }).slice(0, 1)}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </Card>

        <Section title="Log a night">
          <Card>
            <Text style={styles.label}>Date</Text>
            <TextInput
              testID="sleep-date"
              style={styles.input}
              value={date}
              onChangeText={setDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
            />
            <Text style={styles.label}>Hours</Text>
            <TextInput
              testID="sleep-hours"
              style={styles.input}
              value={hours}
              onChangeText={setHours}
              keyboardType="decimal-pad"
              placeholder="7.5"
              placeholderTextColor={colors.textTertiary}
            />
            <Text style={styles.label}>Quality ({quality}/10)</Text>
            <View style={styles.qualRow}>
              {Array.from({ length: 10 }).map((_, i) => {
                const v = i + 1;
                const on = quality >= v;
                return (
                  <Pressable
                    key={v}
                    onPress={() => setQuality(v)}
                    style={[styles.qualDot, on && styles.qualDotOn]}
                    testID={`quality-${v}`}
                  />
                );
              })}
            </View>
            <Button title="Save" onPress={save} loading={saving} testID="save-sleep" style={{ marginTop: spacing.md }} />
          </Card>
        </Section>

        <Section title="Recent">
          {items.length === 0 ? (
            <Card><Text style={styles.muted}>No sleep logs yet.</Text></Card>
          ) : (
            <View style={{ gap: 8 }}>
              {items.slice(0, 10).map((s) => (
                <Card key={s.date} style={styles.recentRow}>
                  <Text style={styles.recentDate}>{s.date}</Text>
                  <Text style={styles.recentHours}>{s.hours}h</Text>
                  <Text style={styles.recentQual}>Quality {s.quality}/10</Text>
                </Card>
              ))}
            </View>
          )}
        </Section>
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

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenPad, paddingBottom: 100 },
  cardTitle: { ...type.h4, marginBottom: spacing.md },
  statsRow: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 14, alignItems: "center" },
  statValue: { fontFamily: fonts.headingBold, fontSize: 22, color: colors.text },
  statLabel: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4, marginTop: 2 },
  chart: { flexDirection: "row", height: 140, alignItems: "flex-end", justifyContent: "space-between" },
  barCol: { alignItems: "center", flex: 1 },
  bar: { width: 14, borderRadius: 7, marginTop: 4 },
  barValue: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.textTertiary, marginBottom: 2 },
  barLabel: { fontFamily: fonts.bodyMedium, fontSize: 10, color: colors.textTertiary, marginTop: 6 },
  label: { ...type.caption, color: colors.textSecondary, marginTop: spacing.md, marginBottom: 6 },
  input: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, color: colors.text, fontFamily: fonts.body, fontSize: 14 },
  qualRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  qualDot: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.border },
  qualDotOn: { backgroundColor: colors.secondary },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  recentDate: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 13, flex: 1 },
  recentHours: { fontFamily: fonts.headingBold, color: colors.text, fontSize: 16 },
  recentQual: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginLeft: 6 },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14 },
});
