import { Link, useRouter } from "expo-router";
import { useState } from "react";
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

import { Button } from "@/src/components/UI";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

export default function Register() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    if (!name.trim() || !email.trim() || password.length < 6) {
      setError("Name, email and a 6+ char password are required.");
      return;
    }
    setLoading(true);
    try {
      await signUp(email.trim(), password, name.trim());
      router.replace("/onboarding");
    } catch (e: any) {
      setError(e?.message || "Could not create account");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View testID="register-screen">
            <View style={styles.brandRow}>
              <View style={styles.logoDot} />
              <Text style={styles.brand}>Study Copilot</Text>
            </View>
            <Text style={styles.title}>Build your second brain.</Text>
            <Text style={styles.subtitle}>
              Track study, focus, attendance and placements with an AI coach who actually remembers you.
            </Text>

            <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
              <View>
                <Text style={styles.label}>Your name</Text>
                <TextInput
                  testID="register-name-input"
                  style={styles.input}
                  placeholder="Nikhil Kumar"
                  placeholderTextColor={colors.textTertiary}
                  value={name}
                  onChangeText={setName}
                />
              </View>
              <View>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  testID="register-email-input"
                  style={styles.input}
                  placeholder="you@college.edu"
                  placeholderTextColor={colors.textTertiary}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                />
              </View>
              <View>
                <Text style={styles.label}>Password</Text>
                <TextInput
                  testID="register-password-input"
                  style={styles.input}
                  placeholder="At least 6 characters"
                  placeholderTextColor={colors.textTertiary}
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </View>

              {error ? (
                <Text style={styles.error} testID="register-error">
                  {error}
                </Text>
              ) : null}

              <Button
                title="Create account"
                onPress={onSubmit}
                loading={loading}
                testID="register-submit-button"
              />

              <View style={styles.footer}>
                <Text style={styles.footerText}>Already have an account? </Text>
                <Link href="/(auth)/login" asChild>
                  <Pressable testID="goto-login-link">
                    <Text style={styles.footerLink}>Sign in</Text>
                  </Pressable>
                </Link>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.screenPad, paddingTop: spacing.xl },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: spacing.xxl },
  logoDot: { width: 14, height: 14, borderRadius: 4, backgroundColor: colors.primary },
  brand: { ...type.h4, fontFamily: fonts.headingBold },
  title: { ...type.h1, marginTop: spacing.md },
  subtitle: { ...type.bodyLg, color: colors.textSecondary, marginTop: spacing.sm, maxWidth: 320 },
  label: { ...type.caption, marginBottom: 8, color: colors.textSecondary },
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
  error: { color: colors.error, fontFamily: fonts.bodyMedium, fontSize: 13 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.md },
  footerText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 14 },
  footerLink: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 14 },
});
