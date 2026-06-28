import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Chip } from "@/src/components/UI";
import { useAuth } from "@/src/auth/AuthContext";
import api from "@/src/api/client";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

const GOAL_OPTIONS = [
  "Crack placements",
  "Score 9+ CGPA",
  "Master DSA",
  "Learn ML/AI",
  "Improve attendance",
  "Build side projects",
  "Stay consistent",
  "Beat procrastination",
];

export default function Onboarding() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const [step, setStep] = useState(0);
  const [college, setCollege] = useState(user?.college || "");
  const [branch, setBranch] = useState(user?.branch || "");
  const [semester, setSemester] = useState(user?.semester || "");
  const [goals, setGoals] = useState<string[]>(user?.goals || []);
  const [loading, setLoading] = useState(false);

  const toggleGoal = (g: string) =>
    setGoals((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));

  const stepValid = useMemo(() => {
    if (step === 0) return college.trim().length > 0 && branch.trim().length > 0;
    if (step === 1) return semester.trim().length > 0;
    if (step === 2) return goals.length > 0;
    return false;
  }, [step, college, branch, semester, goals]);

  const next = async () => {
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    setLoading(true);
    try {
      const res = await api.put<{ user: any }>("/profile", {
        college: college.trim(),
        branch: branch.trim(),
        semester: semester.trim(),
        goals,
        onboarded: true,
      });
      setUser(res.user);
      router.replace("/(tabs)");
    } catch (e) {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          testID="onboarding-screen"
        >
          <Text style={styles.eyebrow}>Step {step + 1} of 3</Text>

          {step === 0 ? (
            <>
              <Text style={styles.title}>Where do you study?</Text>
              <Text style={styles.sub}>This helps us tailor your schedule and reminders.</Text>
              <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
                <Text style={styles.label}>College</Text>
                <TextInput
                  testID="onb-college-input"
                  style={styles.input}
                  placeholder="KL University"
                  placeholderTextColor={colors.textTertiary}
                  value={college}
                  onChangeText={setCollege}
                />
                <Text style={styles.label}>Branch</Text>
                <TextInput
                  testID="onb-branch-input"
                  style={styles.input}
                  placeholder="CSE / ECE / Mechanical…"
                  placeholderTextColor={colors.textTertiary}
                  value={branch}
                  onChangeText={setBranch}
                />
              </View>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Text style={styles.title}>Which semester?</Text>
              <Text style={styles.sub}>Pick what you&apos;re currently in.</Text>
              <View style={styles.semGrid}>
                {["1", "2", "3", "4", "5", "6", "7", "8"].map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => setSemester(s)}
                    style={[styles.semCell, semester === s && styles.semCellActive]}
                    testID={`onb-sem-${s}`}
                  >
                    <Text style={[styles.semText, semester === s && { color: colors.text }]}>
                      Sem {s}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={styles.title}>Your goals.</Text>
              <Text style={styles.sub}>Pick the ones that matter most. AI will use these.</Text>
              <View style={styles.goalsWrap}>
                {GOAL_OPTIONS.map((g) => (
                  <Chip
                    key={g}
                    label={g}
                    selected={goals.includes(g)}
                    onPress={() => toggleGoal(g)}
                    testID={`onb-goal-${g.replace(/\s+/g, "-").toLowerCase()}`}
                  />
                ))}
              </View>
            </>
          ) : null}

          <View style={styles.cta}>
            {step > 0 ? (
              <Pressable
                onPress={() => setStep(step - 1)}
                style={styles.backBtn}
                testID="onb-back-button"
              >
                <Ionicons name="arrow-back" size={18} color={colors.text} />
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Button
              title={step === 2 ? "Finish & enter app" : "Continue"}
              onPress={next}
              loading={loading}
              disabled={!stepValid}
              testID="onb-next-button"
              style={{ flex: 1, marginLeft: 12 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.screenPad, paddingTop: spacing.xl, paddingBottom: spacing.xxl, flexGrow: 1 },
  eyebrow: { ...type.caption, marginBottom: spacing.md },
  title: { ...type.h1 },
  sub: { ...type.bodyLg, color: colors.textSecondary, marginTop: spacing.sm },
  label: { ...type.caption, marginBottom: 6, color: colors.textSecondary },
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
  semGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: spacing.xl },
  semCell: {
    width: "22%",
    aspectRatio: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  semCellActive: { borderColor: colors.primary, backgroundColor: "rgba(255,59,48,0.12)" },
  semText: { fontFamily: fonts.bodyBold, color: colors.textSecondary, fontSize: 14 },
  goalsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: spacing.xl },
  cta: {
    marginTop: "auto",
    paddingTop: spacing.xxl,
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  backText: { ...type.button, color: colors.text },
});
