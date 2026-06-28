import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Button, Card, Chip, Section } from "@/src/components/UI";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface Assignment {
  assignment_id: string;
  title: string;
  description?: string | null;
  subject_name?: string | null;
  due_date: string;
  priority: "low" | "medium" | "high";
  status: "pending" | "done";
}

const FILTERS = ["All", "Pending", "Done"] as const;
type Filter = (typeof FILTERS)[number];

export default function TasksScreen() {
  const [items, setItems] = useState<Assignment[]>([]);
  const [filter, setFilter] = useState<Filter>("Pending");
  const [adding, setAdding] = useState(false);

  // Form
  const [title, setTitle] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [dueDate, setDueDate] = useState(""); // YYYY-MM-DD
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");

  const load = useCallback(async () => {
    const data = await api.get<{ items: Assignment[] }>("/assignments");
    setItems(data.items);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = async (id: string) => {
    await api.post(`/assignments/${id}/toggle`);
    load();
  };

  const remove = async (id: string) => {
    await api.del(`/assignments/${id}`);
    load();
  };

  const save = async () => {
    if (!title.trim() || !dueDate.trim()) return;
    await api.post("/assignments", {
      title: title.trim(),
      subject_name: subjectName.trim() || undefined,
      due_date: dueDate.trim(),
      priority,
      status: "pending",
    });
    setTitle("");
    setSubjectName("");
    setDueDate("");
    setPriority("medium");
    setAdding(false);
    load();
  };

  const filtered = items.filter((a) => {
    if (filter === "Pending") return a.status !== "done";
    if (filter === "Done") return a.status === "done";
    return true;
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Tasks</Text>
          <Text style={styles.sub}>Capture every deadline before it captures you.</Text>
        </View>
        <Pressable style={styles.addBtn} onPress={() => setAdding(true)} testID="add-task-button">
          <Ionicons name="add" size={22} color="#fff" />
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
      >
        {FILTERS.map((f) => (
          <Chip
            key={f}
            label={f}
            selected={filter === f}
            onPress={() => setFilter(f)}
            testID={`filter-${f.toLowerCase()}`}
          />
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.list} testID="tasks-list">
        {filtered.length === 0 ? (
          <Card>
            <Text style={styles.muted}>Nothing here. Tap + to add an assignment.</Text>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {filtered.map((a) => (
              <Card key={a.assignment_id} style={styles.row} testID={`task-${a.assignment_id}`}>
                <Pressable
                  onPress={() => toggle(a.assignment_id)}
                  style={[styles.check, a.status === "done" && styles.checkOn]}
                  testID={`task-toggle-${a.assignment_id}`}
                >
                  {a.status === "done" ? (
                    <Ionicons name="checkmark" size={16} color="#fff" />
                  ) : null}
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.taskTitle, a.status === "done" && { color: colors.textTertiary, textDecorationLine: "line-through" }]}
                    numberOfLines={2}
                  >
                    {a.title}
                  </Text>
                  <Text style={styles.taskMeta}>
                    {a.subject_name ? `${a.subject_name} • ` : ""}Due {a.due_date.slice(0, 10)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.priorityTag,
                    {
                      backgroundColor:
                        a.priority === "high"
                          ? "rgba(255,59,48,0.15)"
                          : a.priority === "low"
                          ? "rgba(52,199,89,0.15)"
                          : "rgba(255,183,3,0.15)",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.priorityText,
                      {
                        color:
                          a.priority === "high"
                            ? colors.primary
                            : a.priority === "low"
                            ? colors.success
                            : colors.warning,
                      },
                    ]}
                  >
                    {a.priority}
                  </Text>
                </View>
                <Pressable onPress={() => remove(a.assignment_id)} testID={`task-del-${a.assignment_id}`}>
                  <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
                </Pressable>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <Pressable style={styles.modalBackdrop} onPress={() => setAdding(false)}>
            <Pressable style={styles.modalCard} onPress={() => {}}>
              <ScrollView keyboardShouldPersistTaps="handled">
                <Text style={[type.h3, { marginBottom: spacing.md }]}>New assignment</Text>
                <TextInput
                  testID="new-task-title"
                  style={styles.input}
                  placeholder="Title"
                  placeholderTextColor={colors.textTertiary}
                  value={title}
                  onChangeText={setTitle}
                />
                <View style={{ height: 12 }} />
                <TextInput
                  testID="new-task-subject"
                  style={styles.input}
                  placeholder="Subject (optional)"
                  placeholderTextColor={colors.textTertiary}
                  value={subjectName}
                  onChangeText={setSubjectName}
                />
                <View style={{ height: 12 }} />
                <TextInput
                  testID="new-task-due"
                  style={styles.input}
                  placeholder="Due date (YYYY-MM-DD)"
                  placeholderTextColor={colors.textTertiary}
                  value={dueDate}
                  onChangeText={setDueDate}
                  autoCapitalize="none"
                />
                <View style={{ height: 12 }} />
                <Text style={styles.label}>Priority</Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                  {(["low", "medium", "high"] as const).map((p) => (
                    <Chip
                      key={p}
                      label={p[0].toUpperCase() + p.slice(1)}
                      selected={priority === p}
                      onPress={() => setPriority(p)}
                      testID={`priority-${p}`}
                    />
                  ))}
                </View>
                <View style={{ flexDirection: "row", gap: 10, marginTop: spacing.lg }}>
                  <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={() => setAdding(false)} />
                  <Button title="Save" onPress={save} style={{ flex: 1 }} testID="save-task-button" />
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.screenPad,
    paddingTop: spacing.md,
    gap: 12,
  },
  title: { ...type.h1 },
  sub: { ...type.bodyLg, color: colors.textSecondary, marginTop: 2 },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  chipScroll: { height: 56 },
  chipRow: {
    paddingHorizontal: spacing.screenPad,
    gap: 8,
    alignItems: "center",
    height: 56,
  },
  list: { padding: spacing.screenPad, paddingTop: 0, paddingBottom: 100 },
  muted: { fontFamily: fonts.body, fontSize: 14, color: colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: colors.success, borderColor: colors.success },
  taskTitle: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 15 },
  taskMeta: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginTop: 2 },
  priorityTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  priorityText: { fontFamily: fonts.bodyBold, fontSize: 11, textTransform: "capitalize" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxHeight: "85%",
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
  label: { ...type.caption, color: colors.textSecondary },
});
