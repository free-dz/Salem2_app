import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  TextInput,
} from 'react-native';
import { router } from 'expo-router';
import { Camera, Edit, Package, TrendingUp, TrendingDown, AlertTriangle, Minus, List, Settings, Percent, FileText } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { getCurrentUserId, signInAnonymously } from '../lib/auth';
import { Product } from '../types';

export default function Dashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInvoiceTotal, setLastInvoiceTotal] = useState<number | null>(null);

  useEffect(() => {
    initializeAndFetch();
  }, []);


  const initializeAndFetch = async () => {
    try {
      setLoading(true);
      setError(null);

      const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl || supabaseUrl.includes('placeholder')) {
        setError('Supabase not configured');
        setProducts([]);
        setLoading(false);
        return;
      }

      let userId = await getCurrentUserId();
      if (!userId) {
        console.log('No existing user, signing in anonymously...');
        userId = await signInAnonymously();
      }

      if (!userId) {
        setError('Unable to authenticate');
        setProducts([]);
        setLoading(false);
        return;
      }

      console.log('Fetching products for user:', userId.substring(0, 8) + '...');

      const { data, error: fetchError } = await supabase
        .from('products')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });

      if (fetchError) {
        console.error('Supabase fetch error:', fetchError);
        throw fetchError;
      }

      console.log(`✅ Loaded ${data?.length || 0} products for user ${userId.substring(0, 8)}...`);
      
      if (data && data.length > 0) {
        console.log('Sample product:', data[0].name);
      }
      
      setProducts(data || []);

      // Fetch last invoice total
      const { data: lastInvoice, error: invoiceError } = await supabase
        .from('invoices')
        .select('total_amount')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (!invoiceError && lastInvoice) {
        setLastInvoiceTotal(lastInvoice.total_amount);
        console.log('Last invoice total:', lastInvoice.total_amount);
      } else {
        setLastInvoiceTotal(null);
      }
    } catch (err: any) {
      console.error('Error fetching products:', err);
      setError(err.message || 'Failed to load products');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await initializeAndFetch();
    setRefreshing(false);
  };


  // Calculate statistics
  const stats = useMemo(() => {
    const priceIncreased = products.filter((p) => {
      if (!p.previous_cost_price) return false;
      return p.cost_price > p.previous_cost_price;
    }).length;

    const priceDecreased = products.filter((p) => {
      if (!p.previous_cost_price) return false;
      return p.cost_price < p.previous_cost_price;
    }).length;

    const priceStable = products.filter((p) => {
      if (!p.previous_cost_price) return true;
      return p.cost_price === p.previous_cost_price;
    }).length;

    const lowStock = products.filter((p) => p.quantity < 10).length;

    const totalItems = products.reduce((sum, p) => sum + p.quantity, 0);

    // Calculate average margin percentage
    const averageMargin = products.length > 0
      ? products.reduce((sum, p) => sum + p.margin_percent, 0) / products.length
      : 0;

    return {
      priceIncreased,
      priceDecreased,
      priceStable,
      lowStock,
      totalItems,
      averageMargin,
    };
  }, [products]);

  if (loading && products.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading inventory...</Text>
      </View>
    );
  }

  if (error && products.length === 0 && !loading) {
    return (
      <View style={styles.errorContainer}>
        <Package size={64} color="#9ca3af" />
        <Text style={styles.errorTitle}>Unable to Load</Text>
        <Text style={styles.errorText}>{error}</Text>
        <Text style={styles.errorHint}>
          Make sure Supabase is configured correctly in your .env file
        </Text>
        <TouchableOpacity
          onPress={initializeAndFetch}
          style={styles.retryButton}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const totalValue = products.reduce((sum, p) => sum + (p.quantity * p.cost_price), 0);

  return (
    <View style={styles.container}>
      {/* Header Stats */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>Inventory</Text>
            <Text style={styles.headerSubtitle}>Manage your products</Text>
          </View>
          <View style={styles.headerRight}>
            <View style={styles.statsBadge}>
              <Package size={20} color="#3b82f6" />
              <Text style={styles.statsNumber}>{products.length}</Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/settings')}
              style={styles.settingsButton}
            >
              <Settings size={24} color="#6b7280" />
            </TouchableOpacity>
          </View>
        </View>

        {/* View Products and Invoices Buttons */}
        <View style={styles.headerButtonsRow}>
          <TouchableOpacity
            onPress={() => router.push('/products')}
            style={[styles.viewProductsButton, styles.headerButton]}
          >
            <List size={20} color="#ffffff" />
            <Text style={styles.viewProductsButtonText}>View Products</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            onPress={() => router.push('/invoices')}
            style={[styles.viewInvoicesButton, styles.headerButton]}
          >
            <FileText size={20} color="#ffffff" />
            <Text style={styles.viewInvoicesButtonText}>View Invoices</Text>
          </TouchableOpacity>
        </View>

        {products.length > 0 && (
          <>
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Total Products</Text>
                <Text style={styles.statValue}>{products.length}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Total Items</Text>
                <Text style={styles.statValue}>{stats.totalItems}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Inventory Value</Text>
                <Text style={styles.statValue}>{totalValue.toFixed(0)} DA</Text>
              </View>
            </View>

            {/* Average Margin Card */}
            <View style={styles.averageMarginCard}>
              <View style={styles.averageMarginHeader}>
                <Percent size={24} color="#3b82f6" />
                <Text style={styles.averageMarginTitle}>Average Profit Margin</Text>
              </View>
              <Text style={styles.averageMarginValue}>
                {stats.averageMargin.toFixed(1)}%
              </Text>
              <Text style={styles.averageMarginSubtext}>
                Average margin across all {products.length} product{products.length !== 1 ? 's' : ''}
              </Text>
            </View>

            {/* Price Change Statistics */}
            <View style={styles.priceStatsContainer}>
              <Text style={styles.priceStatsTitle}>Price Changes</Text>
              <View style={styles.priceStatsRow}>
                <TouchableOpacity
                  onPress={() => router.push('/products?filter=increased')}
                  style={[styles.priceStatCard, styles.priceIncreasedCard]}
                  activeOpacity={0.7}
                >
                  <TrendingUp size={20} color="#dc2626" />
                  <View style={styles.priceStatContent}>
                    <Text style={styles.priceStatValue}>{stats.priceIncreased}</Text>
                    <Text style={styles.priceStatLabel}>Increased</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/products?filter=decreased')}
                  style={[styles.priceStatCard, styles.priceDecreasedCard]}
                  activeOpacity={0.7}
                >
                  <TrendingDown size={20} color="#059669" />
                  <View style={styles.priceStatContent}>
                    <Text style={styles.priceStatValue}>{stats.priceDecreased}</Text>
                    <Text style={styles.priceStatLabel}>Decreased</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/products?filter=stable')}
                  style={[styles.priceStatCard, styles.priceStableCard]}
                  activeOpacity={0.7}
                >
                  <Minus size={20} color="#6b7280" />
                  <View style={styles.priceStatContent}>
                    <Text style={styles.priceStatValue}>{stats.priceStable}</Text>
                    <Text style={styles.priceStatLabel}>Stable</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {/* Low Stock Alert */}
            {stats.lowStock > 0 && (
              <View style={styles.alertCard}>
                <AlertTriangle size={20} color="#f59e0b" />
                <View style={styles.alertContent}>
                  <Text style={styles.alertTitle}>Low Stock Alert</Text>
                  <Text style={styles.alertText}>
                    {stats.lowStock} product{stats.lowStock !== 1 ? 's' : ''} with less than 10 units
                  </Text>
                </View>
              </View>
            )}
          </>
        )}

        {lastInvoiceTotal !== null && (
          <View style={styles.invoiceCard}>
            <Text style={styles.invoiceLabel}>Last Invoice Total</Text>
            <Text style={styles.invoiceValue}>{lastInvoiceTotal.toFixed(2)} DA</Text>
          </View>
        )}

        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        )}
      </View>

      {/* Quick Actions */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {products.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Package size={80} color="#d1d5db" />
            <Text style={styles.emptyTitle}>No products yet</Text>
            <Text style={styles.emptyText}>
              Start by scanning an invoice or{'\n'}adding items manually
            </Text>
          </View>
        ) : null}

        {/* Quick Actions - Always show */}
        <View style={styles.quickActionsContainer}>
          <Text style={styles.quickActionsTitle}>Quick Actions</Text>
          
          {products.length > 0 && (
            <TouchableOpacity
              onPress={() => router.push('/products')}
              style={styles.quickActionCard}
            >
              <Package size={32} color="#3b82f6" />
              <Text style={styles.quickActionTitle}>View All Products</Text>
              <Text style={styles.quickActionSubtitle}>
                Browse and manage {products.length} products
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.push('/invoices')}
            style={styles.quickActionCard}
          >
            <FileText size={32} color="#059669" />
            <Text style={styles.quickActionTitle}>View Invoices</Text>
            <Text style={styles.quickActionSubtitle}>
              View all scanned invoices
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Floating Action Buttons */}
      <View style={styles.fabContainer}>
        <TouchableOpacity
          onPress={() => router.push('/scan')}
          style={[styles.fab, styles.fabPrimary]}
        >
          <Camera size={24} color="#ffffff" />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/review')}
          style={[styles.fab, styles.fabSecondary]}
        >
          <Edit size={24} color="#ffffff" />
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f7fa',
    padding: 32,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
    marginTop: 16,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 12,
  },
  errorHint: {
    fontSize: 14,
    color: '#9ca3af',
    textAlign: 'center',
    marginBottom: 24,
    fontStyle: 'italic',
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
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  settingsButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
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
  statsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 8,
  },
  statsNumber: {
    fontSize: 20,
    fontWeight: '700',
    color: '#3b82f6',
  },
  headerButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  headerButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  viewProductsButton: {
    backgroundColor: '#3b82f6',
    shadowColor: '#3b82f6',
  },
  viewProductsButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  viewInvoicesButton: {
    backgroundColor: '#059669',
    shadowColor: '#059669',
  },
  viewInvoicesButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#111827',
    padding: 0,
  },
  clearButton: {
    padding: 4,
  },
  clearButtonText: {
    fontSize: 18,
    color: '#9ca3af',
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#f9fafb',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  statLabel: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  averageMarginCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 16,
    padding: 20,
    marginTop: 12,
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  averageMarginHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  averageMarginTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e40af',
  },
  averageMarginValue: {
    fontSize: 36,
    fontWeight: '800',
    color: '#1e40af',
    marginBottom: 4,
  },
  averageMarginSubtext: {
    fontSize: 12,
    color: '#3b82f6',
    fontWeight: '500',
  },
  errorBanner: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#fef2f2',
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444',
  },
  errorBannerText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '500',
  },
  invoiceCard: {
    marginTop: 12,
    backgroundColor: '#eff6ff',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  invoiceLabel: {
    fontSize: 12,
    color: '#1e40af',
    fontWeight: '600',
    marginBottom: 4,
  },
  invoiceValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#1e40af',
  },
  priceStatsContainer: {
    marginTop: 16,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  priceStatsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 12,
  },
  priceStatsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  priceStatCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    gap: 10,
  },
  priceIncreasedCard: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fee2e2',
  },
  priceDecreasedCard: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#d1fae5',
  },
  priceStableCard: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  priceStatContent: {
    flex: 1,
  },
  priceStatValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 2,
  },
  priceStatLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#6b7280',
  },
  alertCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    padding: 14,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
    gap: 12,
  },
  alertContent: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400e',
    marginBottom: 2,
  },
  alertText: {
    fontSize: 12,
    color: '#78350f',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 32,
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
    lineHeight: 24,
  },
  quickActionsContainer: {
    marginTop: 8,
  },
  quickActionsTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 16,
  },
  quickActionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  quickActionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginTop: 12,
    marginBottom: 4,
  },
  quickActionSubtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
  },
  bottomSpacer: {
    height: 100,
  },
  fabContainer: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    gap: 12,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fabPrimary: {
    backgroundColor: '#3b82f6',
  },
  fabSecondary: {
    backgroundColor: '#10b981',
  },
});
