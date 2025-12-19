import { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Calendar, Package, DollarSign, Hash } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { getCurrentUserId } from '../lib/auth';
import { PurchaseHistory } from '../types';

export default function ProductHistoryScreen() {
  const params = useLocalSearchParams<{ productId: string; productName: string }>();
  const [history, setHistory] = useState<PurchaseHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.productId && params.productName) {
      loadPurchaseHistory();
    }
  }, [params.productId, params.productName]);

  const loadPurchaseHistory = async () => {
    try {
      setLoading(true);
      setError(null);

      const userId = await getCurrentUserId();
      if (!userId) {
        setError('Unable to authenticate');
        setLoading(false);
        return;
      }

      // Get all invoice items for this product
      // We'll search by multiple methods to ensure we get ALL purchases
      
      let invoiceItems: any[] = [];
      
      // Method 1: Get items by product_id if available
      if (params.productId) {
        const { data: itemsById, error: errorById } = await supabase
          .from('invoice_items')
          .select(`
            id,
            invoice_id,
            product_id,
            product_name_snapshot,
            quantity,
            unit_price,
            line_total,
            created_at,
            invoices!inner (
              id,
              invoice_date,
              created_at,
              user_id
            )
          `)
          .eq('invoices.user_id', userId)
          .eq('product_id', params.productId)
          .order('invoice_date', { ascending: false, foreignTable: 'invoices', nullsFirst: false })
          .order('created_at', { ascending: false });

        if (errorById) {
          console.error('Error fetching by product_id:', errorById);
        } else if (itemsById) {
          invoiceItems = itemsById;
          console.log(`Found ${itemsById.length} items by product_id: ${params.productId}`);
        }
      }

      // Method 2: Get items by product_name_snapshot (to catch any that don't have product_id)
      // Normalize the product name for better matching
      const normalizedName = params.productName.trim();
      
      // Try exact match first
      const { data: itemsByNameExact, error: errorByNameExact } = await supabase
        .from('invoice_items')
        .select(`
          id,
          invoice_id,
          product_id,
          product_name_snapshot,
          quantity,
          unit_price,
          line_total,
          created_at,
          invoices!inner (
            id,
            invoice_date,
            created_at,
            user_id
          )
        `)
        .eq('invoices.user_id', userId)
        .ilike('product_name_snapshot', normalizedName)
        .order('invoice_date', { ascending: false, foreignTable: 'invoices', nullsFirst: false })
        .order('created_at', { ascending: false });

      // Also try partial match (more flexible)
      const { data: itemsByNamePartial, error: errorByNamePartial } = await supabase
        .from('invoice_items')
        .select(`
          id,
          invoice_id,
          product_id,
          product_name_snapshot,
          quantity,
          unit_price,
          line_total,
          created_at,
          invoices!inner (
            id,
            invoice_date,
            created_at,
            user_id
          )
        `)
        .eq('invoices.user_id', userId)
        .ilike('product_name_snapshot', `%${normalizedName}%`)
        .order('invoice_date', { ascending: false, foreignTable: 'invoices', nullsFirst: false })
        .order('created_at', { ascending: false });

      if (errorByNameExact) {
        console.error('Error fetching by name (exact):', errorByNameExact);
      }
      if (errorByNamePartial) {
        console.error('Error fetching by name (partial):', errorByNamePartial);
      }

      // Merge all results
      const allItems = [
        ...invoiceItems,
        ...(itemsByNameExact || []),
        ...(itemsByNamePartial || [])
      ];

      // Remove duplicates by id using Map (more efficient)
      const uniqueItemsMap = new Map();
      allItems.forEach((item) => {
        if (!uniqueItemsMap.has(item.id)) {
          uniqueItemsMap.set(item.id, item);
        }
      });
      const uniqueItems = Array.from(uniqueItemsMap.values());

      console.log(`=== Purchase History Debug ===`);
      console.log(`Product: ${params.productName}`);
      console.log(`Product ID: ${params.productId || 'N/A'}`);
      console.log(`Total unique records: ${uniqueItems.length}`);
      console.log(`- By product_id: ${invoiceItems.length}`);
      console.log(`- By name (exact): ${itemsByNameExact?.length || 0}`);
      console.log(`- By name (partial): ${itemsByNamePartial?.length || 0}`);
      console.log(`- Total before deduplication: ${allItems.length}`);
      console.log(`- Duplicates removed: ${allItems.length - uniqueItems.length}`);
      
      // Log sample items for debugging
      if (uniqueItems.length > 0) {
        console.log(`Sample items:`, uniqueItems.slice(0, 3).map(item => ({
          id: item.id,
          name: item.product_name_snapshot,
          product_id: item.product_id,
          date: item.invoices?.invoice_date || item.invoices?.created_at
        })));
      }

      // Sort by date (most recent first)
      uniqueItems.sort((a, b) => {
        const dateA = a.invoices?.invoice_date || a.invoices?.created_at || a.created_at;
        const dateB = b.invoices?.invoice_date || b.invoices?.created_at || b.created_at;
        return new Date(dateB).getTime() - new Date(dateA).getTime();
      });

      const itemsError = null; // No error if we got here
      invoiceItems = uniqueItems;

      if (itemsError) {
        throw itemsError;
      }

      // Transform data to match PurchaseHistory interface
      const historyData: PurchaseHistory[] = (invoiceItems || []).map((item: any) => {
        // Prioritize invoice_date from invoice, fallback to invoice created_at, never use invoice_item created_at
        let purchaseDate = '';
        if (item.invoices?.invoice_date) {
          purchaseDate = item.invoices.invoice_date;
        } else if (item.invoices?.created_at) {
          // Extract date part from created_at timestamp
          purchaseDate = item.invoices.created_at.split('T')[0];
        }
        
        return {
          id: item.id,
          invoice_id: item.invoice_id,
          product_name: item.product_name_snapshot || '', // Use 'product_name_snapshot' from schema
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_price: item.line_total || item.total_price || 0, // Use 'line_total' from schema
          invoice_date: purchaseDate,
          created_at: item.created_at,
        };
      });

      setHistory(historyData);
    } catch (err: any) {
      console.error('Error loading purchase history:', err);
      setError(err.message || 'Failed to load purchase history');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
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

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading purchase history...</Text>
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
          <Text style={styles.headerTitle}>Purchase History</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {params.productName}
          </Text>
        </View>
      </View>

      {error ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            onPress={loadPurchaseHistory}
            style={styles.retryButton}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : history.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Package size={64} color="#d1d5db" />
          <Text style={styles.emptyTitle}>No Purchase History</Text>
          <Text style={styles.emptyText}>
            This product hasn't been purchased yet
          </Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {history.map((purchase, index) => (
            <View key={purchase.id} style={styles.historyCard}>
              <View style={styles.cardHeader}>
                <View style={styles.purchaseNumber}>
                  <Hash size={16} color="#3b82f6" />
                  <Text style={styles.purchaseNumberText}>Purchase #{history.length - index}</Text>
                </View>
                <View style={styles.dateBadge}>
                  <Calendar size={14} color="#6b7280" />
                  <Text style={styles.dateText}>
                    {formatDate(purchase.invoice_date)}
                  </Text>
                </View>
              </View>

              <View style={styles.detailsRow}>
                <View style={styles.detailItem}>
                  <Package size={18} color="#6b7280" />
                  <Text style={styles.detailLabel}>Quantity</Text>
                  <Text style={styles.detailValue}>{purchase.quantity}</Text>
                </View>

                <View style={styles.detailItem}>
                  <DollarSign size={18} color="#6b7280" />
                  <Text style={styles.detailLabel}>Unit Price</Text>
                  <Text style={styles.detailValue}>
                    {purchase.unit_price.toFixed(2)} DA
                  </Text>
                </View>
              </View>

              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>
                  {purchase.total_price.toFixed(2)} DA
                </Text>
              </View>
            </View>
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
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#6b7280',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  errorText: {
    fontSize: 16,
    color: '#dc2626',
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
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  historyCard: {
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  purchaseNumber: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  purchaseNumberText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
  },
  dateText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6b7280',
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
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
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    borderTopWidth: 2,
    borderTopColor: '#e5e7eb',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#3b82f6',
  },
  bottomSpacer: {
    height: 20,
  },
});

