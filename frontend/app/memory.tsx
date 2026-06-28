import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { useAuth } from "@/src/auth/AuthContext";
import { Button, Card, Section } from "@/src/components/UI";
import ScreenHeader from "@/src/components/ScreenHeader";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface MemoryItem {
  memory_id: string;
  content: string;
  category?: string;
  created_at?: string;
}

const PRESETS = [
  "I prefer studying after 7pm",
  "I'm aiming for a SDE role at a product company",
  "I get easily distracted by social media",
  "I'm strong in Python, weak in DBMS",
];

export default function MemoryScreen() {
  const { user, setUser } = useAuth();
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [enabled, setEnabled] = useState(user?.memory_enabled !== false);
  const [content, setContent] = useState("");

  const load = useCallback(async () => {
    const data = await api.get<{ items: MemoryItem[]; memory_enabled: boolean }>("/memory");
    setItems(data.items);
    setEnabled(data.memory_enabled);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = async (v: boolean) => {
    setEnabled(v);
    const res = await api.put<{ user: any }>("/profile", { memory_enabled: v });
    setUser(res.user);
  };

  const add = async (text?: string) => {
    const t = (text ?? content).trim();
    if (!t) return;
    await api.post("/memory", { content: t, category: "general" });
    setContent("");
    load();
  };

  const remove = async (id: string) => {
    await api.del(`/memory/${id}`);
    load();
  };

  const clearAll = async () => {
    await api.del("/memory");
    load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="AI Memory" subtitle="Privacy Center — you control what Copilot remembers." />
      <ScrollView contentContainerStyle={styles.body} testID="memory-screen">
        <Card style={styles.toggleCard} testID="memory-toggle-card">
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>AI memory</Text>
            <Text style={styles.toggleSub}>
              When on, Copilot uses these notes in your plans and chats.
            </Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={toggle}
            trackColor={{ true: colors.success, false: colors.border }}
            thumbColor="#fff"
            testID="memory-toggle"
          />
        </Card>

        <Card style={{ marginTop: spacing.md }}>
          <Text style={styles.cardTitle}>Add a memory</Text>
          <TextInput
            testID="memory-input"
            style={styles.input}
            placeholder="e.g. I do my best work between 8-10pm"
            placeholderTextColor={colors.textTertiary}
            value={content}
            onChangeText={setContent}
            multiline
          />
          <Button title="Save memory" onPress={() => add()} testID="save-memory" style={{ marginTop: spacing.md }} />
          <Text style={styles.suggestLabel}>Quick add</Text>
          <View style={styles.suggestWrap}>
            {PRESETS.map((p) => (
              <Pressable key={p} onPress={() => add(p)} style={styles.suggest} testID={`mem-preset-${p.slice(0, 8).toLowerCase().replace(/\s+/g, "-")}`}>
                <Text style={styles.suggestText}>{p}</Text>
              </Pressable>
            ))}
          </View>
        </Card>

        <Section
          title="What Copilot knows"
          action={
            items.length > 0 ? (
              <Pressable onPress={clearAll} testID="clear-memory">
                <Text style={styles.dangerLink}>Clear all</Text>
              </Pressable>
            ) : null
          }
        >
          {items.length === 0 ? (
            <Card><Text style={styles.muted}>Empty. Anything you add lives only on your account.</Text></Card>
          ) : (
            <View style={{ gap: 10 }}>
              {items.map((m) => (
                <Card key={m.memory_id} style={styles.row} testID={`mem-${m.memory_id}`}>
                  <Ionicons name="bookmark" size={16} color={colors.primary} />
                  <Text style={styles.rowText}>{m.content}</Text>
                  <Pressable onPress={() => remove(m.memory_id)} testID={`mem-del-${m.memory_id}`}>
                    <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
                  </Pressable>
                </Card>
              ))}
            </View>
          )}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenPad, paddingBottom: 100 },
  cardTitle: { ...type.h4, marginBottom: spacing.md },
  toggleCard: { flexDirection: "row", alignItems: "center", gap: 12 },
  toggleTitle: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 16 },
  toggleSub: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  input: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, color: colors.text, fontFamily: fonts.body, fontSize: 14, minHeight: 50, textAlignVertical: "top" },
  suggestLabel: { ...type.caption, color: colors.textSecondary, marginTop: spacing.md, marginBottom: 8 },
  suggestWrap: { gap: 8 },
  suggest: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  suggestText: { fontFamily: fonts.bodyMedium, color: colors.text, fontSize: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowText: { flex: 1, fontFamily: fonts.body, color: colors.text, fontSize: 14, lineHeight: 20 },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  dangerLink: { color: colors.error, fontFamily: fonts.bodyBold, fontSize: 13 },
});
