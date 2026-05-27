import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput,
  Modal, Alert, ActivityIndicator, RefreshControl, Pressable, Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { COLORS } from '@/src/constants/theme';
import { api } from '@/src/api/client';
import { storage } from '@/src/utils/storage';

interface Project {
  id: string;
  name: string;
  description: string;
  has_floor_plan: boolean;
  reading_count: number;
  created_at: string;
  updated_at: string;
}

export default function ProjectsScreen() {
  const insets = useSafeAreaInsets();
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [list, saved] = await Promise.all([
        api.getProjects(),
        storage.getItem('active_project_id', ''),
      ]);
      setProjects(list);
      if (saved && typeof saved === 'string') setActiveId(saved);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, []);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      const proj = await api.createProject({ name: newName.trim(), description: newDesc.trim() });
      await storage.setItem('active_project_id', proj.id);
      setActiveId(proj.id);
      setShowCreate(false);
      setNewName('');
      setNewDesc('');
      loadData();
    } catch {
      Alert.alert('Error', 'Failed to create project');
    }
  };

  const handleSelect = async (id: string) => {
    await storage.setItem('active_project_id', id);
    setActiveId(id);
  };

  const handleDelete = (id: string, name: string) => {
    Alert.alert('Delete Project', `Delete "${name}" and all its readings?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteProject(id);
            if (activeId === id) {
              await storage.removeItem('active_project_id');
              setActiveId(null);
            }
            loadData();
          } catch {
            Alert.alert('Error', 'Failed to delete');
          }
        },
      },
    ]);
  };

  const handleUpload = async (projectId: string) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.6,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]?.base64) return;
      setUploading(projectId);
      const asset = result.assets[0];
      const dataUri = `data:image/jpeg;base64,${asset.base64}`;
      await api.uploadFloorPlan(projectId, {
        floor_plan_base64: dataUri,
        floor_plan_width: asset.width,
        floor_plan_height: asset.height,
      });
      loadData();
    } catch {
      Alert.alert('Error', 'Failed to upload floor plan');
    } finally {
      setUploading(null);
    }
  };

  const handleExport = async (projectId: string) => {
    setExporting(projectId);
    try {
      const result = await api.exportPDF(projectId);
      const fileUri = FileSystem.documentDirectory + result.filename;
      await FileSystem.writeAsStringAsync(fileUri, result.pdf_base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, { mimeType: 'application/pdf' });
      } else {
        Alert.alert('Success', 'PDF saved to app documents');
      }
    } catch {
      Alert.alert('Error', 'Failed to export PDF');
    } finally {
      setExporting(null);
    }
  };

  const renderProject = ({ item }: { item: Project }) => {
    const isActive = activeId === item.id;
    const date = new Date(item.created_at).toLocaleDateString();
    return (
      <TouchableOpacity
        testID={`project-card-${item.id}`}
        style={[styles.card, isActive && styles.cardActive]}
        onPress={() => handleSelect(item.id)}
        activeOpacity={0.7}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            {isActive && (
              <View style={styles.activeDot} />
            )}
            <Text style={styles.cardTitle} numberOfLines={1}>{item.name}</Text>
          </View>
          <TouchableOpacity
            testID={`delete-project-${item.id}`}
            onPress={() => handleDelete(item.id, item.name)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="trash-outline" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>

        {item.description ? (
          <Text style={styles.cardDesc} numberOfLines={1}>{item.description}</Text>
        ) : null}

        <View style={styles.cardMeta}>
          <View style={styles.metaItem}>
            <Ionicons name={item.has_floor_plan ? 'image' : 'image-outline'} size={14}
              color={item.has_floor_plan ? COLORS.signalStrong : COLORS.textLight} />
            <Text style={styles.metaText}>
              {item.has_floor_plan ? 'Floor plan' : 'No plan'}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="pulse" size={14} color={COLORS.textMuted} />
            <Text style={styles.metaText}>{item.reading_count} readings</Text>
          </View>
          <Text style={styles.metaDate}>{date}</Text>
        </View>

        <View style={styles.cardActions}>
          <TouchableOpacity
            testID={`upload-plan-${item.id}`}
            style={styles.actionBtn}
            onPress={() => handleUpload(item.id)}
            disabled={uploading === item.id}
          >
            {uploading === item.id ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={16} color={COLORS.primary} />
                <Text style={styles.actionText}>
                  {item.has_floor_plan ? 'Replace Plan' : 'Upload Plan'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {item.reading_count > 0 && (
            <TouchableOpacity
              testID={`export-pdf-${item.id}`}
              style={[styles.actionBtn, styles.actionBtnFill]}
              onPress={() => handleExport(item.id)}
              disabled={exporting === item.id}
            >
              {exporting === item.id ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="document-text-outline" size={16} color={COLORS.white} />
                  <Text style={[styles.actionText, { color: COLORS.white }]}>Export PDF</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="projects-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Projects</Text>
        <TouchableOpacity
          testID="create-project-btn"
          style={styles.createBtn}
          onPress={() => setShowCreate(true)}
        >
          <Ionicons name="add" size={20} color={COLORS.white} />
          <Text style={styles.createBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : projects.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="folder-open-outline" size={56} color={COLORS.border} />
          <Text style={styles.emptyTitle}>No Projects</Text>
          <Text style={styles.emptySub}>Create your first project to start{'\n'}mapping WiFi signals</Text>
          <TouchableOpacity
            testID="create-first-project-btn"
            style={styles.emptyBtn}
            onPress={() => setShowCreate(true)}
          >
            <Text style={styles.emptyBtnText}>Create Project</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={projects}
          keyExtractor={(item) => item.id}
          renderItem={renderProject}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={false} onRefresh={loadData} />}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Create project modal */}
      <Modal visible={showCreate} transparent animationType="slide">
        <Pressable style={styles.overlay} onPress={() => setShowCreate(false)}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.keyboardView}
          >
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.sheetTitle}>New Project</Text>
              <TextInput
                testID="project-name-input"
                style={styles.input}
                placeholder="Project name (e.g., Smith Residence)"
                placeholderTextColor={COLORS.textLight}
                value={newName}
                onChangeText={setNewName}
                autoFocus
              />
              <TextInput
                testID="project-desc-input"
                style={styles.input}
                placeholder="Description (optional)"
                placeholderTextColor={COLORS.textLight}
                value={newDesc}
                onChangeText={setNewDesc}
              />
              <View style={styles.sheetBtns}>
                <TouchableOpacity
                  testID="cancel-create-btn"
                  style={styles.sheetCancelBtn}
                  onPress={() => { setShowCreate(false); setNewName(''); setNewDesc(''); }}
                >
                  <Text style={styles.sheetCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="confirm-create-btn"
                  style={[styles.sheetSaveBtn, !newName.trim() && { opacity: 0.3 }]}
                  onPress={handleCreate}
                  disabled={!newName.trim()}
                >
                  <Text style={styles.sheetSaveText}>Create</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  headerTitle: { fontSize: 24, fontWeight: '800', color: COLORS.textMain, letterSpacing: -0.5 },
  createBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.primary, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  createBtnText: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  list: { padding: 16, gap: 12 },
  card: {
    backgroundColor: COLORS.white, borderWidth: 1.5, borderColor: COLORS.border,
    borderRadius: 16, padding: 16,
  },
  cardActive: { borderColor: COLORS.primary },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, marginRight: 8 },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.signalStrong },
  cardTitle: { fontSize: 17, fontWeight: '700', color: COLORS.textMain, flex: 1 },
  cardDesc: { fontSize: 13, color: COLORS.textMuted, marginTop: 4 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, color: COLORS.textMuted },
  metaDate: { fontSize: 11, color: COLORS.textLight, marginLeft: 'auto' },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
    borderWidth: 1.5, borderColor: COLORS.border,
  },
  actionBtnFill: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  actionText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textMain, marginTop: 16 },
  emptySub: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  emptyBtn: {
    backgroundColor: COLORS.primary, borderRadius: 12,
    paddingHorizontal: 24, paddingVertical: 12, marginTop: 24,
  },
  emptyBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  keyboardView: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.white, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 20, paddingBottom: 36,
  },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: COLORS.textMain, marginBottom: 16 },
  input: {
    borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15,
    color: COLORS.textMain, marginBottom: 12,
  },
  sheetBtns: { flexDirection: 'row', gap: 12, marginTop: 8 },
  sheetCancelBtn: {
    flex: 1, height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center',
  },
  sheetCancelText: { fontSize: 15, fontWeight: '600', color: COLORS.textMain },
  sheetSaveBtn: {
    flex: 2, height: 48, borderRadius: 12, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  sheetSaveText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
});
