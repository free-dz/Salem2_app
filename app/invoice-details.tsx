import { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileText, Calendar, DollarSign, Building2, Package, Hash, Clock, Trash2, Pencil } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { getCurrentUserId } from '../lib/auth';

interface InvoiceItem {
  id: string;
  product_name_snapshot: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

interface Invoice {
  id: string;
  invoice_date: string | null;
  vendor_name: string | null;
  total_amount: number;
  created_at: string;
  items: InvoiceItem[];
}

export default function InvoiceDetailsScreen() {
  const params = useLocalSearchParams<{ invoiceId: string }>();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState(false);
  const [vendorName, setVendorName] = useState('');
  const [savingVendor, setSavingVendor] = useState(false);

  useEffect(() => {
    if (params.invoiceId) {
      loadInvoiceDetails();
    }
  }, [params.invoiceId]);

  const loadInvoiceDetails = async () => {
    try {
      setLoading(true);
      setError(null);

      const userId = await getCurrentUserId();
      if (!userId) {
        setError('Unable to authenticate');
        setLoading(false);
        return;
      }

      // Fetch invoice
      const { data: invoiceData, error: invoiceError } = await supabase
        .from('invoices')
        .select('id, invoice_date, vendor_name, total_amount, created_at')
        .eq('id', params.invoiceId)
        .eq('user_id', userId)
        .single();

      if (invoiceError) {
        throw invoiceError;
      }

      // Fetch invoice items with product_id
      const { data: itemsData, error: itemsError } = await supabase
        .from('invoice_items')
        .select('id, product_id, product_name_snapshot, quantity, unit_price, line_total')
        .eq('invoice_id', params.invoiceId)
        .order('created_at', { ascending: true });

      if (itemsError) {
        throw itemsError;
      }

      setInvoice({
        ...invoiceData,
        items: itemsData || [],
      });
      setVendorName(invoiceData.vendor_name || '');
    } catch (err: any) {
      console.error('Error loading invoice details:', err);
      setError(err.message || 'Failed to load invoice details');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveVendor = async () => {
    if (!invoice) return;

    try {
      setSavingVendor(true);
      const userId = await getCurrentUserId();
      if (!userId) {
        Alert.alert('خطأ', 'تعذر التحقق من الهوية');
        return;
      }

      const { error: updateError } = await supabase
        .from('invoices')
        .update({ vendor_name: vendorName.trim() || null })
        .eq('id', invoice.id)
        .eq('user_id', userId);

      if (updateError) {
        throw updateError;
      }

      setInvoice({
        ...invoice,
        vendor_name: vendorName.trim() || null,
      });
      setEditingVendor(false);
      Alert.alert('نجح', 'تم تحديث اسم البائع بنجاح');
    } catch (err: any) {
      console.error('Error updating vendor:', err);
      Alert.alert('خطأ', err.message || 'فشل تحديث اسم البائع');
    } finally {
      setSavingVendor(false);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Unknown';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('ar-DZ', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  const handleDeleteInvoice = async (deleteProducts: boolean) => {
    if (!invoice) return;

    try {
      setDeleting(true);
      const userId = await getCurrentUserId();
      if (!userId) {
        Alert.alert('خطأ', 'تعذر التحقق من الهوية');
        return;
      }

      if (deleteProducts) {
        // Get all product_ids from invoice_items for this invoice
        const { data: invoiceItems, error: itemsError } = await supabase
          .from('invoice_items')
          .select('product_id')
          .eq('invoice_id', invoice.id)
          .not('product_id', 'is', null);

        if (itemsError) {
          console.error('Error fetching invoice items:', itemsError);
        } else if (invoiceItems && invoiceItems.length > 0) {
          // Get unique product IDs
          const productIds = [...new Set(invoiceItems.map(item => item.product_id).filter(Boolean))];

          // For each product, check if it's only in this invoice
          for (const productId of productIds) {
            // Check if this product has invoice_items in other invoices
            const { data: otherItems, error: checkError } = await supabase
              .from('invoice_items')
              .select('invoice_id')
              .eq('product_id', productId)
              .neq('invoice_id', invoice.id)
              .limit(1);

            if (checkError) {
              console.error('Error checking product:', checkError);
              continue;
            }

            // If product is only in this invoice, delete it
            if (!otherItems || otherItems.length === 0) {
              // First, unlink invoice_items (set product_id to null)
              await supabase
                .from('invoice_items')
                .update({ product_id: null })
                .eq('product_id', productId);

              // Then delete the product
              const { error: deleteProductError } = await supabase
                .from('products')
                .delete()
                .eq('id', productId)
                .eq('user_id', userId);

              if (deleteProductError) {
                console.error('Error deleting product:', deleteProductError);
              }
            }
          }
        }
      }

      // Delete the invoice (CASCADE will delete invoice_items)
      const { error: deleteError } = await supabase
        .from('invoices')
        .delete()
        .eq('id', invoice.id)
        .eq('user_id', userId);

      if (deleteError) {
        throw deleteError;
      }

      Alert.alert('نجح', 'تم حذف الفاتورة بنجاح', [
        {
          text: 'موافق',
          onPress: () => router.back(),
        },
      ]);
    } catch (err: any) {
      console.error('Error deleting invoice:', err);
      Alert.alert('خطأ', err.message || 'فشل حذف الفاتورة');
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>جاري تحميل تفاصيل الفاتورة...</Text>
      </View>
    );
  }

  if (error || !invoice) {
    return (
      <View style={styles.errorContainer}>
        <FileText size={64} color="#9ca3af" />
        <Text style={styles.errorTitle}>تعذر التحميل</Text>
        <Text style={styles.errorText}>{error || 'الفاتورة غير موجودة'}</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>رجوع</Text>
        </TouchableOpacity>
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
          <Text style={styles.headerTitle}>تفاصيل الفاتورة</Text>
          <Text style={styles.headerSubtitle}>
            {invoice.items.length} عنصر{invoice.items.length !== 1 ? 'ات' : ''}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setShowDeleteModal(true)}
          style={styles.deleteButton}
          disabled={deleting}
        >
          <Trash2 size={24} color="#dc2626" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Invoice Info Card */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Building2 size={20} color="#3b82f6" />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>البائع</Text>
              {editingVendor ? (
                <View style={styles.editVendorContainer}>
                  <TextInput
                    style={styles.vendorInput}
                    value={vendorName}
                    onChangeText={setVendorName}
                    placeholder="أدخل اسم البائع"
                    placeholderTextColor="#9ca3af"
                    autoFocus={true}
                  />
                  <View style={styles.vendorActions}>
                    <TouchableOpacity
                      onPress={() => {
                        setVendorName(invoice.vendor_name || '');
                        setEditingVendor(false);
                      }}
                      style={styles.cancelVendorButton}
                      disabled={savingVendor}
                    >
                      <Text style={styles.cancelVendorText}>إلغاء</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleSaveVendor}
                      style={styles.saveVendorButton}
                      disabled={savingVendor}
                    >
                      {savingVendor ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Text style={styles.saveVendorText}>حفظ</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.vendorDisplayContainer}>
                  <Text style={styles.infoValue}>
                    {invoice.vendor_name || 'بائع غير معروف'}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setEditingVendor(true)}
                    style={styles.editVendorButton}
                  >
                    <Pencil size={16} color="#3b82f6" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>

          <View style={styles.infoRow}>
            <Calendar size={20} color="#3b82f6" />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>تاريخ الفاتورة</Text>
              <Text style={styles.infoValue}>
                {formatDate(invoice.invoice_date)}
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <Clock size={20} color="#6b7280" />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>تاريخ الإضافة</Text>
              <Text style={styles.infoValue}>
                {formatDate(invoice.created_at)}
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <Hash size={20} color="#3b82f6" />
            <View style={styles.infoContent}>
              <Text style={styles.infoLabel}>رقم الفاتورة</Text>
              <Text style={styles.infoValue} numberOfLines={1}>
                {invoice.id.substring(0, 8)}...
              </Text>
            </View>
          </View>
        </View>

        {/* Items List */}
        <View style={styles.itemsSection}>
          <Text style={styles.sectionTitle}>العناصر ({invoice.items.length})</Text>
          {invoice.items.map((item, index) => (
            <View key={item.id} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <View style={styles.itemNumber}>
                  <Text style={styles.itemNumberText}>#{index + 1}</Text>
                </View>
                <View style={styles.itemNameContainer}>
                  <Text style={styles.itemName} numberOfLines={2}>
                    {item.product_name_snapshot}
                  </Text>
                </View>
              </View>

              <View style={styles.itemDetails}>
                <View style={styles.detailRow}>
                  <View style={styles.detailItem}>
                    <View style={styles.detailIconContainer}>
                      <Package size={16} color="#3b82f6" />
                    </View>
                    <View style={styles.detailTextContainer}>
                      <Text style={styles.itemDetailLabel}>الكمية</Text>
                      <Text style={styles.itemDetailValue}>{item.quantity}</Text>
                    </View>
                  </View>
                  
                  <View style={styles.detailItem}>
                    <View style={styles.detailIconContainer}>
                      <DollarSign size={16} color="#6b7280" />
                    </View>
                    <View style={styles.detailTextContainer}>
                      <Text style={styles.itemDetailLabel}>سعر الوحدة</Text>
                      <Text style={styles.itemDetailValue}>
                        {item.unit_price.toFixed(2)} دج
                      </Text>
                    </View>
                  </View>
                  
                  <View style={styles.detailItem}>
                    <View style={styles.detailIconContainer}>
                      <DollarSign size={16} color="#059669" />
                    </View>
                    <View style={styles.detailTextContainer}>
                      <Text style={styles.itemDetailLabel}>الإجمالي</Text>
                      <Text style={[styles.itemDetailValue, styles.itemTotal]}>
                        {item.line_total.toFixed(2)} DA
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* Total Card */}
        <View style={styles.totalCard}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>المبلغ الإجمالي</Text>
            <Text style={styles.totalValue}>
              {invoice.total_amount?.toFixed(2) || '0.00'} دج
            </Text>
          </View>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={showDeleteModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Trash2 size={32} color="#dc2626" />
              <Text style={styles.modalTitle}>حذف الفاتورة</Text>
              <Text style={styles.modalSubtitle}>
                اختر طريقة الحذف التي تريدها
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.deleteOption, styles.deleteOptionOnly]}
              onPress={() => handleDeleteInvoice(false)}
              disabled={deleting}
              activeOpacity={0.7}
            >
              <Text style={styles.deleteOptionTitle}>حذف الفاتورة فقط</Text>
              <Text style={styles.deleteOptionDescription}>
                حذف الفاتورة مع الحفاظ على جميع المنتجات في المخزون
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.deleteOption, styles.deleteOptionWithProducts]}
              onPress={() => handleDeleteInvoice(true)}
              disabled={deleting}
              activeOpacity={0.7}
            >
              <Text style={styles.deleteOptionTitle}>حذف الفاتورة والمنتجات</Text>
              <Text style={styles.deleteOptionDescription}>
                حذف الفاتورة وجميع المنتجات التي تم إضافتها فقط من هذه الفاتورة
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowDeleteModal(false)}
              disabled={deleting}
            >
              <Text style={styles.modalCancelText}>إلغاء</Text>
            </TouchableOpacity>

            {deleting && (
              <View style={styles.deletingIndicator}>
                <ActivityIndicator size="small" color="#3b82f6" />
                <Text style={styles.deletingText}>جاري الحذف...</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#f5f7fa',
  },
  errorTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#374151',
    marginTop: 24,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 24,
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
  },
  infoCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  itemsSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  itemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f3f4f6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 12,
  },
  itemNumber: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemNumberText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3b82f6',
  },
  itemNameContainer: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  itemDetails: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  detailItem: {
    flex: 1,
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    minWidth: 0, // Allow flex shrinking
  },
  detailIconContainer: {
    marginBottom: 6,
  },
  detailTextContainer: {
    alignItems: 'center',
    width: '100%',
  },
  itemDetailLabel: {
    fontSize: 11,
    color: '#6b7280',
    fontWeight: '500',
    marginBottom: 4,
    textAlign: 'center',
  },
  itemDetailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  itemTotal: {
    color: '#059669',
  },
  totalCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e40af',
  },
  totalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#1e40af',
  },
  bottomSpacer: {
    height: 20,
  },
  backButtonText: {
    color: '#3b82f6',
    fontSize: 16,
    fontWeight: '600',
  },
  deleteButton: {
    padding: 8,
    marginLeft: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    alignItems: 'stretch',
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111827',
    marginTop: 12,
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
  },
  deleteOption: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    minHeight: 80,
  },
  deleteOptionOnly: {
    backgroundColor: '#fef2f2',
    borderColor: '#dc2626',
  },
  deleteOptionWithProducts: {
    backgroundColor: '#fff7ed',
    borderColor: '#f59e0b',
  },
  deleteOptionContent: {
    flex: 1,
  },
  deleteOptionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  deleteOptionDescription: {
    fontSize: 14,
    color: '#4b5563',
    lineHeight: 20,
  },
  modalCancelButton: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  deletingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    gap: 8,
  },
  deletingText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  vendorDisplayContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editVendorButton: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
  },
  editVendorContainer: {
    width: '100%',
  },
  vendorInput: {
    backgroundColor: '#f9fafb',
    borderWidth: 2,
    borderColor: '#3b82f6',
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: '#111827',
    marginBottom: 12,
    fontWeight: '600',
  },
  vendorActions: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelVendorButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
  },
  cancelVendorText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
  },
  saveVendorButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  saveVendorText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },
});

