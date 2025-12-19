import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Save, X, Percent, History, Trash2, FileText, Calendar } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { getCurrentUserId } from '../lib/auth';
import { Product } from '../types';

export default function EditProductScreen() {
  const params = useLocalSearchParams<{ productId: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sourceInvoice, setSourceInvoice] = useState<{ vendor: string | null; date: string | null } | null>(null);
  
  const [name, setName] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [marginPercent, setMarginPercent] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');

  useEffect(() => {
    if (params.productId) {
      loadProduct();
    }
  }, [params.productId]);

  const loadProduct = async () => {
    try {
      setLoading(true);
      const userId = await getCurrentUserId();
      
      if (!userId) {
        Alert.alert('Error', 'Unable to authenticate');
        router.back();
        return;
      }

      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', params.productId)
        .eq('user_id', userId)
        .single();

      if (error) {
        throw error;
      }

      if (data) {
        setProduct(data);
        setName(data.name);
        setCostPrice(data.cost_price.toString());
        setMarginPercent(data.margin_percent.toString());
        setSellingPrice(data.selling_price.toString());
        
        // Load source invoice (first invoice where this product was purchased)
        loadSourceInvoice(data.id);
      }
    } catch (error: any) {
      console.error('Error loading product:', error);
      Alert.alert('Error', error.message || 'Failed to load product');
      router.back();
    } finally {
      setLoading(false);
    }
  };

  const loadSourceInvoice = async (productId: string) => {
    try {
      const userId = await getCurrentUserId();
      if (!userId) return;

      // Get the first invoice item for this product (ordered by date)
      const { data: invoiceItem, error } = await supabase
        .from('invoice_items')
        .select(`
          invoice_id,
          invoices!inner (
            id,
            invoice_date,
            vendor_name,
            created_at
          )
        `)
        .eq('product_id', productId)
        .eq('invoices.user_id', userId)
        .order('invoice_date', { ascending: true, foreignTable: 'invoices', nullsFirst: false })
        .order('created_at', { ascending: true, foreignTable: 'invoices' })
        .limit(1)
        .maybeSingle();

      if (error || !invoiceItem) {
        // Try alternative query if product_id doesn't match - use product name
        if (product && product.name) {
          const { data: altItem } = await supabase
            .from('invoice_items')
            .select(`
              invoice_id,
              invoices!inner (
                id,
                invoice_date,
                vendor_name,
                created_at
              )
            `)
            .eq('invoices.user_id', userId)
            .ilike('product_name_snapshot', product.name.trim())
            .order('invoice_date', { ascending: true, foreignTable: 'invoices', nullsFirst: false })
            .order('created_at', { ascending: true, foreignTable: 'invoices' })
            .limit(1)
            .maybeSingle();

          if (altItem && altItem.invoices) {
            setSourceInvoice({
              vendor: altItem.invoices.vendor_name,
              date: altItem.invoices.invoice_date || altItem.invoices.created_at,
            });
          }
        }
        return;
      }

      if (invoiceItem && invoiceItem.invoices) {
        setSourceInvoice({
          vendor: invoiceItem.invoices.vendor_name,
          date: invoiceItem.invoices.invoice_date || invoiceItem.invoices.created_at,
        });
      }
    } catch (err) {
      console.error('Error loading source invoice:', err);
      // Silently fail - this is optional information
    }
  };

  const calculateSellingPrice = (cost: number, margin: number) => {
    return cost * (1 + margin / 100);
  };

  const handleCostPriceChange = (value: string) => {
    setCostPrice(value);
    const cost = parseFloat(value);
    const margin = parseFloat(marginPercent) || 0;
    if (!isNaN(cost) && !isNaN(margin)) {
      const selling = calculateSellingPrice(cost, margin);
      setSellingPrice(selling.toFixed(2));
    }
  };

  const handleMarginChange = (value: string) => {
    setMarginPercent(value);
    const cost = parseFloat(costPrice) || 0;
    const margin = parseFloat(value) || 0;
    if (!isNaN(cost) && !isNaN(margin)) {
      const selling = calculateSellingPrice(cost, margin);
      setSellingPrice(selling.toFixed(2));
    }
  };

  const handleSellingPriceChange = (value: string) => {
    setSellingPrice(value);
    const cost = parseFloat(costPrice) || 0;
    const selling = parseFloat(value) || 0;
    if (!isNaN(cost) && !isNaN(selling) && cost > 0) {
      const margin = ((selling - cost) / cost) * 100;
      setMarginPercent(margin.toFixed(2));
    }
  };

  const saveProduct = async () => {
    try {
      // Validation
      if (!name.trim()) {
        Alert.alert('Validation Error', 'Product name is required');
        return;
      }

      const cost = parseFloat(costPrice);
      const margin = parseFloat(marginPercent);
      const selling = parseFloat(sellingPrice);

      if (isNaN(cost) || cost <= 0) {
        Alert.alert('Validation Error', 'Invalid cost price');
        return;
      }

      if (isNaN(margin) || margin < 0) {
        Alert.alert('Validation Error', 'Invalid margin percentage');
        return;
      }

      if (isNaN(selling) || selling <= 0) {
        Alert.alert('Validation Error', 'Invalid selling price');
        return;
      }

      setSaving(true);
      const userId = await getCurrentUserId();

      if (!userId) {
        Alert.alert('Error', 'Unable to authenticate');
        return;
      }

      // Update product directly
      const { error: updateError } = await supabase
        .from('products')
        .update({
          name: name.trim(),
          cost_price: cost,
          margin_percent: margin,
          selling_price: selling,
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.productId)
        .eq('user_id', userId);

      if (updateError) {
        throw updateError;
      }

      Alert.alert('Success', 'Product updated successfully!', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error: any) {
      console.error('Error saving product:', error);
      Alert.alert('Error', error.message || 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!product) return;

    Alert.alert(
      'Delete Product',
      `Are you sure you want to delete "${product.name}"?\n\nThis action cannot be undone. All purchase history will be preserved.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);
              const userId = await getCurrentUserId();

              if (!userId) {
                Alert.alert('Error', 'Unable to authenticate');
                setDeleting(false);
                return;
              }

              // First, remove product_id from all invoice_items to preserve purchase history
              const { error: unlinkError } = await supabase
                .from('invoice_items')
                .update({ product_id: null })
                .eq('product_id', params.productId);

              if (unlinkError) {
                console.error('Error unlinking invoice items:', unlinkError);
                // Continue anyway - try to delete the product
              }

              // Now delete the product
              const { error: deleteError } = await supabase
                .from('products')
                .delete()
                .eq('id', params.productId)
                .eq('user_id', userId);

              if (deleteError) {
                throw deleteError;
              }

              Alert.alert('Success', 'Product deleted successfully', [
                {
                  text: 'OK',
                  onPress: () => router.back(),
                },
              ]);
            } catch (error: any) {
              console.error('Error deleting product:', error);
              Alert.alert('Error', error.message || 'Failed to delete product');
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading product...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        {/* Header Card */}
        <View style={styles.headerCard}>
          <Text style={styles.headerTitle}>Edit Product</Text>
          <Text style={styles.headerSubtitle}>Update product information</Text>
        </View>

        {/* Product Name */}
        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>Product Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={styles.textInput}
            placeholder="Enter product name"
            placeholderTextColor="#9ca3af"
          />
        </View>

        {/* Cost Price */}
        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>Cost Price (DA)</Text>
          <TextInput
            value={costPrice}
            onChangeText={handleCostPriceChange}
            keyboardType="decimal-pad"
            style={styles.textInput}
            placeholder="0.00"
            placeholderTextColor="#9ca3af"
          />
        </View>

        {/* Margin Percentage */}
        <View style={styles.inputCard}>
          <View style={styles.labelRow}>
            <Percent size={18} color="#3b82f6" />
            <Text style={styles.inputLabel}>Margin Percentage (%)</Text>
          </View>
          <TextInput
            value={marginPercent}
            onChangeText={handleMarginChange}
            keyboardType="decimal-pad"
            style={styles.textInput}
            placeholder="20"
            placeholderTextColor="#9ca3af"
          />
        </View>

        {/* Selling Price */}
        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>Selling Price (DA)</Text>
          <TextInput
            value={sellingPrice}
            onChangeText={handleSellingPriceChange}
            keyboardType="decimal-pad"
            style={[styles.textInput, styles.sellingPriceInput]}
            placeholder="0.00"
            placeholderTextColor="#9ca3af"
          />
          <Text style={styles.hintText}>
            Selling price is calculated automatically from cost and margin
          </Text>
        </View>

        {/* Info Card */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>💡 Tip</Text>
          <Text style={styles.infoText}>
            • Changing cost price or margin will auto-calculate selling price{'\n'}
            • Changing selling price will auto-calculate margin{'\n'}
            • All prices are in Algerian Dinar (DA)
          </Text>
        </View>

        {/* Source Invoice Info */}
        {sourceInvoice && (
          <View style={styles.sourceCard}>
            <View style={styles.sourceHeader}>
              <FileText size={20} color="#059669" />
              <Text style={styles.sourceTitle}>Source Invoice</Text>
            </View>
            {sourceInvoice.vendor && (
              <View style={styles.sourceRow}>
                <Text style={styles.sourceLabel}>Vendor:</Text>
                <Text style={styles.sourceValue}>{sourceInvoice.vendor}</Text>
              </View>
            )}
            {sourceInvoice.date && (
              <View style={styles.sourceRow}>
                <Calendar size={16} color="#6b7280" />
                <Text style={styles.sourceDate}>
                  {new Date(sourceInvoice.date).toLocaleDateString('ar-DZ', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Purchase History Button */}
        {product && (
          <TouchableOpacity
            onPress={() =>
              router.push(
                `/product-history?productId=${product.id}&productName=${encodeURIComponent(product.name)}`
              )
            }
            style={styles.historyButton}
          >
            <History size={20} color="#3b82f6" />
            <Text style={styles.historyButtonText}>View Purchase History</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

              {/* Footer with Save and Delete Buttons */}
              <View style={styles.footer}>
                <TouchableOpacity
                  onPress={handleDeleteProduct}
                  disabled={deleting || saving}
                  style={[styles.deleteButton, (deleting || saving) && styles.deleteButtonDisabled]}
                >
                  {deleting ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <Trash2 size={20} color="#ffffff" />
                      <Text style={styles.deleteButtonText}>Delete</Text>
                    </>
                  )}
                </TouchableOpacity>

                <View style={styles.footerRight}>
                  <TouchableOpacity
                    onPress={() => router.back()}
                    style={styles.cancelButton}
                  >
                    <X size={20} color="#6b7280" />
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={saveProduct}
                    disabled={saving || deleting}
                    style={[styles.saveButton, (saving || deleting) && styles.saveButtonDisabled]}
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <>
                        <Save size={20} color="#ffffff" />
                        <Text style={styles.saveButtonText}>Save Changes</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
    </KeyboardAvoidingView>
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  headerCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#6b7280',
  },
  inputCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
    marginLeft: 4,
  },
  textInput: {
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#111827',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  sellingPriceInput: {
    borderWidth: 2,
    borderColor: '#10b981',
    backgroundColor: '#ecfdf5',
  },
  hintText: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 8,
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
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingBottom: Platform.OS === 'ios' ? 32 : 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  footerRight: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#ef4444',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  deleteButtonDisabled: {
    backgroundColor: '#9ca3af',
    shadowOpacity: 0,
    elevation: 0,
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    gap: 8,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6b7280',
  },
  saveButton: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3b82f6',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#3b82f6',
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
  historyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eff6ff',
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#3b82f6',
    marginTop: 16,
    gap: 8,
  },
  historyButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#3b82f6',
  },
  sourceCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#d1fae5',
  },
  sourceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  sourceTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#059669',
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  sourceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  sourceValue: {
    fontSize: 14,
    color: '#059669',
    fontWeight: '600',
  },
  sourceDate: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
    marginLeft: 4,
  },
});

