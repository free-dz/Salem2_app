import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { ArrowLeft, FileText, Calendar, DollarSign, Building2, Package } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { getCurrentUserId, signInAnonymously } from '../lib/auth';

interface Invoice {
  id: string;
  invoice_date: string | null;
  vendor_name: string | null;
  total_amount: number;
  created_at: string;
  items_count?: number;
}

export default function InvoicesScreen() {
  const params = useLocalSearchParams<{ productName?: string }>();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refresh data when screen comes into focus (but not on initial mount)
  useFocusEffect(
    useCallback(() => {
      // Only refresh if we already have data (to avoid double loading on initial mount)
      if (invoices.length > 0 || !loading) {
        refreshInvoices(false); // false = don't show loading indicator
      }
    }, [invoices.length, loading, params.productName])
  );

  useEffect(() => {
    // Refresh when productName parameter changes
    if (params.productName) {
      refreshInvoices(true);
    }
  }, [params.productName]);

  const refreshInvoices = async (showLoading: boolean = true) => {
    try {
      if (showLoading) {
        setLoading(true);
      }
      setError(null);

      let userId = await getCurrentUserId();
      if (!userId) {
        userId = await signInAnonymously();
      }

      if (!userId) {
        setError('تعذر التحقق من الهوية');
        setLoading(false);
        return;
      }

      // Fetch invoices - filter by product name if provided
      let invoicesQuery = supabase
        .from('invoices')
        .select('id, invoice_date, vendor_name, total_amount, created_at')
        .eq('user_id', userId);

      // If productName filter is provided, only get invoices that contain this product
      if (params.productName) {
        const productName = decodeURIComponent(params.productName);
        // Get invoice IDs that contain this product
        const { data: invoiceItems, error: itemsError } = await supabase
          .from('invoice_items')
          .select('invoice_id, invoices!inner(user_id)')
          .eq('invoices.user_id', userId)
          .ilike('product_name_snapshot', `%${productName.trim()}%`);

        if (itemsError) {
          console.error('Error fetching invoice items:', itemsError);
        }

        if (invoiceItems && invoiceItems.length > 0) {
          const invoiceIds = [...new Set(invoiceItems.map(item => item.invoice_id))];
          invoicesQuery = invoicesQuery.in('id', invoiceIds);
        } else {
          // No invoices found with this product, set empty array
          setInvoices([]);
          if (showLoading) {
            setLoading(false);
          }
          setRefreshing(false);
          return;
        }
      }

      const { data: invoicesData, error: invoicesError } = await invoicesQuery
        .order('invoice_date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });

      if (invoicesError) {
        throw invoicesError;
      }

      // Get items count for each invoice
      const invoicesWithCounts = await Promise.all(
        (invoicesData || []).map(async (invoice) => {
          const { count, error: countError } = await supabase
            .from('invoice_items')
            .select('*', { count: 'exact', head: true })
            .eq('invoice_id', invoice.id);

          return {
            ...invoice,
            items_count: countError ? 0 : (count || 0),
          };
        })
      );

      setInvoices(invoicesWithCounts);
    } catch (err: any) {
      console.error('Error loading invoices:', err);
      setError(err.message || 'فشل تحميل الفواتير');
    } finally {
      if (showLoading) {
        setLoading(false);
      }
      setRefreshing(false);
    }
  };

  const loadInvoices = async () => {
    await refreshInvoices(true);
  };

  useEffect(() => {
    loadInvoices();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshInvoices(false); // Don't show main loading, only refresh indicator
    } finally {
      setRefreshing(false);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'غير معروف';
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

  const viewInvoiceDetails = (invoiceId: string) => {
    router.push(`/invoice-details?invoiceId=${encodeURIComponent(invoiceId)}`);
  };

  if (loading && invoices.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>جاري تحميل الفواتير...</Text>
      </View>
    );
  }

  if (error && invoices.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <FileText size={64} color="#9ca3af" />
        <Text style={styles.errorTitle}>تعذر التحميل</Text>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity
          onPress={loadInvoices}
          style={styles.retryButton}
        >
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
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
          <Text style={styles.headerTitle}>
            {params.productName ? `فواتير: ${decodeURIComponent(params.productName)}` : 'الفواتير'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {invoices.length} فاتورة{invoices.length !== 1 ? 'ات' : ''}
            {params.productName && ` تحتوي على "${decodeURIComponent(params.productName)}"`}
          </Text>
        </View>
      </View>

      {/* Invoices List */}
      {invoices.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FileText size={64} color="#d1d5db" />
          <Text style={styles.emptyTitle}>لا توجد فواتير</Text>
          <Text style={styles.emptyText}>
            {params.productName 
              ? `لا توجد فواتير تحتوي على "${decodeURIComponent(params.productName)}"`
              : 'لم تقم بمسح أي فواتير بعد'}
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/scan')}
            style={styles.scanButton}
          >
            <Text style={styles.scanButtonText}>مسح أول فاتورة</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl 
              refreshing={refreshing} 
              onRefresh={onRefresh}
              tintColor="#3b82f6"
              colors={['#3b82f6']}
            />
          }
          showsVerticalScrollIndicator={false}
          bounces={true}
        >
          {invoices.map((invoice) => (
            <TouchableOpacity
              key={invoice.id}
              onPress={() => viewInvoiceDetails(invoice.id)}
              style={styles.invoiceCard}
              activeOpacity={0.7}
            >
              <View style={styles.cardHeader}>
                <View style={styles.invoiceIcon}>
                  <FileText size={24} color="#3b82f6" />
                </View>
                <View style={styles.cardHeaderContent}>
                  <Text style={styles.invoiceTitle}>
                    {invoice.vendor_name || 'بائع غير معروف'}
                  </Text>
                  <View style={styles.dateRow}>
                    <Calendar size={14} color="#6b7280" />
                    <Text style={styles.dateText}>
                      {formatDate(invoice.invoice_date || invoice.created_at)}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.cardDetails}>
                <View style={styles.detailRow}>
                  <View style={styles.detailItem}>
                    <View style={styles.detailIconWrapper}>
                      <DollarSign size={18} color="#059669" />
                    </View>
                    <View style={styles.detailContent}>
                      <Text style={styles.detailLabel}>الإجمالي</Text>
                      <Text style={styles.detailValue} numberOfLines={1}>
                        {invoice.total_amount?.toFixed(2) || '0.00'} دج
                      </Text>
                    </View>
                  </View>
                  <View style={styles.detailItem}>
                    <View style={styles.detailIconWrapper}>
                      <Package size={18} color="#3b82f6" />
                    </View>
                    <View style={styles.detailContent}>
                      <Text style={styles.detailLabel}>العناصر</Text>
                      <Text style={styles.detailValue}>
                        {invoice.items_count || 0}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          ))}
          <View style={styles.bottomSpacer} />
        </ScrollView>
      )}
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
  retryButton: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#374151',
    marginTop: 24,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 24,
  },
  scanButton: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  scanButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    flexGrow: 1,
  },
  invoiceCard: {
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
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  invoiceIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  cardHeaderContent: {
    flex: 1,
  },
  invoiceTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
    flexShrink: 1,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  cardDetails: {
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailItem: {
    flex: 1,
    backgroundColor: '#f9fafb',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    minWidth: 0, // Allow flex shrinking
  },
  detailIconWrapper: {
    marginBottom: 6,
  },
  detailContent: {
    alignItems: 'center',
    width: '100%',
  },
  detailLabel: {
    fontSize: 11,
    color: '#6b7280',
    fontWeight: '500',
    marginBottom: 4,
    textAlign: 'center',
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  bottomSpacer: {
    height: 20,
  },
});

