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
  Alert,
} from 'react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Package, TrendingUp, TrendingDown, Search, Pencil, ArrowLeft, Trash2, Percent } from 'lucide-react-native';
import { supabase } from '../lib/supabase';
import { getCurrentUserId, signInAnonymously } from '../lib/auth';
import { Product } from '../types';

export default function ProductsScreen() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [languageFilter, setLanguageFilter] = useState<'all' | 'arabic' | 'foreign'>('all');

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

  // Check if product name contains Arabic characters
  const isArabic = (text: string): boolean => {
    const arabicRegex = /[\u0600-\u06FF]/;
    return arabicRegex.test(text);
  };

  // Filter products based on search query, price filter, and language filter
  const filteredProducts = useMemo(() => {
    let filtered = products;

    // Apply price filter if provided
    if (params.filter) {
      filtered = filtered.filter((product) => {
        if (!product.previous_cost_price) {
          return params.filter === 'stable';
        }

        if (params.filter === 'increased') {
          return product.cost_price > product.previous_cost_price;
        } else if (params.filter === 'decreased') {
          return product.cost_price < product.previous_cost_price;
        } else if (params.filter === 'stable') {
          return product.cost_price === product.previous_cost_price;
        }

        return true;
      });
    }

    // Apply language filter
    if (languageFilter !== 'all') {
      filtered = filtered.filter((product) => {
        const hasArabic = isArabic(product.name);
        if (languageFilter === 'arabic') {
          return hasArabic;
        } else if (languageFilter === 'foreign') {
          return !hasArabic;
        }
        return true;
      });
    }

    // Apply search query filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((product) =>
        product.name.toLowerCase().includes(query)
      );
    }

    return filtered;
  }, [products, searchQuery, params.filter, languageFilter]);

  // Calculate statistics for filtered products
  const stats = useMemo(() => {
    const totalItems = filteredProducts.reduce((sum, p) => sum + p.quantity, 0);
    const totalValue = filteredProducts.reduce((sum, p) => sum + (p.quantity * p.cost_price), 0);
    
    // Calculate average margin percentage
    const averageMargin = filteredProducts.length > 0
      ? filteredProducts.reduce((sum, p) => sum + p.margin_percent, 0) / filteredProducts.length
      : 0;

    return {
      totalItems,
      totalValue,
      averageMargin,
    };
  }, [filteredProducts]);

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
        setError('تعذر التحقق من الهوية');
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
        console.log('Last invoice total:', lastInvoice.total_amount);
      }
    } catch (err: any) {
      console.error('Error fetching products:', err);
      setError(err.message || 'فشل تحميل المنتجات');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await initializeAndFetch();
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeleteProduct = async (productId: string, productName: string) => {
      Alert.alert(
      'حذف المنتج',
      `هل أنت متأكد من حذف "${productName}"؟\n\nلا يمكن التراجع عن هذا الإجراء.`,
      [
        {
          text: 'إلغاء',
          style: 'cancel',
        },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeletingId(productId);
              const userId = await getCurrentUserId();
              
              if (!userId) {
                Alert.alert('خطأ', 'تعذر التحقق من الهوية');
                setDeletingId(null);
                return;
              }

              // First, remove product_id from all invoice_items to preserve purchase history
              const { error: unlinkError } = await supabase
                .from('invoice_items')
                .update({ product_id: null })
                .eq('product_id', productId);

              if (unlinkError) {
                console.error('Error unlinking invoice items:', unlinkError);
                // Continue anyway - try to delete the product
              }

              // Now delete the product
              const { error: deleteError } = await supabase
                .from('products')
                .delete()
                .eq('id', productId)
                .eq('user_id', userId);

              if (deleteError) {
                throw deleteError;
              }

              // Refresh the list
              await initializeAndFetch();
              Alert.alert('نجح', 'تم حذف المنتج بنجاح');
            } catch (error: any) {
              console.error('Error deleting product:', error);
              Alert.alert('خطأ', error.message || 'فشل حذف المنتج');
            } finally {
              setDeletingId(null);
            }
          },
        },
      ]
    );
  };

  const getPriceTrend = (product: Product) => {
    if (!product.previous_cost_price) {
      return null;
    }

    if (product.cost_price > product.previous_cost_price) {
      return 'up';
    } else if (product.cost_price < product.previous_cost_price) {
      return 'down';
    }

    return null;
  };

  const getPriceChangePercent = (product: Product): number | null => {
    if (!product.previous_cost_price) {
      return null;
    }
    const change = ((product.cost_price - product.previous_cost_price) / product.previous_cost_price) * 100;
    return change;
  };

  if (loading && products.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>جاري تحميل المنتجات...</Text>
      </View>
    );
  }

  if (error && products.length === 0) {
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

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <ArrowLeft size={24} color="#111827" />
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>
              {params.filter === 'increased' ? 'الأسعار زادت' :
               params.filter === 'decreased' ? 'الأسعار نقصت' :
               params.filter === 'stable' ? 'الأسعار ثابتة' :
               'المنتجات'}
            </Text>
            <Text style={styles.headerSubtitle}>
              {filteredProducts.length} من {products.length} منتج
            </Text>
          </View>
          <View style={styles.statsBadge}>
            <Package size={20} color="#3b82f6" />
            <Text style={styles.statsNumber}>{products.length}</Text>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Search size={20} color="#6b7280" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="البحث في المنتجات..."
            placeholderTextColor="#9ca3af"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={styles.clearButton}
            >
              <Text style={styles.clearButtonText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Language Filter Buttons */}
        <View style={styles.languageFilterContainer}>
          <TouchableOpacity
            onPress={() => setLanguageFilter('all')}
            style={[
              styles.languageFilterButton,
              languageFilter === 'all' && styles.languageFilterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.languageFilterText,
                languageFilter === 'all' && styles.languageFilterTextActive,
              ]}
            >
              الكل
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setLanguageFilter('arabic')}
            style={[
              styles.languageFilterButton,
              languageFilter === 'arabic' && styles.languageFilterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.languageFilterText,
                languageFilter === 'arabic' && styles.languageFilterTextActive,
              ]}
            >
              عربية
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setLanguageFilter('foreign')}
            style={[
              styles.languageFilterButton,
              languageFilter === 'foreign' && styles.languageFilterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.languageFilterText,
                languageFilter === 'foreign' && styles.languageFilterTextActive,
              ]}
            >
              أجنبية
            </Text>
          </TouchableOpacity>
        </View>

        {/* Statistics Cards */}
        {filteredProducts.length > 0 && (
          <>
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>المنتجات</Text>
                <Text style={styles.statValue}>{filteredProducts.length}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>إجمالي القطع</Text>
                <Text style={styles.statValue}>{stats.totalItems}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>القيمة</Text>
                <Text style={styles.statValue}>{stats.totalValue.toFixed(0)} دج</Text>
              </View>
            </View>

            {/* Average Margin Card */}
            <View style={styles.averageMarginCard}>
              <View style={styles.averageMarginHeader}>
                <Percent size={20} color="#3b82f6" />
                <Text style={styles.averageMarginTitle}>متوسط هامش الربح</Text>
              </View>
              <Text style={styles.averageMarginValue}>
                {stats.averageMargin.toFixed(1)}%
              </Text>
              <Text style={styles.averageMarginSubtext}>
                متوسط لـ {filteredProducts.length} منتج
              </Text>
            </View>
          </>
        )}

        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        )}
      </View>

      {/* Products List */}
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
        {filteredProducts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Package size={80} color="#d1d5db" />
            <Text style={styles.emptyTitle}>
              {params.filter
                ? `لا توجد منتجات بأسعار ${params.filter === 'increased' ? 'زادت' : params.filter === 'decreased' ? 'نقصت' : 'ثابتة'}`
                : searchQuery
                ? 'لم يتم العثور على منتجات'
                : 'لا توجد منتجات بعد'}
            </Text>
            <Text style={styles.emptyText}>
              {params.filter
                ? `لا توجد منتجات بأسعار ${params.filter === 'increased' ? 'زادت' : params.filter === 'decreased' ? 'نقصت' : 'ثابتة'} في الوقت الحالي.`
                : searchQuery
                ? `لا توجد منتجات تطابق "${searchQuery}"`
                : 'ابدأ بمسح فاتورة أو\nإضافة العناصر يدوياً'}
            </Text>
            {(searchQuery || params.filter) && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  if (params.filter) {
                    router.replace('/products');
                  }
                }}
                style={styles.clearSearchButton}
              >
                <Text style={styles.clearSearchButtonText}>
                  {params.filter ? 'عرض جميع المنتجات' : 'مسح البحث'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredProducts.map((product) => {
            const trend = getPriceTrend(product);
            const changePercent = getPriceChangePercent(product);
            return (
              <TouchableOpacity
                key={product.id}
                style={styles.productCard}
                onPress={() => router.push(`/edit-product?productId=${product.id}`)}
                activeOpacity={0.7}
              >
                <View style={styles.productHeader}>
                  <View style={styles.productNameContainer}>
                    <Text style={styles.productName} numberOfLines={2}>
                      {product.name}
                    </Text>
                    {trend && (
                      <View style={[
                        styles.trendBadge,
                        trend === 'up' ? styles.trendBadgeUp : styles.trendBadgeDown
                      ]}>
                        {trend === 'up' ? (
                          <>
                            <TrendingUp size={18} color="#dc2626" />
                            {changePercent !== null && (
                              <Text style={styles.trendTextUp}>
                                +{changePercent.toFixed(1)}%
                              </Text>
                            )}
                          </>
                        ) : (
                          <>
                            <TrendingDown size={18} color="#059669" />
                            {changePercent !== null && (
                              <Text style={styles.trendTextDown}>
                                {changePercent.toFixed(1)}%
                              </Text>
                            )}
                          </>
                        )}
                      </View>
                    )}
                  </View>
                  <View style={styles.actionButtons}>
                    <TouchableOpacity
                      onPress={(e) => {
                        e.stopPropagation();
                        router.push(`/edit-product?productId=${product.id}`);
                      }}
                      style={styles.editButton}
                    >
                      <Pencil size={18} color="#3b82f6" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={(e) => {
                        e.stopPropagation();
                        handleDeleteProduct(product.id, product.name);
                      }}
                      style={styles.deleteButton}
                      disabled={deletingId === product.id}
                    >
                      {deletingId === product.id ? (
                        <ActivityIndicator size="small" color="#ef4444" />
                      ) : (
                        <Trash2 size={18} color="#ef4444" />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.productDetails}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>الكمية</Text>
                    <Text style={styles.detailValue}>
                      {product.quantity} قطعة
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>سعر التكلفة</Text>
                    <Text style={styles.detailValue}>
                      {product.cost_price.toFixed(2)} دج
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>سعر البيع</Text>
                    <Text style={styles.detailValue}>
                      {product.selling_price.toFixed(2)} دج
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>الهامش</Text>
                    <View style={styles.marginContainer}>
                      <Text style={styles.marginValue}>
                        {product.margin_percent.toFixed(1)}%
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
        <View style={styles.bottomSpacer} />
      </ScrollView>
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
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  backButton: {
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
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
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
  clearSearchButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#3b82f6',
    borderRadius: 8,
  },
  clearSearchButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  productCard: {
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
  productHeader: {
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  productNameContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  productName: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    lineHeight: 28,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 4,
  },
  trendBadgeUp: {
    backgroundColor: '#fee2e2',
  },
  trendBadgeDown: {
    backgroundColor: '#d1fae5',
  },
  trendTextUp: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
    marginLeft: 2,
  },
  trendTextDown: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
    marginLeft: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  editButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
  },
  deleteButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  productDetails: {
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  detailLabel: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  marginContainer: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  marginValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#10b981',
  },
  bottomSpacer: {
    height: 20,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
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
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  averageMarginHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  averageMarginTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e40af',
  },
  averageMarginValue: {
    fontSize: 32,
    fontWeight: '800',
    color: '#1e40af',
    marginBottom: 4,
  },
  averageMarginSubtext: {
    fontSize: 12,
    color: '#3b82f6',
    fontWeight: '500',
  },
  languageFilterContainer: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
    marginTop: 12,
  },
  languageFilterButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    borderWidth: 2,
    borderColor: '#e5e7eb',
    alignItems: 'center',
  },
  languageFilterButtonActive: {
    backgroundColor: '#3b82f6',
    borderColor: '#3b82f6',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  languageFilterText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#6b7280',
  },
  languageFilterTextActive: {
    color: '#ffffff',
  },
});

