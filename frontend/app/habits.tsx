import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Button, Card } from "@/src/components/UI";
import ScreenHeader from "@/src/components/ScreenHeader";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface Habit {
  habit_id: string;
  name: string;
  done_today: boolean;
  streak: number;
  checkins_count: number;
}

export default function HabitsScreen() {
  const [items, setItems] = useState<Habit[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    const data = await api.get<{ items: Habit[] }>("/habits");
    setItems(data.items);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = async (h: Habit) => {
    await api.post("/habits/checkin", { habit_id: h.habit_id });
    load();
  };

  const create = async () => {
    if (!name.trim()) return;
    await api.post("/habits", { name: name.trim(), target_per_week: 7 });
    setName("");
    setAdding(false);
    load();
  };

  const remove = async (id: string) => {
    await api.del(`/habits/${id}`);
    load();
  };

  const completedToday = items.filter((h) => h.done_today).length;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader
        title="Habits"
        subtitle={`${completedToday}/${items.length} done today`}
        right={
          <Pressable onPress={() => setAdding(true)} style={styles.addBtn} testID="add-habit-button">
            <Ionicons name="add" size={22} color="#fff" />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.body} testID="habits-screen">
        {items.length === 0 ? (
          <Card>
            <Text style={styles.muted}>No habits yet. Start small — try &quot;Drink water&quot; or &quot;Read 10 pages&quot;.</Text>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {items.map((h) => (
              <Card key={h.habit_id} style={styles.row} testID={`habit-${h.habit_id}`}>
                <Pressable
                  onPress={() => toggle(h)}
                  style={[styles.check, h.done_today && styles.checkOn]}
                  testID={`habit-toggle-${h.habit_id}`}
                >
                  {h.done_today ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, h.done_today && { color: colors.success }]}>{h.name}</Text>
                  <Text style={styles.meta}>
                    <Ionicons name="flame" size={11} color={h.streak > 0 ? "#FF6A00" : colors.textTertiary} />
                    {"  "}
                    {h.streak} day streak • {h.checkins_count} total
                  </Text>
                </View>
                <Pressable onPress={() => remove(h.habit_id)} testID={`habit-del-${h.habit_id}`}>
                  <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
                </Pressable>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setAdding(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={[type.h3, { marginBottom: spacing.md }]}>New habit</Text>
            <TextInput
              testID="new-habit-name"
              style={styles.input}
              placeholder="e.g. 30 min walk"
              placeholderTextColor={colors.textTertiary}
              value={name}
              onChangeText={setName}
              autoFocus
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: spacing.md }}>
              <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={() => setAdding(false)} />
              <Button title="Add" onPress={create} style={{ flex: 1 }} testID="save-habit" />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenPad, paddingBottom: 100 },
  addBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.success, borderColor: colors.success },
  name: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 15 },
  meta: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginTop: 4 },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  input: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14, color: colors.text, fontFamily: fonts.body, fontSize: 15 },
});
