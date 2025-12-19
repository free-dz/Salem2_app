import { useState, useEffect, useMemo, useCallback } from 'react';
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
import { router, useFocusEffect } from 'expo-router';
import { Camera, Edit, Package, TrendingUp, TrendingDown, AlertTriangle, Minus, List, Settings, Percent, FileText, Award } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { getCurrentUserId, signInAnonymously } from '../lib/auth';
import { Product } from '../types';

export default function Dashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInvoiceTotal, setLastInvoiceTotal] = useState<number | null>(null);
  const [topPurchasedProducts, setTopPurchasedProducts] = useState<Array<{ name: string; count: number }>>([]);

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

      // Fetch top purchased products
      await loadTopPurchasedProducts(userId);
    } catch (err: any) {
      console.error('Error fetching products:', err);
      setError(err.message || 'Failed to load products');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    initializeAndFetch();
  }, []);

  // Refresh data when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      // Refresh data when returning to this screen (silently, without loading indicator)
      const refreshSilently = async () => {
        try {
          setError(null);

          const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
          if (!supabaseUrl || supabaseUrl.includes('placeholder')) {
            return;
          }

          let userId = await getCurrentUserId();
          if (!userId) {
            userId = await signInAnonymously();
          }

          if (!userId) return;

          const { data, error: fetchError } = await supabase
            .from('products')
            .select('*')
            .eq('user_id', userId)
            .order('updated_at', { ascending: false });

          if (!fetchError && data) {
            setProducts(data || []);

            // Fetch last invoice total
            const { data: lastInvoice } = await supabase
              .from('invoices')
              .select('total_amount')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(1)
              .single();

            if (lastInvoice) {
              setLastInvoiceTotal(lastInvoice.total_amount);
            } else {
              setLastInvoiceTotal(null);
            }

            // Fetch top purchased products
            await loadTopPurchasedProducts(userId);
          }
        } catch (err) {
          console.error('Error refreshing data:', err);
        }
      };

      // Only refresh if we already have data (to avoid double loading on initial mount)
      if (products.length > 0) {
        refreshSilently();
      }
    }, [products.length])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await initializeAndFetch();
    } finally {
      setRefreshing(false);
    }
  };

  const loadTopPurchasedProducts = async (userId: string) => {
    try {
      // Get all invoice items for this user
      const { data: invoiceItems, error: itemsError } = await supabase
        .from('invoice_items')
        .select('product_name_snapshot, invoices!inner(user_id)')
        .eq('invoices.user_id', userId)
        .not('product_name_snapshot', 'is', null);

      if (itemsError) {
        console.error('Error fetching invoice items:', itemsError);
        return;
      }

      // Count purchases by product name
      const purchaseCounts = new Map<string, number>();
      
      if (invoiceItems) {
        invoiceItems.forEach((item) => {
          const productName = item.product_name_snapshot?.trim();
          if (productName) {
            purchaseCounts.set(
              productName,
              (purchaseCounts.get(productName) || 0) + 1
            );
          }
        });
      }

      // Convert to array and sort by count (descending)
      const topProducts = Array.from(purchaseCounts.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5); // Top 5

      setTopPurchasedProducts(topProducts);
    } catch (err) {
      console.error('Error loading top purchased products:', err);
    }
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

    const totalItems = products.reduce((sum, p) => sum + p.quantity, 0);

    // Calculate average margin percentage
    const averageMargin = products.length > 0
      ? products.reduce((sum, p) => sum + p.margin_percent, 0) / products.length
      : 0;

    return {
      priceIncreased,
      priceDecreased,
      priceStable,
      totalItems,
      averageMargin,
    };
  }, [products]);

  if (loading && products.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>جاري تحميل المخزون...</Text>
      </View>
    );
  }

  if (error && products.length === 0 && !loading) {
    return (
      <View style={styles.errorContainer}>
        <Package size={64} color="#9ca3af" />
        <Text style={styles.errorTitle}>تعذر التحميل</Text>
        <Text style={styles.errorText}>{error}</Text>
        <Text style={styles.errorHint}>
          تأكد من تكوين Supabase بشكل صحيح في ملف .env
        </Text>
        <TouchableOpacity
          onPress={initializeAndFetch}
          style={styles.retryButton}
        >
          <Text style={styles.retryButtonText}>إعادة المحاولة</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const totalValue = products.reduce((sum, p) => sum + (p.quantity * p.cost_price), 0);

  return (
    <View style={styles.container}>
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
      {/* Header Stats */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>المخزون</Text>
            <Text style={styles.headerSubtitle}>إدارة منتجاتك</Text>
          </View>
          <View style={styles.headerRight}>
            <View style={styles.statsBadge}>
              <Package size={20} color="#ffffff" />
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
            <Text style={styles.viewProductsButtonText}>عرض المنتجات</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            onPress={() => router.push('/invoices')}
            style={[styles.viewInvoicesButton, styles.headerButton]}
          >
            <FileText size={20} color="#ffffff" />
            <Text style={styles.viewInvoicesButtonText}>عرض الفواتير</Text>
          </TouchableOpacity>
        </View>

        {products.length > 0 && (
          <>
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>إجمالي المنتجات</Text>
                <Text style={styles.statValue}>{products.length}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>إجمالي القطع</Text>
                <Text style={styles.statValue}>{stats.totalItems}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>قيمة المخزون</Text>
                <Text style={styles.statValue}>{totalValue.toFixed(0)} DA</Text>
              </View>
            </View>

            {/* Average Margin Card */}
            <View style={styles.averageMarginCard}>
              <View style={styles.averageMarginHeader}>
                <Percent size={24} color="#3b82f6" />
                <Text style={styles.averageMarginTitle}>متوسط هامش الربح</Text>
              </View>
              <Text style={styles.averageMarginValue}>
                {stats.averageMargin.toFixed(1)}%
              </Text>
              <Text style={styles.averageMarginSubtext}>
                متوسط الهامش لجميع المنتجات {products.length}
              </Text>
            </View>

            {/* Top Purchased Products */}
            {topPurchasedProducts.length > 0 && (
              <View style={styles.topProductsContainer}>
                <View style={styles.topProductsHeader}>
                  <Award size={24} color="#3b82f6" />
                  <Text style={styles.topProductsTitle}>أكثر السلع شراءاً</Text>
                </View>
                <View style={styles.topProductsList}>
                  {topPurchasedProducts.map((product, index) => (
                    <TouchableOpacity
                      key={product.name}
                      style={styles.topProductItem}
                      onPress={() => router.push(`/invoices?productName=${encodeURIComponent(product.name)}`)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.topProductRank}>
                        <Text style={styles.topProductRankText}>#{index + 1}</Text>
                      </View>
                      <View style={styles.topProductInfo}>
                        <Text style={styles.topProductName} numberOfLines={1}>
                          {product.name}
                        </Text>
                        <Text style={styles.topProductCount}>
                          {product.count} فاتورة{product.count !== 1 ? 'ات' : ''}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Price Change Statistics */}
            <View style={styles.priceStatsContainer}>
              <Text style={styles.priceStatsTitle}>تغييرات الأسعار</Text>
              <View style={styles.priceStatsRow}>
                <TouchableOpacity
                  onPress={() => router.push('/products?filter=increased')}
                  style={[styles.priceStatCard, styles.priceIncreasedCard]}
                  activeOpacity={0.7}
                >
                  <TrendingUp size={24} color="#dc2626" />
                  <View style={styles.priceStatContent}>
                    <Text style={styles.priceStatValue}>{stats.priceIncreased}</Text>
                    <Text style={styles.priceStatLabel}>زادت</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/products?filter=decreased')}
                  style={[styles.priceStatCard, styles.priceDecreasedCard]}
                  activeOpacity={0.7}
                >
                  <TrendingDown size={24} color="#059669" />
                  <View style={styles.priceStatContent}>
                    <Text style={styles.priceStatValue}>{stats.priceDecreased}</Text>
                    <Text style={styles.priceStatLabel}>نقصت</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/products?filter=stable')}
                  style={[styles.priceStatCard, styles.priceStableCard]}
                  activeOpacity={0.7}
                >
                  <Minus size={24} color="#6b7280" />
                  <View style={styles.priceStatContent}>
                    <Text style={styles.priceStatValue}>{stats.priceStable}</Text>
                    <Text style={styles.priceStatLabel}>ثابتة</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

          </>
        )}

        {lastInvoiceTotal !== null && (
          <View style={styles.invoiceCard}>
            <Text style={styles.invoiceLabel}>إجمالي آخر فاتورة</Text>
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
        {products.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Package size={80} color="#d1d5db" />
            <Text style={styles.emptyTitle}>لا توجد منتجات بعد</Text>
            <Text style={styles.emptyText}>
              ابدأ بمسح فاتورة أو{'\n'}إضافة العناصر يدوياً
            </Text>
          </View>
        ) : null}

        {/* Quick Actions - Always show */}
        <View style={styles.quickActionsContainer}>
          <Text style={styles.quickActionsTitle}>إجراءات سريعة</Text>
          
          {products.length > 0 && (
            <TouchableOpacity
              onPress={() => router.push('/products')}
              style={styles.quickActionCard}
            >
              <Package size={32} color="#3b82f6" />
              <Text style={styles.quickActionTitle}>عرض جميع المنتجات</Text>
              <Text style={styles.quickActionSubtitle}>
                تصفح وإدارة {products.length} منتج
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.push('/invoices')}
            style={styles.quickActionCard}
          >
            <FileText size={32} color="#059669" />
            <Text style={styles.quickActionTitle}>عرض الفواتير</Text>
            <Text style={styles.quickActionSubtitle}>
              عرض جميع الفواتير الممسوحة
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
    backgroundColor: '#f8fafc',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#64748b',
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 32,
  },
  errorTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 16,
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  errorText: {
    fontSize: 16,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 24,
  },
  errorHint: {
    fontSize: 14,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  retryButton: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 16,
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  header: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 20,
    borderBottomWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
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
    fontSize: 32,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: -1,
  },
  headerSubtitle: {
    fontSize: 15,
    color: '#64748b',
    marginTop: 6,
    fontWeight: '500',
  },
  statsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#667eea',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
    gap: 10,
    shadowColor: '#667eea',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  statsNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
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
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 20,
    gap: 10,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  viewProductsButton: {
    backgroundColor: '#3b82f6',
    shadowColor: '#3b82f6',
  },
  viewProductsButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  viewInvoicesButton: {
    backgroundColor: '#10b981',
    shadowColor: '#10b981',
  },
  viewInvoicesButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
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
    backgroundColor: '#ffffff',
    padding: 20,
    borderRadius: 20,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  statLabel: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  averageMarginCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    marginTop: 16,
    borderWidth: 0,
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  averageMarginHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  averageMarginTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1e40af',
    letterSpacing: 0.2,
  },
  averageMarginValue: {
    fontSize: 42,
    fontWeight: '900',
    color: '#1e40af',
    marginBottom: 6,
    letterSpacing: -1,
  },
  averageMarginSubtext: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
    lineHeight: 18,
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
    marginTop: 16,
    backgroundColor: '#ffffff',
    padding: 20,
    borderRadius: 20,
    borderWidth: 0,
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  invoiceLabel: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  invoiceValue: {
    fontSize: 28,
    fontWeight: '900',
    color: '#1e40af',
    letterSpacing: -0.5,
  },
  priceStatsContainer: {
    marginTop: 16,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  priceStatsTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 16,
    letterSpacing: 0.3,
  },
  priceStatsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  priceStatCard: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 20,
    gap: 8,
    minWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  priceIncreasedCard: {
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#fee2e2',
  },
  priceDecreasedCard: {
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#d1fae5',
  },
  priceStableCard: {
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  priceStatContent: {
    alignItems: 'center',
    width: '100%',
  },
  priceStatValue: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 4,
    letterSpacing: -0.5,
  },
  priceStatLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.3,
  },
  alertCard: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 18,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#fde68a',
    gap: 14,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  alertContent: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#92400e',
    marginBottom: 4,
    letterSpacing: 0.2,
  },
  alertText: {
    fontSize: 13,
    color: '#78350f',
    fontWeight: '600',
    lineHeight: 18,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
    flexGrow: 1,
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
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 20,
    marginTop: 8,
    letterSpacing: -0.3,
  },
  quickActionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    borderWidth: 0,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 6,
  },
  quickActionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 16,
    marginBottom: 6,
    letterSpacing: 0.2,
  },
  quickActionSubtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    fontWeight: '600',
    lineHeight: 20,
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
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
  },
  fabPrimary: {
    backgroundColor: '#3b82f6',
  },
  fabSecondary: {
    backgroundColor: '#10b981',
  },
  topProductsContainer: {
    marginTop: 16,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  topProductsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 10,
  },
  topProductsTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.2,
  },
  topProductsList: {
    gap: 12,
  },
  topProductItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  topProductRank: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  topProductRankText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#ffffff',
  },
  topProductInfo: {
    flex: 1,
    minWidth: 0,
  },
  topProductName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  topProductCount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
});
