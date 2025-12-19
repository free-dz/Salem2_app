import { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, X, RotateCcw } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const STORAGE_KEY = 'pending_image_base64';
const IMAGE_URI_KEY = 'pending_image_uri';

export default function PreviewScreen() {
  const params = useLocalSearchParams<{ imageUri?: string }>();
  const [processing, setProcessing] = useState(false);
  const imageUri = params.imageUri || '';

  const convertImageToBase64 = async (uri: string): Promise<string> => {
    try {
      console.log('Converting image to base64, URI type:', uri.substring(0, 20));
      
      // If it's already a data URI, extract the base64 part
      if (uri.startsWith('data:image')) {
        const base64Match = uri.match(/data:image\/[^;]+;base64,(.+)/);
        if (base64Match && base64Match[1]) {
          console.log('Extracted base64 from data URI, length:', base64Match[1].length);
          return base64Match[1];
        } else {
          throw new Error('Invalid data URI format');
        }
      }
      
      // Otherwise, read from file system
      console.log('Reading image from file system:', uri);
      // Use the correct encoding type - check if EncodingType exists, otherwise use string
      const encoding = (FileSystem.EncodingType && FileSystem.EncodingType.Base64) 
        ? FileSystem.EncodingType.Base64 
        : 'base64';
      
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: encoding as any,
      });
      console.log('Base64 length:', base64.length);
      return base64;
    } catch (error: any) {
      console.error('Error converting image to base64:', error);
      throw new Error(`Failed to convert image: ${error.message || 'Unknown error'}`);
    }
  };

  const handleConfirm = async () => {
    if (!imageUri) {
      Alert.alert('Error', 'No image to process');
      return;
    }

    try {
      setProcessing(true);
      const base64 = await convertImageToBase64(imageUri);
      
      await AsyncStorage.setItem(STORAGE_KEY, base64);
      console.log('Image stored in AsyncStorage');
      
      router.replace({
        pathname: '/review',
        params: { hasImage: 'true' },
      });
    } catch (error: any) {
      console.error('Error processing image:', error);
      Alert.alert('Error', error.message || 'Failed to process image');
      setProcessing(false);
    }
  };

  const handleCancel = () => {
    router.back();
  };

  const handleRetake = () => {
    router.back();
  };

  if (!imageUri) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No image to preview</Text>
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
        <Text style={styles.headerTitle}>Preview Invoice</Text>
        <Text style={styles.headerSubtitle}>Review the image before processing</Text>
      </View>

      {/* Image Preview */}
      <View style={styles.imageContainer}>
        <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
      </View>

      {/* Processing Overlay */}
      {processing && (
        <View style={styles.processingOverlay}>
          <ActivityIndicator size="large" color="#ffffff" />
          <Text style={styles.processingText}>Processing...</Text>
        </View>
      )}

      {/* Action Buttons */}
      <View style={styles.actions}>
        <TouchableOpacity
          onPress={handleRetake}
          disabled={processing}
          style={[styles.actionButton, styles.retakeButton]}
        >
          <RotateCcw size={20} color="#6b7280" />
          <Text style={styles.retakeButtonText}>Retake</Text>
        </TouchableOpacity>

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
          disabled={processing}
          style={[styles.actionButton, styles.confirmButton]}
        >
          {processing ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Check size={20} color="#ffffff" />
              <Text style={styles.confirmButtonText}>Process</Text>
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
    paddingTop: 20,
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
  imageContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  image: {
    width: '100%',
    height: '100%',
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
  retakeButton: {
    backgroundColor: '#f3f4f6',
  },
  retakeButtonText: {
    color: '#6b7280',
    fontSize: 16,
    fontWeight: '600',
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

