import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import api from "@/src/api/client";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

interface Msg {
  message_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

const SUGGESTIONS = [
  "Why was today unproductive?",
  "How should I prep for tomorrow?",
  "Am I ready for placements?",
  "What habit should I improve?",
];

export default function CoachScreen() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const listRef = useRef<FlatList<Msg>>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ messages: Msg[] }>("/ai/chat/history");
      setMessages(data.messages);
    } catch (e) {
      // ignore
    } finally {
      setLoaded(true);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || sending) return;
    setInput("");
    // optimistic user bubble
    const tempUser: Msg = {
      message_id: `tmp-${Date.now()}`,
      role: "user",
      content,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, tempUser]);
    setSending(true);
    try {
      const res = await api.post<{ user_message: Msg; ai_message: Msg }>("/ai/chat", { message: content });
      setMessages((m) => {
        const without = m.filter((x) => x.message_id !== tempUser.message_id);
        return [...without, res.user_message, res.ai_message];
      });
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (e: any) {
      setMessages((m) => [
        ...m,
        {
          message_id: `err-${Date.now()}`,
          role: "assistant",
          content: "Sorry, I couldn't respond just now. Try again in a moment.",
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const clearChat = async () => {
    await api.del("/ai/chat/history");
    setMessages([]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>AI Coach</Text>
          <Text style={styles.sub}>Powered by Claude Sonnet 4.5 • remembers your context</Text>
        </View>
        <Pressable onPress={clearChat} style={styles.clearBtn} testID="clear-chat-button">
          <Ionicons name="refresh" size={18} color={colors.text} />
        </Pressable>
      </View>

      {!loaded ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : messages.length === 0 ? (
        <View style={styles.empty} testID="coach-empty">
          <View style={styles.sparkBubble}>
            <Ionicons name="sparkles" size={26} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Reflect, plan or vent.</Text>
          <Text style={styles.emptySub}>Pick a prompt below or type your own.</Text>
          <View style={styles.suggestionWrap}>
            {SUGGESTIONS.map((s) => (
              <Pressable
                key={s}
                onPress={() => send(s)}
                style={styles.suggestion}
                testID={`coach-suggestion-${s.slice(0, 12).replace(/\s+/g, "-").toLowerCase()}`}
              >
                <Text style={styles.suggestionText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.message_id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View
              style={[
                styles.bubble,
                item.role === "user" ? styles.userBubble : styles.aiBubble,
              ]}
              testID={`msg-${item.role}`}
            >
              <Text style={[styles.bubbleText, item.role === "user" && { color: "#fff" }]}>
                {item.content}
              </Text>
            </View>
          )}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        />
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <View style={styles.composer}>
          <TextInput
            testID="coach-input"
            style={styles.composerInput}
            placeholder="Ask your AI coach anything…"
            placeholderTextColor={colors.textTertiary}
            value={input}
            onChangeText={setInput}
            multiline
            editable={!sending}
          />
          <Pressable
            onPress={() => send()}
            disabled={sending || !input.trim()}
            style={[styles.sendBtn, (sending || !input.trim()) && { opacity: 0.5 }]}
            testID="coach-send-button"
          >
            {sending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Ionicons name="arrow-up" size={20} color="#fff" />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
    paddingBottom: spacing.sm,
    gap: 12,
  },
  title: { ...type.h1 },
  sub: { ...type.bodySm, color: colors.textSecondary, marginTop: 2 },
  clearBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    flex: 1,
    paddingHorizontal: spacing.screenPad,
    alignItems: "center",
    justifyContent: "center",
  },
  sparkBubble: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: "rgba(255,59,48,0.12)",
    alignItems: "center", justifyContent: "center", marginBottom: spacing.md,
  },
  emptyTitle: { ...type.h3, textAlign: "center" },
  emptySub: { ...type.body, color: colors.textSecondary, textAlign: "center", marginTop: 4 },
  suggestionWrap: { gap: 10, marginTop: spacing.lg, width: "100%" },
  suggestion: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  suggestionText: { fontFamily: fonts.bodyMedium, color: colors.text, fontSize: 14 },
  list: { padding: spacing.screenPad, gap: 10, paddingBottom: 100 },
  bubble: { maxWidth: "85%", padding: 14 },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
    borderTopRightRadius: 4,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  aiBubble: {
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleText: { fontFamily: fonts.body, color: colors.text, fontSize: 15, lineHeight: 22 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
  },
});
