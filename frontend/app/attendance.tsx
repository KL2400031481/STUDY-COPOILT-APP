import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Card } from "@/src/components/UI";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface SubjectAttendance {
  subject_id: string;
  name: string;
  target_attendance?: number;
  present: number;
  absent: number;
  total: number;
  percentage: number;
}

export default function AttendanceScreen() {
  const router = useRouter();
  const [items, setItems] = useState<SubjectAttendance[]>([]);

  const today = new Date().toISOString().slice(0, 10);

  const load = useCallback(async () => {
    const data = await api.get<{ items: SubjectAttendance[] }>("/attendance/summary");
    setItems(data.items);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const mark = async (subjectId: string, status: "present" | "absent") => {
    await api.post("/attendance/mark", { subject_id: subjectId, status, date: today });
    load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back} testID="back-button">
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Attendance</Text>
      </View>
      <ScrollView contentContainerStyle={styles.container} testID="attendance-screen">
        <Text style={styles.sub}>Tap present or absent for each subject today ({today}).</Text>

        {items.length === 0 ? (
          <Card style={{ marginTop: spacing.lg }}>
            <Text style={styles.muted}>Add subjects from the Study tab to start tracking attendance.</Text>
          </Card>
        ) : (
          <View style={{ gap: 12, marginTop: spacing.lg }}>
            {items.map((s) => {
              const target = s.target_attendance || 75;
              const safe = s.percentage >= target;
              return (
                <Card key={s.subject_id} testID={`att-${s.subject_id}`}>
                  <View style={styles.rowTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.subject}>{s.name}</Text>
                      <Text style={styles.meta}>
                        {s.present} / {s.total} classes • target {target}%
                      </Text>
                    </View>
                    <Text style={[styles.pct, { color: safe ? colors.success : colors.warning }]}>
                      {s.percentage}%
                    </Text>
                  </View>
                  <View style={styles.barBg}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, s.percentage)}%`,
                          backgroundColor: safe ? colors.success : colors.warning,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => mark(s.subject_id, "present")}
                      style={[styles.actionBtn, styles.presentBtn]}
                      testID={`mark-present-${s.subject_id}`}
                    >
                      <Ionicons name="checkmark" size={16} color={colors.success} />
                      <Text style={[styles.actionText, { color: colors.success }]}>Present</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => mark(s.subject_id, "absent")}
                      style={[styles.actionBtn, styles.absentBtn]}
                      testID={`mark-absent-${s.subject_id}`}
                    >
                      <Ionicons name="close" size={16} color={colors.error} />
                      <Text style={[styles.actionText, { color: colors.error }]}>Absent</Text>
                    </Pressable>
                  </View>
                </Card>
              );
            })}
          </View>
        )}
        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: spacing.screenPad, paddingTop: spacing.sm,
  },
  back: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1, borderColor: colors.border,
    alignItems: "center", justifyContent: "center",
  },
  title: { ...type.h2 },
  container: { padding: spacing.screenPad },
  sub: { ...type.body, color: colors.textSecondary, marginTop: 4 },
  rowTop: { flexDirection: "row", alignItems: "flex-end" },
  subject: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 16 },
  meta: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginTop: 2 },
  pct: { fontFamily: fonts.headingBold, fontSize: 24 },
  barBg: { height: 6, borderRadius: 3, backgroundColor: colors.border, marginTop: 12, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 3 },
  actions: { flexDirection: "row", gap: 10, marginTop: spacing.md },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  presentBtn: { borderColor: "rgba(52,199,89,0.4)", backgroundColor: "rgba(52,199,89,0.1)" },
  absentBtn: { borderColor: "rgba(255,59,48,0.4)", backgroundColor: "rgba(255,59,48,0.08)" },
  actionText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14 },
});
