import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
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
import { Button, Card, Chip, Section } from "@/src/components/UI";
import ScreenHeader from "@/src/components/ScreenHeader";
import { colors, fonts, radius, spacing, type } from "@/src/theme";

type Tab = "resume" | "coding" | "mock";

interface Resume {
  headline?: string;
  summary?: string;
  skills?: string[];
  projects?: { name: string; stack?: string; link?: string; bullets?: string[] }[];
  links?: { github?: string; linkedin?: string; portfolio?: string };
}

interface CodingLog {
  log_id: string;
  title: string;
  platform: string;
  difficulty: "easy" | "medium" | "hard";
  status: string;
  solved_at: string;
}

interface Msg {
  message_id: string;
  role: "user" | "assistant";
  content: string;
}

const TOPICS = ["DSA", "System Design", "HR", "Behavioural"] as const;

export default function PlacementHub() {
  const [tab, setTab] = useState<Tab>("resume");

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Placement Hub" subtitle="Resume • Coding • Mock interview" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabRow}
        style={styles.tabScroll}
      >
        {(["resume", "coding", "mock"] as Tab[]).map((t) => (
          <Chip
            key={t}
            label={t === "mock" ? "Mock Interview" : t[0].toUpperCase() + t.slice(1)}
            selected={tab === t}
            onPress={() => setTab(t)}
            testID={`placement-tab-${t}`}
          />
        ))}
      </ScrollView>

      {tab === "resume" ? <ResumeView /> : null}
      {tab === "coding" ? <CodingView /> : null}
      {tab === "mock" ? <MockInterviewView /> : null}
    </SafeAreaView>
  );
}

// ---------------- Resume tab ----------------
function ResumeView() {
  const [resume, setResume] = useState<Resume | null>(null);
  const [headline, setHeadline] = useState("");
  const [summary, setSummary] = useState("");
  const [skills, setSkills] = useState("");
  const [github, setGithub] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api.get<{ resume: Resume }>("/resume");
    setResume(r.resume || null);
    setHeadline(r.resume?.headline || "");
    setSummary(r.resume?.summary || "");
    setSkills((r.resume?.skills || []).join(", "));
    setGithub(r.resume?.links?.github || "");
    setLinkedin(r.resume?.links?.linkedin || "");
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.put<{ resume: Resume }>("/resume", {
        headline,
        summary,
        skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
        links: { github, linkedin },
      });
      setResume(r.resume);
      setSavedAt(new Date().toLocaleTimeString());
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.body} testID="resume-view">
      <Card>
        <Text style={styles.cardTitle}>Resume basics</Text>
        <Text style={styles.label}>Headline</Text>
        <TextInput
          testID="resume-headline"
          style={styles.input}
          placeholder="CSE student • Full-stack • Open to placements"
          placeholderTextColor={colors.textTertiary}
          value={headline}
          onChangeText={setHeadline}
        />
        <Text style={styles.label}>Summary</Text>
        <TextInput
          testID="resume-summary"
          style={[styles.input, styles.multiline]}
          placeholder="2-3 sentences about you, your strengths, what you want to build."
          placeholderTextColor={colors.textTertiary}
          value={summary}
          onChangeText={setSummary}
          multiline
        />
        <Text style={styles.label}>Skills (comma separated)</Text>
        <TextInput
          testID="resume-skills"
          style={styles.input}
          placeholder="Python, React, FastAPI, MongoDB"
          placeholderTextColor={colors.textTertiary}
          value={skills}
          onChangeText={setSkills}
        />
        <Text style={styles.label}>GitHub</Text>
        <TextInput
          testID="resume-github"
          style={styles.input}
          placeholder="https://github.com/yourname"
          placeholderTextColor={colors.textTertiary}
          value={github}
          onChangeText={setGithub}
          autoCapitalize="none"
        />
        <Text style={styles.label}>LinkedIn</Text>
        <TextInput
          testID="resume-linkedin"
          style={styles.input}
          placeholder="https://linkedin.com/in/yourname"
          placeholderTextColor={colors.textTertiary}
          value={linkedin}
          onChangeText={setLinkedin}
          autoCapitalize="none"
        />
        <Button
          title={savedAt ? `Saved ${savedAt}` : "Save resume"}
          onPress={save}
          loading={saving}
          testID="save-resume"
          style={{ marginTop: spacing.md }}
        />
      </Card>
    </ScrollView>
  );
}

