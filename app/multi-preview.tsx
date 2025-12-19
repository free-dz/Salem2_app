import { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Platform,
  ScrollView,
  FlatList,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, X, Trash2, ArrowRight } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const STORAGE_KEY = 'pending_images_base64';

export default function MultiPreviewScreen() {
  const params = useLocalSearchParams<{ imageUris?: string }>();
  const [processing, setProcessing] = useState(false);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);

  // Parse image URIs from params
  const imageUris: string[] = params.imageUris
    ? JSON.parse(params.imageUris)
    : [];

  useEffect(() => {
    if (imageUris.length > 0) {
      setSelectedImages(imageUris);
    }
  }, []);

  const convertImageToBase64 = async (uri: string): Promise<string> => {
    try {
      // If it's already a data URI, extract the base64 part
      if (uri.startsWith('data:image')) {
        const base64Match = uri.match(/data:image\/[^;]+;base64,(.+)/);
        if (base64Match && base64Match[1]) {
          return base64Match[1];
        } else {
          throw new Error('Invalid data URI format');
        }
      }

      // Otherwise, read from file system
      const encoding = (FileSystem.EncodingType && FileSystem.EncodingType.Base64)
        ? FileSystem.EncodingType.Base64
        : 'base64';

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: encoding as any,
      });
      return base64;
    } catch (error: any) {
      console.error('Error converting image to base64:', error);
      throw new Error(`Failed to convert image: ${error.message || 'Unknown error'}`);
    }
  };

  const removeImage = (index: number) => {
    const updated = selectedImages.filter((_, i) => i !== index);
    setSelectedImages(updated);
    if (updated.length === 0) {
      router.back();
    }
  };

  const handleConfirm = async () => {
    if (selectedImages.length === 0) {
      Alert.alert('Error', 'No images to process');
      return;
    }

    try {
      setProcessing(true);
      const imagesBase64: string[] = [];

      // Convert all images to base64
      for (let i = 0; i < selectedImages.length; i++) {
        try {
          const base64 = await convertImageToBase64(selectedImages[i]);
          imagesBase64.push(base64);
        } catch (error: any) {
          console.error(`Error converting image ${i + 1}:`, error);
          Alert.alert('Warning', `Failed to process image ${i + 1}. Continuing with others...`);
        }
      }

      if (imagesBase64.length === 0) {
        Alert.alert('Error', 'No images could be processed');
        setProcessing(false);
        return;
      }

      // Store all images in AsyncStorage
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(imagesBase64));
      console.log(`Stored ${imagesBase64.length} images in AsyncStorage`);

      router.replace({
        pathname: '/review',
        params: { hasMultipleImages: 'true', imageCount: imagesBase64.length.toString() },
      });
    } catch (error: any) {
      console.error('Error processing images:', error);
      Alert.alert('Error', error.message || 'Failed to process images');
      setProcessing(false);
    }
  };

  const handleCancel = () => {
    router.back();
  };

  if (imageUris.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No images to preview</Text>
        <TouchableOpacity onPress={handleCancel} style={styles.button}>
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Preview Invoices</Text>
        <Text style={styles.headerSubtitle}>
          {selectedImages.length} image{selectedImages.length !== 1 ? 's' : ''} selected
        </Text>
      </View>

      {/* Images Grid */}
      <FlatList
        data={selectedImages}
        numColumns={2}
        keyExtractor={(item, index) => `image-${index}`}
        contentContainerStyle={styles.gridContainer}
        renderItem={({ item, index }) => (
          <View style={styles.imageWrapper}>
            <Image source={{ uri: item }} style={styles.gridImage} resizeMode="cover" />
            <TouchableOpacity
              onPress={() => removeImage(index)}
              style={styles.removeButton}
            >
              <X size={16} color="#ffffff" />
            </TouchableOpacity>
            <View style={styles.imageNumber}>
              <Text style={styles.imageNumberText}>{index + 1}</Text>
            </View>
          </View>
        )}
      />

      {/* Processing Overlay */}
      {processing && (
        <View style={styles.processingOverlay}>
          <ActivityIndicator size="large" color="#ffffff" />
          <Text style={styles.processingText}>Processing {selectedImages.length} images...</Text>
        </View>
      )}

      {/* Action Buttons */}
      <View style={styles.actions}>
        <TouchableOpacity
          onPress={handleCancel}
          disabled={processing}
          style={[styles.actionButton, styles.cancelButton]}
        >
          <X size={20} color="#ef4444" />
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleConfirm}
          disabled={processing || selectedImages.length === 0}
          style={[styles.actionButton, styles.confirmButton, (processing || selectedImages.length === 0) && styles.confirmButtonDisabled]}
        >
          {processing ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Check size={20} color="#ffffff" />
              <Text style={styles.confirmButtonText}>
                Process {selectedImages.length} Invoice{selectedImages.length !== 1 ? 's' : ''}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f7fa',
    padding: 32,
  },
  errorText: {
    fontSize: 18,
    color: '#6b7280',
    marginBottom: 24,
  },
  header: {
    backgroundColor: '#1f2937',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#9ca3af',
  },
  gridContainer: {
    padding: 12,
    flexGrow: 1,
  },
  imageWrapper: {
    flex: 1,
    margin: 6,
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#1f2937',
    position: 'relative',
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  removeButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    borderRadius: 20,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageNumber: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  imageNumberText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingText: {
    color: '#ffffff',
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    backgroundColor: '#1f2937',
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  cancelButton: {
    backgroundColor: '#fee2e2',
  },
  cancelButtonText: {
    color: '#ef4444',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {
    backgroundColor: '#10b981',
    flex: 2,
  },
  confirmButtonDisabled: {
    backgroundColor: '#9ca3af',
  },
  confirmButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  button: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});

