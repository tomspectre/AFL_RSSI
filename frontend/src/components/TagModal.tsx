import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, Modal, ScrollView,
  StyleSheet, Platform, KeyboardAvoidingView, Pressable,
} from 'react-native';
import { COLORS, getSignalColor, getSignalQuality } from '@/src/constants/theme';

const TAGS = [
  'Living Room', 'Kitchen', 'Bedroom', 'Bathroom', 'Hallway',
  'Garage', 'Office', 'Basement', 'Attic', 'Dining Room',
  'Laundry', 'Patio', 'Entryway', 'Closet',
];

interface Props {
  visible: boolean;
  rssi: number;
  onClose: () => void;
  onSave: (tag: string, customTag?: string, notes?: string) => void;
}

export function TagModal({ visible, rssi, onClose, onSave }: Props) {
  const [selectedTag, setSelectedTag] = useState('');
  const [customTag, setCustomTag] = useState('');
  const [notes, setNotes] = useState('');
  const [isCustom, setIsCustom] = useState(false);

  const color = getSignalColor(rssi);
  const canSave = isCustom ? customTag.trim().length > 0 : selectedTag.length > 0;

  const handleSave = () => {
    const tag = isCustom ? 'Custom' : selectedTag;
    const custom = isCustom ? customTag.trim() : undefined;
    onSave(tag, custom, notes.trim() || undefined);
    setSelectedTag('');
    setCustomTag('');
    setNotes('');
    setIsCustom(false);
  };

  const handleClose = () => {
    setSelectedTag('');
    setCustomTag('');
    setNotes('');
    setIsCustom(false);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <Pressable style={styles.overlay} onPress={handleClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardView}
        >
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            {/* RSSI indicator */}
            <View style={styles.rssiRow}>
              <View style={[styles.rssiDot, { backgroundColor: color }]} />
              <Text style={[styles.rssiVal, { color }]}>{rssi} dBm</Text>
              <Text style={[styles.rssiQual, { color }]}>{getSignalQuality(rssi)}</Text>
            </View>

            <Text style={styles.title}>Tag this location</Text>

            <ScrollView style={styles.tagScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.tagGrid}>
                {TAGS.map((tag) => (
                  <TouchableOpacity
                    key={tag}
                    testID={`tag-${tag.toLowerCase().replace(/\s+/g, '-')}`}
                    style={[styles.tagPill, !isCustom && selectedTag === tag && styles.tagActive]}
                    onPress={() => { setSelectedTag(tag); setIsCustom(false); }}
                  >
                    <Text style={[
                      styles.tagText,
                      !isCustom && selectedTag === tag && styles.tagTextActive,
                    ]}>{tag}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  testID="tag-custom-btn"
                  style={[styles.tagPill, isCustom && styles.tagActive]}
                  onPress={() => setIsCustom(true)}
                >
                  <Text style={[styles.tagText, isCustom && styles.tagTextActive]}>+ Custom</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            {isCustom && (
              <TextInput
                testID="custom-tag-input"
                style={styles.input}
                placeholder="Enter custom tag..."
                placeholderTextColor={COLORS.textLight}
                value={customTag}
                onChangeText={setCustomTag}
                autoFocus
              />
            )}

            <TextInput
              testID="notes-input"
              style={styles.input}
              placeholder="Notes (optional)"
              placeholderTextColor={COLORS.textLight}
              value={notes}
              onChangeText={setNotes}
            />

            <View style={styles.btnRow}>
              <TouchableOpacity testID="cancel-tag-btn" style={styles.cancelBtn} onPress={handleClose}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="save-reading-btn"
                style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={!canSave}
              >
                <Text style={styles.saveText}>Save Reading</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: COLORS.overlay, justifyContent: 'flex-end',
  },
  keyboardView: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.white, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 20, paddingBottom: 36, maxHeight: '80%',
  },
  rssiRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16,
    backgroundColor: COLORS.surface, borderRadius: 12, padding: 12,
  },
  rssiDot: { width: 12, height: 12, borderRadius: 6 },
  rssiVal: { fontSize: 22, fontWeight: '800', letterSpacing: -1 },
  rssiQual: { fontSize: 14, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.textMain, marginBottom: 12 },
  tagScroll: { maxHeight: 180 },
  tagGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagPill: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.white,
  },
  tagActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary },
  tagText: { fontSize: 13, fontWeight: '600', color: COLORS.textMain },
  tagTextActive: { color: COLORS.white },
  input: {
    borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15,
    color: COLORS.textMain, marginTop: 12,
  },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  cancelBtn: {
    flex: 1, height: 48, borderRadius: 12, borderWidth: 1.5,
    borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: COLORS.textMain },
  saveBtn: {
    flex: 2, height: 48, borderRadius: 12, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  saveBtnDisabled: { opacity: 0.3 },
  saveText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
});
