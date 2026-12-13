import { Stack } from 'expo-router';
import { ArrowUp } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { SpringPressable } from '@/components/ui/SpringPressable';
import { Text } from '@/components/ui/Text';
import { useAsk, useSampleQuestions, type Message } from '@/features/assistant/api';
import { useT } from '@/lib/i18n';
import { radius, space, type as typeScale, useColors } from '@/theme';

/** Chat about the user's own spending and about prices where they live. The conversation lasts while the screen is open. */
export default function Assistant() {
  const { t } = useT();
  const c = useColors();
  const ask = useAsk();
  const samples = useSampleQuestions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');

  const request = (all: Message[]) => ask.mutate(all, { onSuccess: (answer) => setMessages([...all, answer]) });
  const send = (text: string) => {
    if (!text.trim() || ask.isPending) return;
    // A question that got no answer is replaced by the new one.
    const answered = messages.at(-1)?.role === 'user' ? messages.slice(0, -1) : messages;
    const all: Message[] = [...answered, { role: 'user', text: text.trim() }];
    setMessages(all);
    setDraft('');
    request(all);
  };
  const canSend = !!draft.trim() && !ask.isPending;

  return (
    <ScreenContainer
      scroll={false}
      contentStyle={styles.content}
      footer={
        <View style={[styles.inputRow, { backgroundColor: c.field }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t('ask.placeholder')}
            accessibilityLabel={t('ask.placeholder')}
            placeholderTextColor={c.textSecondary}
            selectionColor={c.accent}
            maxFontSizeMultiplier={1.6}
            maxLength={500}
            multiline
            style={[typeScale.body, styles.input, { color: c.text }]}
          />
          <SpringPressable
            haptic
            onPress={() => send(draft)}
            disabled={!canSend}
            accessibilityLabel={t('ask.send')}
            style={[styles.send, { backgroundColor: canSend ? c.fill : c.lensRest }]}
          >
            <ArrowUp size={22} color={canSend ? c.onFill : c.textSecondary} strokeWidth={2.2} />
          </SpringPressable>
        </View>
      }
    >
      <Stack.Screen options={{ headerShown: true, title: t('ask.title'), headerShadowVisible: false, headerStyle: { backgroundColor: c.background } }} />
      <ScrollView
        ref={scroll}
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => messages.length > 0 && scroll.current?.scrollToEnd()}
      >
        {messages.length === 0 && (
          <>
            <Text variant="title" accessibilityRole="header">
              {t('ask.heading')}
            </Text>
            <Text color="textSecondary">{t('ask.body')}</Text>
            <View style={styles.samples}>
              {samples.map((q) => (
                <SpringPressable key={q} onPress={() => send(q)} pressedScale={0.985} style={[styles.sample, { backgroundColor: c.surface }]}>
                  <Text variant="callout">{q}</Text>
                </SpringPressable>
              ))}
            </View>
            <Text variant="footnote" color="textSecondary">
              {t('ask.notice')}
            </Text>
          </>
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <View key={i} style={[styles.question, { backgroundColor: c.accentSoft }]}>
              <Text>{m.text}</Text>
            </View>
          ) : (
            <View key={i} style={styles.answer} accessibilityLiveRegion="polite">
              <Text selectable>{m.text}</Text>
              {!!m.sources?.length && (
                <View style={styles.sources}>
                  <Text variant="footnote" color="textSecondary">
                    {t('ask.sources')}
                  </Text>
                  {m.sources.map((s) => (
                    <SpringPressable key={s.uri} accessibilityRole="link" onPress={() => void Linking.openURL(s.uri)} style={styles.source}>
                      <Text variant="footnote" color="accent" numberOfLines={1}>
                        {s.title || t('ask.link')}
                      </Text>
                    </SpringPressable>
                  ))}
                </View>
              )}
            </View>
          ),
        )}
        {ask.isPending && <ActivityIndicator color={c.textSecondary} accessibilityLabel={t('ask.thinking')} style={styles.start} />}
        {ask.isError && (
          <View style={styles.start} accessibilityLiveRegion="polite">
            <Text color="textSecondary">{t('ask.error')}</Text>
            <PrimaryButton title={t('common.retry')} variant="plain" onPress={() => request(messages)} />
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: 0 },
  list: { paddingTop: space.lg, paddingBottom: space.xl, gap: space.lg },
  samples: { gap: space.sm, marginTop: space.sm },
  sample: { minHeight: 52, justifyContent: 'center', paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.lg },
  question: { alignSelf: 'flex-end', maxWidth: '85%', paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.lg },
  answer: { gap: space.sm },
  sources: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md },
  source: { minHeight: 32, justifyContent: 'center', maxWidth: '100%' },
  start: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: 28, padding: 6, marginTop: space.sm },
  input: { flex: 1, minHeight: 44, maxHeight: 130, paddingLeft: space.lg, paddingRight: space.sm, paddingVertical: 10 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
