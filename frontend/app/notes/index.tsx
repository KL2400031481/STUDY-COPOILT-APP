import { Ionicons } from "@expo/vector-icons";
import { Link, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { Button, Card } from "@/src/components/UI";
import ScreenHeader from "@/src/components/ScreenHeader";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface Note {
  note_id: string;
  title: string;
  content: string;
  subject_name?: string | null;
  updated_at: string;
}

export default function NotesList() {
  const router = useRouter();
  const [items, setItems] = useState<Note[]>([]);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");

  const load = useCallback(async () => {
    const data = await api.get<{ items: Note[] }>("/notes");
    setItems(data.items);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const create = async () => {
    if (!title.trim()) return;
    const res = await api.post<{ item: Note }>("/notes", { title: title.trim(), content: "" });
    setTitle("");
    setCreating(false);
    router.push(`/notes/${res.item.note_id}`);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader
        title="Notes & Flashcards"
        subtitle="Type a note, then let AI build your flashcards."
        right={
          <Pressable onPress={() => setCreating(true)} style={styles.addBtn} testID="add-note-button">
            <Ionicons name="add" size={22} color="#fff" />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.body} testID="notes-screen">
        {items.length === 0 ? (
          <Card>
            <Text style={styles.muted}>No notes yet. Tap + to add your first one.</Text>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {items.map((n) => (
              <Link key={n.note_id} href={`/notes/${n.note_id}`} asChild>
                <Pressable testID={`note-${n.note_id}`}>
                  <Card style={styles.row}>
                    <View style={styles.noteDot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.noteTitle} numberOfLines={1}>{n.title}</Text>
                      <Text style={styles.noteMeta} numberOfLines={1}>
                        {n.content ? n.content.slice(0, 60) : "Empty note"} • {n.updated_at.slice(0, 10)}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                  </Card>
                </Pressable>
              </Link>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={creating} transparent animationType="slide" onRequestClose={() => setCreating(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setCreating(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={[type.h3, { marginBottom: spacing.md }]}>New note</Text>
            <TextInput
              testID="new-note-title"
              style={styles.input}
              placeholder="Note title"
              placeholderTextColor={colors.textTertiary}
              value={title}
              onChangeText={setTitle}
              autoFocus
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: spacing.md }}>
              <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={() => setCreating(false)} />
              <Button title="Create" onPress={create} style={{ flex: 1 }} testID="create-note" />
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
  noteDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.secondary },
  noteTitle: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 15 },
  noteMeta: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginTop: 2 },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  input: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14, color: colors.text, fontFamily: fonts.body, fontSize: 15 },
});
