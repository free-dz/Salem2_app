import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Save, Percent, Settings as SettingsIcon, RefreshCw } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { getCurrentUserId, signInAnonymously } from '../lib/auth';

const DEFAULT_MARGIN_KEY = 'default_margin_percent';
const DEFAULT_MARGIN_VALUE = '20';

export default function SettingsScreen() {
  const [defaultMargin, setDefaultMargin] = useState('20');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [applyingMargin, setApplyingMargin] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const savedMargin = await AsyncStorage.getItem(DEFAULT_MARGIN_KEY);
      if (savedMargin) {
        setDefaultMargin(savedMargin);
      } else {
        setDefaultMargin(DEFAULT_MARGIN_VALUE);
      }
    } catch (error: any) {
      console.error('Error loading settings:', error);
      setDefaultMargin(DEFAULT_MARGIN_VALUE);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async () => {
    try {
      const margin = parseFloat(defaultMargin);
      
      if (isNaN(margin) || margin < 0 || margin > 100) {
        Alert.alert('Validation Error', 'Margin must be a number between 0 and 100');
        return;
      }

      setSaving(true);
      await AsyncStorage.setItem(DEFAULT_MARGIN_KEY, defaultMargin);
      
      Alert.alert('Success', 'Settings saved successfully!', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error: any) {
      console.error('Error saving settings:', error);
      Alert.alert('Error', error.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const applyMarginToAllProducts = async () => {
    try {
      const margin = parseFloat(defaultMargin);
      
      if (isNaN(margin) || margin < 0 || margin > 100) {
        Alert.alert('Validation Error', 'Margin must be a number between 0 and 100');
        return;
      }

      // Confirm action
      Alert.alert(
        'Apply Margin to All Products',
        `This will update the margin to ${margin}% for ALL your current products and recalculate their selling prices. This action cannot be undone.\n\nDo you want to continue?`,
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Apply',
            style: 'destructive',
            onPress: async () => {
              try {
                setApplyingMargin(true);

                // Get user ID
                let userId = await getCurrentUserId();
                if (!userId) {
                  userId = await signInAnonymously();
                }

                if (!userId) {
                  Alert.alert('Error', 'Unable to authenticate. Please try again.');
                  return;
                }

                // Fetch all products for this user
                const { data: products, error: fetchError } = await supabase
                  .from('products')
                  .select('id, cost_price')
                  .eq('user_id', userId);

                if (fetchError) {
                  throw fetchError;
                }

                if (!products || products.length === 0) {
                  Alert.alert('Info', 'No products found to update.');
                  return;
                }

                // Update each product
                let successCount = 0;
                let errorCount = 0;

                for (const product of products) {
                  const newSellingPrice = product.cost_price * (1 + margin / 100);
                  
                  const { error: updateError } = await supabase
                    .from('products')
                    .update({
                      margin_percent: margin,
                      selling_price: newSellingPrice,
                      updated_at: new Date().toISOString(),
                    })
                    .eq('id', product.id)
                    .eq('user_id', userId);

                  if (updateError) {
                    console.error(`Error updating product ${product.id}:`, updateError);
                    errorCount++;
                  } else {
                    successCount++;
                  }
                }

                if (errorCount > 0) {
                  Alert.alert(
                    'Partial Success',
                    `Updated ${successCount} product(s). ${errorCount} product(s) failed to update.`
                  );
                } else {
                  Alert.alert(
                    'Success',
                    `Successfully updated margin to ${margin}% for ${successCount} product(s)!`
                  );
                }
              } catch (error: any) {
                console.error('Error applying margin to all products:', error);
                Alert.alert('Error', error.message || 'Failed to apply margin to all products');
              } finally {
                setApplyingMargin(false);
              }
            },
          },
        ]
      );
    } catch (error: any) {
      console.error('Error in applyMarginToAllProducts:', error);
      Alert.alert('Error', error.message || 'Failed to apply margin');
      setApplyingMargin(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading settings...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Settings</Text>
          <Text style={styles.headerSubtitle}>Manage app preferences</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Default Margin Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Percent size={24} color="#3b82f6" />
            <Text style={styles.sectionTitle}>Default Margin</Text>
          </View>
          <Text style={styles.sectionDescription}>
            Set the default profit margin percentage that will be used when adding new products from invoices.
          </Text>

          <View style={styles.inputCard}>
            <Text style={styles.inputLabel}>Default Margin Percentage (%)</Text>
            <View style={styles.inputContainer}>
              <TextInput
                value={defaultMargin}
                onChangeText={setDefaultMargin}
                keyboardType="decimal-pad"
                style={styles.textInput}
                placeholder="20"
                placeholderTextColor="#9ca3af"
              />
              <View style={styles.percentBadge}>
                <Percent size={18} color="#3b82f6" />
              </View>
            </View>
            <Text style={styles.hintText}>
              Enter a value between 0 and 100. This will be applied to all new products.
            </Text>
          </View>

          {/* Apply to All Products Button */}
          <TouchableOpacity
            onPress={applyMarginToAllProducts}
            disabled={applyingMargin}
            style={[styles.applyButton, applyingMargin && styles.applyButtonDisabled]}
          >
            {applyingMargin ? (
              <>
                <ActivityIndicator size="small" color="#ffffff" />
                <Text style={styles.applyButtonText}>Applying...</Text>
              </>
            ) : (
              <>
                <RefreshCw size={20} color="#ffffff" />
                <Text style={styles.applyButtonText}>Apply to All Current Products</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Info Card */}
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>💡 How it works</Text>
            <Text style={styles.infoText}>
              • When you scan an invoice, new products will use this margin{'\n'}
              • You can still change the margin for individual products later{'\n'}
              • Selling price = Cost price × (1 + margin / 100){'\n'}
              • Use "Apply to All Current Products" to update existing products
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.cancelButton}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={saveSettings}
          disabled={saving}
          style={[styles.saveButton, saving && styles.saveButtonDisabled]}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Save size={20} color="#ffffff" />
              <Text style={styles.saveButtonText}>Save Settings</Text>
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
    backgroundColor: '#f5f7fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f7fa',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#4b5563',
    fontWeight: '500',
  },
  header: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    marginRight: 16,
    padding: 8,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
  },
  sectionDescription: {
    fontSize: 14,
    color: '#6b7280',
    lineHeight: 20,
    marginBottom: 20,
  },
  inputCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#3b82f6',
    borderRadius: 12,
    backgroundColor: '#eff6ff',
    overflow: 'hidden',
  },
  textInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
    paddingHorizontal: 16,
    paddingVertical: 16,
    textAlign: 'center',
  },
  percentBadge: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hintText: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 12,
    fontStyle: 'italic',
  },
  infoCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#3b82f6',
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e40af',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    color: '#1e40af',
    lineHeight: 20,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 5,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4b5563',
  },
  saveButton: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3b82f6',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonDisabled: {
    backgroundColor: '#9ca3af',
    shadowOpacity: 0,
    elevation: 0,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
  },
  applyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    marginTop: 16,
    marginBottom: 16,
    gap: 10,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  applyButtonDisabled: {
    backgroundColor: '#9ca3af',
    shadowOpacity: 0,
    elevation: 0,
  },
  applyButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
  },
});