// ---------------- Coding tracker ----------------
function CodingView() {
  const [items, setItems] = useState<CodingLog[]>([]);
  const [stats, setStats] = useState<{ total: number; solved: number; by_difficulty: Record<string, number> } | null>(null);
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("leetcode");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      api.get<{ items: CodingLog[] }>("/coding-logs"),
      api.get<{ total: number; solved: number; by_difficulty: Record<string, number> }>("/coding-logs/stats"),
    ]);
    setItems(a.items);
    setStats(b);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const add = async () => {
    if (!title.trim()) return;
    await api.post("/coding-logs", { title: title.trim(), platform, difficulty, status: "solved" });
    setTitle("");
    load();
  };

  const remove = async (id: string) => {
    await api.del(`/coding-logs/${id}`);
    load();
  };

  const diffColor: Record<string, string> = {
    easy: colors.success,
    medium: colors.warning,
    hard: colors.error,
  };

  return (
    <ScrollView contentContainerStyle={styles.body} testID="coding-view">
      {stats ? (
        <View style={styles.statsRow}>
          <StatTile label="Solved" value={String(stats.solved)} color={colors.success} />
          <StatTile label="Easy" value={String(stats.by_difficulty.easy)} color={colors.success} />
          <StatTile label="Medium" value={String(stats.by_difficulty.medium)} color={colors.warning} />
          <StatTile label="Hard" value={String(stats.by_difficulty.hard)} color={colors.error} />
        </View>
      ) : null}

      <Card style={{ marginTop: spacing.md }}>
        <Text style={styles.cardTitle}>Log a problem</Text>
        <TextInput
          testID="coding-title"
          style={styles.input}
          placeholder="Two Sum / Median of Two Arrays"
          placeholderTextColor={colors.textTertiary}
          value={title}
          onChangeText={setTitle}
        />
        <Text style={styles.label}>Platform</Text>
        <View style={styles.chipsInline}>
          {["leetcode", "codeforces", "hackerrank", "other"].map((p) => (
            <Chip key={p} label={p} selected={platform === p} onPress={() => setPlatform(p)} testID={`platform-${p}`} />
          ))}
        </View>
        <Text style={styles.label}>Difficulty</Text>
        <View style={styles.chipsInline}>
          {(["easy", "medium", "hard"] as const).map((d) => (
            <Chip key={d} label={d} selected={difficulty === d} onPress={() => setDifficulty(d)} testID={`diff-${d}`} />
          ))}
        </View>
        <Button title="Log solved" onPress={add} testID="add-coding-log" style={{ marginTop: spacing.md }} />
      </Card>

      <Section title="Recent">
        {items.length === 0 ? (
          <Card><Text style={styles.muted}>No problems logged yet.</Text></Card>
        ) : (
          <View style={{ gap: 8 }}>
            {items.slice(0, 20).map((it) => (
              <Card key={it.log_id} style={styles.row} testID={`log-${it.log_id}`}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{it.title}</Text>
                  <Text style={styles.rowMeta}>{it.platform} • {it.solved_at.slice(0, 10)}</Text>
                </View>
                <View style={[styles.diffPill, { backgroundColor: diffColor[it.difficulty] + "22" }]}>
                  <Text style={[styles.diffText, { color: diffColor[it.difficulty] }]}>{it.difficulty}</Text>
                </View>
                <Pressable onPress={() => remove(it.log_id)} testID={`del-log-${it.log_id}`}>
                  <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
                </Pressable>
              </Card>
            ))}
          </View>
        )}
      </Section>
    </ScrollView>
  );
}

