import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { deleteRecord, getRecordById, updateRecord } from '@/src/db/repositories/recordRepo';
import type { AppRecord } from '@/src/types/record';

export default function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [record, setRecord] = useState<AppRecord | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getRecordById(id)
      .then((result) => {
        if (!active) return;
        if (!result) {
          setError('This entry could not be found.');
          return;
        }
        setRecord(result);
        setTitle(result.title);
        setContent(result.content);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load this entry.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const save = async () => {
    if (!record || busy) return;
    setBusy(true);
    setError(null);
    try {
      await updateRecord(record.id, { title, content });
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this entry.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!record || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteRecord(record.id);
      router.replace('/(tabs)/records');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this entry.');
      setBusy(false);
    }
  };

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator color="#315C96" /></View>;
  }
  if (!record) {
    return <View style={styles.centered}><Text style={styles.error}>{error ?? 'This entry could not be found.'}</Text></View>;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>LOCAL ENTRY</Text>
      <TextInput
        accessibilityLabel="Entry title"
        autoCapitalize="sentences"
        onChangeText={setTitle}
        placeholder="Title"
        placeholderTextColor="#8A93A2"
        style={styles.titleInput}
        value={title}
      />
      <TextInput
        accessibilityLabel="Entry details"
        multiline
        onChangeText={setContent}
        placeholder="Add details"
        placeholderTextColor="#8A93A2"
        style={styles.contentInput}
        textAlignVertical="top"
        value={content}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={save}
        style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, busy && styles.disabled]}
      >
        <Text style={styles.saveButtonText}>{busy ? 'Saving…' : 'Save entry'}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={remove}
        style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed, busy && styles.disabled]}
      >
        <Text style={styles.deleteButtonText}>{busy ? 'Working…' : 'Delete entry'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F5F7FA' },
  container: { flexGrow: 1, padding: 22, paddingTop: 30, paddingBottom: 36, backgroundColor: '#F5F7FA' },
  eyebrow: { color: '#667085', fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 12 },
  titleInput: { minHeight: 56, padding: 13, borderRadius: 12, borderWidth: 1, borderColor: '#D7DEE8', backgroundColor: '#FFFFFF', color: '#182230', fontSize: 20, fontWeight: '700' },
  contentInput: { minHeight: 190, padding: 13, borderRadius: 12, borderWidth: 1, borderColor: '#D7DEE8', backgroundColor: '#FFFFFF', color: '#344054', fontSize: 14, lineHeight: 21, marginTop: 12 },
  saveButton: { alignItems: 'center', padding: 14, borderRadius: 11, backgroundColor: '#315C96', marginTop: 16 },
  saveButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  deleteButton: { alignItems: 'center', padding: 13, borderRadius: 11, borderWidth: 1, borderColor: '#E5C5C5', backgroundColor: '#FFFFFF', marginTop: 10 },
  deleteButtonText: { color: '#9B2C2C', fontSize: 12, fontWeight: '700' },
  error: { color: '#9B2C2C', fontSize: 12, marginTop: 10 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
