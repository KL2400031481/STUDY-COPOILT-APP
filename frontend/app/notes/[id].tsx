import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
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

import api from "@/src/api/client";
import { Button, Card, Section } from "@/src/components/UI";
import ScreenHeader from "@/src/components/ScreenHeader";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface Note {
  note_id: string;
  title: string;
  content: string;
}

interface Flashcard {
  card_id: string;
  front: string;
  back: string;
  interval: number;
  next_review: string;
}

export default function NoteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [note, setNote] = useState<Note | null>(null);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [generating, setGenerating] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const saveTimer = useRef<NodeJS.Timeout | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [n, c] = await Promise.all([
      api.get<{ item: Note }>(`/notes/${id}`),
      api.get<{ items: Flashcard[] }>(`/flashcards?note_id=${id}`),
    ]);
    setNote(n.item);
    setCards(c.items);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = useCallback(async (next: Note) => {
    await api.put(`/notes/${next.note_id}`, { title: next.title, content: next.content });
  }, []);

  const onChange = (patch: Partial<Note>) => {
    if (!note) return;
    const next = { ...note, ...patch };
    setNote(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => save(next), 700);
  };

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const generate = async () => {
    if (!note) return;
    setGenerating(true);
    try {
      const res = await api.post<{ items: Flashcard[]; count: number }>("/flashcards/generate", {
        note_id: note.note_id,
        count: 6,
      });
      setCards((prev) => [...prev, ...res.items]);
    } catch (e) {
      // ignore
    } finally {
      setGenerating(false);
    }
  };

  const dueCards = cards.filter((c) => c.next_review <= new Date().toISOString().slice(0, 10));
  const reviewing = dueCards[reviewIdx];

  const rate = async (rating: 0 | 1 | 2 | 3) => {
    if (!reviewing) return;
    await api.post(`/flashcards/${reviewing.card_id}/review`, { rating });
    setShowBack(false);
    if (reviewIdx + 1 >= dueCards.length) {
      // refresh
      await load();
      setReviewIdx(0);
    } else {
      setReviewIdx(reviewIdx + 1);
    }
  };

  const removeCard = async (cid: string) => {
    await api.del(`/flashcards/${cid}`);
    load();
  };

  if (!note) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScreenHeader title="Note" />
        <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Note" subtitle="Auto-saving as you type" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} testID="note-detail">
          <TextInput
            testID="note-title-input"
            style={styles.titleInput}
            value={note.title}
            onChangeText={(v) => onChange({ title: v })}
            placeholder="Title"
            placeholderTextColor={colors.textTertiary}
          />
          <TextInput
            testID="note-content-input"
            style={styles.contentInput}
            value={note.content}
            onChangeText={(v) => onChange({ content: v })}
            placeholder="Write your note here — the longer & clearer, the better the AI flashcards will be."
            placeholderTextColor={colors.textTertiary}
            multiline
          />

          <Section
            title="Flashcards"
            action={
              <Pressable onPress={generate} disabled={generating || !note.content.trim()} testID="generate-flashcards">
                <Text style={[styles.link, (generating || !note.content.trim()) && { opacity: 0.5 }]}>
                  {generating ? "Generating…" : "+ AI Generate"}
                </Text>
              </Pressable>
            }
          >
            {reviewing ? (
              <Card style={{ alignItems: "center" }} testID="flashcard-review">
                <Text style={styles.cardCaption}>Reviewing {reviewIdx + 1} / {dueCards.length}</Text>
                <Text style={styles.cardFront}>{reviewing.front}</Text>
                {showBack ? (
                  <Text style={styles.cardBack}>{reviewing.back}</Text>
                ) : (
                  <Pressable onPress={() => setShowBack(true)} style={styles.revealBtn} testID="reveal-card">
                    <Text style={styles.revealText}>Tap to reveal answer</Text>
                  </Pressable>
                )}
                {showBack ? (
                  <View style={styles.rateRow}>
                    <RateBtn label="Again" color={colors.error} onPress={() => rate(0)} testID="rate-again" />
                    <RateBtn label="Hard" color={colors.warning} onPress={() => rate(1)} testID="rate-hard" />
                    <RateBtn label="Good" color={colors.secondary} onPress={() => rate(2)} testID="rate-good" />
                    <RateBtn label="Easy" color={colors.success} onPress={() => rate(3)} testID="rate-easy" />
                  </View>
                ) : null}
              </Card>
            ) : cards.length === 0 ? (
              <Card>
                <Text style={styles.muted}>
                  Write your note, then tap “AI Generate” to create flashcards automatically.
                </Text>
              </Card>
            ) : (
              <Card>
                <Text style={styles.muted}>All caught up — no cards due right now. {cards.length} total.</Text>
              </Card>
            )}

            {cards.length > 0 ? (
              <View style={{ marginTop: spacing.md, gap: 8 }}>
                {cards.map((c) => (
                  <Card key={c.card_id} style={styles.cardListRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardListFront} numberOfLines={2}>{c.front}</Text>
                      <Text style={styles.cardListMeta}>Next review: {c.next_review}</Text>
                    </View>
                    <Pressable onPress={() => removeCard(c.card_id)} testID={`del-card-${c.card_id}`}>
                      <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
                    </Pressable>
                  </Card>
                ))}
              </View>
            ) : null}
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function RateBtn({ label, color, onPress, testID }: { label: string; color: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} style={[styles.rateBtn, { borderColor: color + "55", backgroundColor: color + "15" }]} testID={testID}>
      <Text style={[styles.rateText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenPad, paddingBottom: 100 },
  titleInput: { fontFamily: fonts.headingBold, fontSize: 26, color: colors.text, paddingVertical: 8 },
  contentInput: { fontFamily: fonts.body, fontSize: 15, color: colors.text, minHeight: 200, textAlignVertical: "top", lineHeight: 22, paddingTop: 0 },
  link: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 13 },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  cardCaption: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.textTertiary, textTransform: "uppercase", letterSpacing: 1 },
  cardFront: { ...type.h3, textAlign: "center", marginTop: spacing.md },
  cardBack: { fontFamily: fonts.body, fontSize: 15, color: colors.text, marginTop: spacing.md, textAlign: "center", lineHeight: 22 },
  revealBtn: { marginTop: spacing.md, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceElevated },
  revealText: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 13 },
  rateRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: spacing.lg },
  rateBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1 },
  rateText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  cardListRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardListFront: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 14 },
  cardListMeta: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginTop: 2 },
});