// ---------------- Mock interview ----------------
function MockInterviewView() {
  const [topic, setTopic] = useState<typeof TOPICS[number]>("DSA");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<Msg>>(null);

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || sending) return;
    setInput("");
    const tmp: Msg = { message_id: `tmp-${Date.now()}`, role: "user", content };
    setMessages((m) => [...m, tmp]);
    setSending(true);
    try {
      const res = await api.post<{ user_message: Msg; ai_message: Msg }>("/ai/mock-interview", { topic, message: content });
      setMessages((m) => [...m.filter((x) => x.message_id !== tmp.message_id), res.user_message, res.ai_message]);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    } catch (e) {
      setMessages((m) => [...m, { message_id: `err-${Date.now()}`, role: "assistant", content: "Couldn't reach the interviewer. Try again." }]);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ flex: 1 }} testID="mock-view">
      <View style={[styles.chipsInline, { paddingHorizontal: spacing.screenPad }]}>
        {TOPICS.map((t) => (
          <Chip key={t} label={t} selected={topic === t} onPress={() => { setTopic(t); setMessages([]); }} testID={`topic-${t.toLowerCase().replace(/\s+/g, "-")}`} />
        ))}
      </View>

      {messages.length === 0 ? (
        <View style={styles.mockEmpty}>
          <View style={styles.mockIcon}>
            <Ionicons name="briefcase" size={26} color={colors.primary} />
          </View>
          <Text style={styles.mockTitle}>Ready when you are.</Text>
          <Text style={styles.mockSub}>Tap a starter or type your first answer.</Text>
          <View style={{ gap: 10, marginTop: spacing.lg, width: "100%" }}>
            {["Start the interview", "Ask me a medium DSA question", "Quiz me on system design basics"].map((s) => (
              <Pressable key={s} onPress={() => send(s)} style={styles.mockSuggestion} testID={`mock-suggest-${s.slice(0, 8).toLowerCase().replace(/\s+/g, "-")}`}>
                <Text style={styles.mockSuggestionText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.message_id}
          contentContainerStyle={styles.mockList}
          renderItem={({ item }) => (
            <View style={[styles.bubble, item.role === "user" ? styles.userBubble : styles.aiBubble]} testID={`mock-msg-${item.role}`}>
              <Text style={[styles.bubbleText, item.role === "user" && { color: "#fff" }]}>{item.content}</Text>
            </View>
          )}
        />
      )}

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}>
        <View style={styles.composer}>
          <TextInput
            testID="mock-input"
            style={styles.composerInput}
            placeholder="Your answer…"
            placeholderTextColor={colors.textTertiary}
            value={input}
            onChangeText={setInput}
            multiline
            editable={!sending}
          />
          <Pressable onPress={() => send()} disabled={sending || !input.trim()} style={[styles.sendBtn, (sending || !input.trim()) && { opacity: 0.5 }]} testID="mock-send">
            {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="arrow-up" size={20} color="#fff" />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function StatTile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenPad, paddingBottom: 100 },
  tabScroll: { height: 56 },
  tabRow: { paddingHorizontal: spacing.screenPad, gap: 8, alignItems: "center", height: 56 },
  cardTitle: { ...type.h4, marginBottom: spacing.md },
  label: { ...type.caption, color: colors.textSecondary, marginTop: spacing.md, marginBottom: 6 },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
  },
  multiline: { minHeight: 80, textAlignVertical: "top", paddingTop: 12 },
  chipsInline: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statsRow: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 12, alignItems: "center" },
  statValue: { fontFamily: fonts.headingBold, fontSize: 22 },
  statLabel: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 11, marginTop: 2, textTransform: "uppercase", letterSpacing: 0.4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowTitle: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 14 },
  rowMeta: { fontFamily: fonts.body, color: colors.textTertiary, fontSize: 12, marginTop: 2 },
  diffPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  diffText: { fontFamily: fonts.bodyBold, fontSize: 11, textTransform: "capitalize" },
  muted: { fontFamily: fonts.body, color: colors.textSecondary, fontSize: 14 },
  mockEmpty: { flex: 1, padding: spacing.screenPad, alignItems: "center", justifyContent: "center" },
  mockIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(255,59,48,0.12)", alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  mockTitle: { ...type.h3, textAlign: "center" },
  mockSub: { ...type.body, color: colors.textSecondary, textAlign: "center", marginTop: 4 },
  mockSuggestion: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingVertical: 14, paddingHorizontal: 16 },
  mockSuggestionText: { fontFamily: fonts.bodyMedium, color: colors.text, fontSize: 14 },
  mockList: { padding: spacing.screenPad, gap: 10, paddingBottom: 100 },
  bubble: { maxWidth: "85%", padding: 14 },
  userBubble: { alignSelf: "flex-end", backgroundColor: colors.primary, borderTopRightRadius: 4, borderTopLeftRadius: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  aiBubble: { alignSelf: "flex-start", backgroundColor: colors.surfaceElevated, borderTopLeftRadius: 4, borderTopRightRadius: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, borderWidth: 1, borderColor: colors.border },
  bubbleText: { fontFamily: fonts.body, color: colors.text, fontSize: 15, lineHeight: 22 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 10, padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  composerInput: { flex: 1, minHeight: 44, maxHeight: 120, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, color: colors.text, fontFamily: fonts.body, fontSize: 15 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
});
