import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Card, Section } from "@/src/components/UI";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} testID="profile-screen">
        <Text style={styles.title}>Profile</Text>

        <Card style={{ marginTop: spacing.lg, alignItems: "center" }} testID="profile-card">
          <View style={styles.avatar}>
            <Text style={styles.avatarLetter}>
              {(user?.display_name || "S").slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <Text style={styles.name}>{user?.display_name}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.metaRow}>
            <Meta label="College" value={user?.college || "—"} />
            <Meta label="Branch" value={user?.branch || "—"} />
            <Meta label="Sem" value={user?.semester || "—"} />
          </View>
        </Card>

        <Section title="Explore">
          <View style={styles.moreGrid}>
            <MoreTile icon="briefcase-outline" label="Placement Hub" path="/placement" testID="more-placement" />
            <MoreTile icon="document-text-outline" label="Notes & Cards" path="/notes" testID="more-notes" />
            <MoreTile icon="repeat-outline" label="Habits" path="/habits" testID="more-habits" />
            <MoreTile icon="moon-outline" label="Sleep" path="/sleep" testID="more-sleep" />
            <MoreTile icon="leaf-outline" label="Focus Mode" path="/focus" testID="more-focus" />
            <MoreTile icon="shield-checkmark-outline" label="AI Memory" path="/memory" testID="more-memory" />
          </View>
        </Section>

        <Section title="Your goals">
          <Card>
            {user?.goals && user.goals.length > 0 ? (
              <View style={styles.goalsWrap}>
                {user.goals.map((g) => (
                  <View key={g} style={styles.goalPill}>
                    <Text style={styles.goalText}>{g}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.muted}>No goals yet.</Text>
            )}
            <Pressable
              onPress={() => router.push("/onboarding")}
              style={styles.editRow}
              testID="edit-onboarding"
            >
              <Ionicons name="create-outline" size={16} color={colors.primary} />
              <Text style={styles.editText}>Edit profile & goals</Text>
            </Pressable>
          </Card>
        </Section>

        <Section title="Privacy">
          <Card>
            <Row icon="lock-closed-outline" label="Your data stays on your account" />
            <Row icon="server-outline" label="AI memory is opt-in and editable" />
            <Row icon="shield-checkmark-outline" label="Delete account anytime from settings" />
          </Card>
        </Section>

        <Section title="About">
          <Card>
            <Row icon="person-outline" label="Built by Nikhil Kumar" />
            <Row icon="school-outline" label="KL University • 2400031481" />
            <Row icon="rocket-outline" label="Version 1.0 — MVP" />
          </Card>
        </Section>

        <Pressable
          onPress={signOut}
          style={styles.signOut}
          testID="sign-out-button"
        >
          <Ionicons name="log-out-outline" size={18} color={colors.error} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>

        <View style={{ height: 64 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Row({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={18} color={colors.textSecondary} />
      <Text style={styles.rowText}>{label}</Text>
    </View>
  );
}

function MoreTile({
  icon,
  label,
  path,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  path: string;
  testID?: string;
}) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push(path as never)}
      style={({ pressed }) => [styles.moreTile, pressed && { opacity: 0.85 }]}
      testID={testID}
    >
      <View style={styles.moreIcon}>
        <Ionicons name={icon} size={20} color={colors.text} />
      </View>
      <Text style={styles.moreLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.screenPad, paddingBottom: 100 },
  title: { ...type.h1 },
  avatar: {
    width: 76, height: 76, borderRadius: 38,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
    marginBottom: 12,
  },
  avatarLetter: { fontFamily: fonts.headingBold, color: "#fff", fontSize: 30 },
  name: { ...type.h3, marginTop: 4 },
  email: { ...type.bodySm, color: colors.textTertiary, marginTop: 2 },
  metaRow: {
    flexDirection: "row",
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
    width: "100%",
  },
  meta: { flex: 1, alignItems: "center" },
  metaLabel: { ...type.caption, color: colors.textTertiary },
  metaValue: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 14, marginTop: 4 },
  goalsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  goalPill: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 100,
  },
  goalText: { fontFamily: fonts.bodyMedium, color: colors.text, fontSize: 12 },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14 },
  editRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.md },
  editText: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  rowText: { fontFamily: fonts.body, color: colors.text, fontSize: 14 },
  signOut: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 8, marginTop: spacing.xl,
    paddingVertical: 14,
    borderRadius: radius.pill,
    borderWidth: 1, borderColor: "rgba(255,59,48,0.3)",
  },
  signOutText: { color: colors.error, fontFamily: fonts.bodyBold, fontSize: 15 },
  moreGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  moreTile: {
    width: "31%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 8,
  },
  moreIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  moreLabel: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 12, textAlign: "center" },
});
