import { Ionicons } from "@expo/vector-icons";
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

export default function Login() {
  const { signIn, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError("Email and password are required.");
      return;
    }
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      router.replace("/");
    } catch (e: any) {
      setError(e?.message || "Login failed");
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
          <View testID="login-screen">
            <View style={styles.brandRow}>
              <View style={styles.logoDot} />
              <Text style={styles.brand}>Study Copilot</Text>
            </View>

            <Text style={styles.title}>Welcome back.</Text>
            <Text style={styles.subtitle}>
              Your second brain for study, focus and placements.
            </Text>

            <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
              <View>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  testID="login-email-input"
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
                  testID="login-password-input"
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textTertiary}
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </View>

              {error ? (
                <Text style={styles.error} testID="login-error">
                  {error}
                </Text>
              ) : null}

              <Button
                title="Sign in"
                onPress={onSubmit}
                loading={loading}
                testID="login-submit-button"
              />

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              <Pressable
                onPress={signInWithGoogle}
                style={({ pressed }) => [styles.googleBtn, pressed && { opacity: 0.8 }]}
                testID="login-google-button"
              >
                <Ionicons name="logo-google" size={18} color={colors.text} />
                <Text style={styles.googleText}>Continue with Google</Text>
              </Pressable>

              <View style={styles.footer}>
                <Text style={styles.footerText}>New here? </Text>
                <Link href="/(auth)/register" asChild>
                  <Pressable testID="goto-register-link">
                    <Text style={styles.footerLink}>Create an account</Text>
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
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: spacing.sm },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { color: colors.textTertiary, fontFamily: fonts.body, fontSize: 12 },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  googleText: { ...type.button, color: colors.text },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.md },
  footerText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 14 },
  footerLink: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 14 },
});
