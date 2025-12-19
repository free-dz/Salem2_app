import { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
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
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadInvoices();
  }, []);

  const loadInvoices = async () => {
    try {
      setLoading(true);
      setError(null);

      let userId = await getCurrentUserId();
      if (!userId) {
        userId = await signInAnonymously();
      }

      if (!userId) {
        setError('Unable to authenticate');
        setLoading(false);
        return;
      }

      // Fetch all invoices for this user
      const { data: invoicesData, error: invoicesError } = await supabase
        .from('invoices')
        .select('id, invoice_date, vendor_name, total_amount, created_at')
        .eq('user_id', userId)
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
      setError(err.message || 'Failed to load invoices');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadInvoices();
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

  const viewInvoiceDetails = (invoiceId: string) => {
    router.push(`/invoice-details?invoiceId=${encodeURIComponent(invoiceId)}`);
  };

  if (loading && invoices.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading invoices...</Text>
      </View>
    );
  }

  if (error && invoices.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <FileText size={64} color="#9ca3af" />
        <Text style={styles.errorTitle}>Unable to Load</Text>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity
          onPress={loadInvoices}
          style={styles.retryButton}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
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
          <Text style={styles.headerTitle}>Invoices</Text>
          <Text style={styles.headerSubtitle}>
            {invoices.length} invoice{invoices.length !== 1 ? 's' : ''}
          </Text>
        </View>
      </View>

      {/* Invoices List */}
      {invoices.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FileText size={64} color="#d1d5db" />
          <Text style={styles.emptyTitle}>No Invoices</Text>
          <Text style={styles.emptyText}>
            You haven't scanned any invoices yet
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/scan')}
            style={styles.scanButton}
          >
            <Text style={styles.scanButtonText}>Scan First Invoice</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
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
                    {invoice.vendor_name || 'Unknown Vendor'}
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
                    <DollarSign size={18} color="#059669" />
                    <Text style={styles.detailLabel}>Total</Text>
                    <Text style={styles.detailValue}>
                      {invoice.total_amount?.toFixed(2) || '0.00'} DA
                    </Text>
                  </View>
                  <View style={styles.detailItem}>
                    <Package size={18} color="#3b82f6" />
                    <Text style={styles.detailLabel}>Items</Text>
                    <Text style={styles.detailValue}>
                      {invoice.items_count || 0}
                    </Text>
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
  },
  cardDetails: {
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  detailItem: {
    flex: 1,
    backgroundColor: '#f9fafb',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
    marginTop: 8,
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  bottomSpacer: {
    height: 20,
  },
});

