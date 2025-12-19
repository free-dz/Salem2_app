import { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
} from 'react-native';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Camera as CameraIcon, Image, X, RotateCcw } from 'lucide-react-native';
import * as FileSystem from 'expo-file-system/legacy';

export default function ScanScreen() {
  const [facing, setFacing] = useState<CameraType>('back');
  const [permission, requestPermission] = useCameraPermissions();
  const [capturing, setCapturing] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  const convertImageToBase64 = async (uri: string): Promise<string> => {
    try {
      console.log('Converting image to base64:', uri);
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

  const handleImageSelected = async (uri: string) => {
    try {
      setCapturing(false);
      // Navigate to preview screen instead of processing directly
      router.push({
        pathname: '/preview',
        params: { imageUri: uri },
      });
    } catch (error: any) {
      console.error('Error handling image:', error);
      Alert.alert('Error', error.message || 'Failed to process image');
      setCapturing(false);
    }
  };

  const takePicture = async () => {
    if (!cameraRef.current) {
      return;
    }

    try {
      setCapturing(true);
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9, // جودة أعلى لقراءة أفضل للفاتورة الكاملة
        base64: true,
        skipProcessing: false, // معالجة كاملة للصورة
      });

      setCapturing(false);
      // Navigate to preview screen
      if (photo?.uri) {
        router.push({
          pathname: '/preview',
          params: { imageUri: photo.uri },
        });
      } else if (photo?.base64) {
        // If we have base64 but no URI, we need to save it temporarily
        // For now, convert base64 to a data URI for preview
        const dataUri = `data:image/jpeg;base64,${photo.base64}`;
        router.push({
          pathname: '/preview',
          params: { imageUri: dataUri },
        });
      }
    } catch (error: any) {
      console.error('Error taking picture:', error);
      Alert.alert('Error', 'Failed to capture photo');
      setCapturing(false);
    }
  };

  const pickImageFromGallery = async () => {
    try {
      setCapturing(true);
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Please grant permission to access your photos'
        );
        setCapturing(false);
        return;
      }

      // For expo-image-picker v17, use the correct format
      // Try MediaTypeOptions first (deprecated but still works), then fallback to string
      const mediaTypeValue = 
        (typeof ImagePicker.MediaTypeOptions !== 'undefined' && ImagePicker.MediaTypeOptions?.Images) ||
        (typeof (ImagePicker as any).MediaType !== 'undefined' && (ImagePicker as any).MediaType?.Images) ||
        'images'; // String fallback
      
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: mediaTypeValue as any,
        allowsEditing: false, // لا تجبر المستخدم على قص الصورة
        allowsMultipleSelection: true, // السماح باختيار عدة صور
        quality: 0.9, // جودة أعلى لقراءة أفضل
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setCapturing(false);
        const imageUris = result.assets
          .map((asset) => asset.uri)
          .filter((uri) => uri !== null) as string[];

        if (imageUris.length > 0) {
          if (imageUris.length === 1) {
            // Single image - go to preview
            router.push({
              pathname: '/preview',
              params: { imageUri: imageUris[0] },
            });
          } else {
            // Multiple images - go to multi-preview
            router.push({
              pathname: '/multi-preview',
              params: { imageUris: JSON.stringify(imageUris) },
            });
          }
        } else {
          Alert.alert('Error', 'Could not load selected images');
        }
      } else {
        setCapturing(false);
      }
    } catch (error: any) {
      console.error('Error picking image:', error);
      Alert.alert('Error', `Failed to pick image: ${error.message || 'Unknown error'}`);
      setCapturing(false);
    }
  };

  if (!permission) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading camera...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <View style={styles.permissionCard}>
          <CameraIcon size={80} color="#3b82f6" />
          <Text style={styles.permissionTitle}>Camera Permission</Text>
          <Text style={styles.permissionText}>
            We need access to your camera to scan invoices
          </Text>
          <TouchableOpacity
            onPress={requestPermission}
            style={styles.permissionButton}
          >
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={pickImageFromGallery}
            style={styles.galleryButton}
          >
            <Image size={20} color="#3b82f6" />
            <Text style={styles.galleryButtonText}>Pick from Gallery</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing={facing}
        mode="picture"
      >
        {capturing && (
          <View style={styles.processingOverlay}>
            <ActivityIndicator size="large" color="#ffffff" />
            <Text style={styles.processingText}>Processing...</Text>
          </View>
        )}

        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <X size={24} color="#ffffff" />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Scan Invoice</Text>
          <View style={styles.placeholder} />
        </View>

        {/* Guide Frame */}
        <View style={styles.guideFrame}>
          <View style={styles.guideCorner} />
          <View style={[styles.guideCorner, styles.guideCornerTopRight]} />
          <View style={[styles.guideCorner, styles.guideCornerBottomLeft]} />
          <View style={[styles.guideCorner, styles.guideCornerBottomRight]} />
        </View>

        {/* Bottom Controls */}
        <View style={styles.bottomControls}>
          <TouchableOpacity
            onPress={pickImageFromGallery}
            disabled={capturing}
            style={styles.galleryButtonControl}
          >
            <Image size={24} color="#ffffff" />
            <Text style={styles.controlLabel}>Gallery</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={takePicture}
            disabled={capturing}
            style={styles.captureButton}
          >
            <View style={styles.captureButtonInner} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              setFacing((current) => (current === 'back' ? 'front' : 'back'))
            }
            disabled={capturing}
            style={styles.flipButton}
          >
            <RotateCcw size={24} color="#ffffff" />
            <Text style={styles.controlLabel}>Flip</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.instructionText}>
          Position the invoice within the frame
        </Text>
      </CameraView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  camera: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  loadingText: {
    marginTop: 16,
    color: '#ffffff',
    fontSize: 16,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f7fa',
    padding: 32,
  },
  permissionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
    width: '100%',
    maxWidth: 400,
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
    marginTop: 24,
    marginBottom: 12,
  },
  permissionText: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 24,
  },
  permissionButton: {
    backgroundColor: '#3b82f6',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },
  permissionButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  galleryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#3b82f6',
    width: '100%',
  },
  galleryButtonText: {
    color: '#3b82f6',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingText: {
    color: '#ffffff',
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBarTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  placeholder: {
    width: 40,
  },
  guideFrame: {
    position: 'absolute',
    top: '30%',
    left: '10%',
    right: '10%',
    bottom: '30%',
  },
  guideCorner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#3b82f6',
    borderWidth: 4,
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  guideCornerTopRight: {
    top: 0,
    right: 0,
    left: 'auto',
    borderLeftWidth: 0,
    borderRightWidth: 4,
    borderBottomWidth: 0,
  },
  guideCornerBottomLeft: {
    bottom: 0,
    top: 'auto',
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 4,
  },
  guideCornerBottomRight: {
    bottom: 0,
    right: 0,
    top: 'auto',
    left: 'auto',
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 4,
    borderBottomWidth: 4,
  },
  bottomControls: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    paddingTop: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  galleryButtonControl: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlLabel: {
    color: '#ffffff',
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 6,
    borderColor: '#e5e7eb',
  },
  captureButtonInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#3b82f6',
  },
  flipButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructionText: {
    position: 'absolute',
    bottom: 120,
    left: 0,
    right: 0,
    color: '#ffffff',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '500',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingVertical: 8,
  },
});
