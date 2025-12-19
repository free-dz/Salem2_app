import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Modal,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Package, User, Save, Plus, Trash2, Percent, TrendingUp, TrendingDown, Minus, X, Building2 } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { getCurrentUserId, signInAnonymously } from '../lib/auth';
import { extractInvoiceData } from '../services/aiService';
import { ReviewItem } from '../types';

export default function ReviewScreen() {
  const params = useLocalSearchParams<{ hasImage?: string; hasMultipleImages?: string; imageCount?: string }>();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [defaultMargin, setDefaultMargin] = useState('20');
  const [processingStatus, setProcessingStatus] = useState<string>('');
  const [showPriceStats, setShowPriceStats] = useState(false);
  const [priceStats, setPriceStats] = useState<{
    increased: number;
    decreased: number;
    stable: number;
    new: number;
  } | null>(null);

  // Load default margin from settings on mount
  useEffect(() => {
    loadDefaultMargin();
  }, []);

  const loadDefaultMargin = async () => {
    try {
      const DEFAULT_MARGIN_KEY = 'default_margin_percent';
      const savedMargin = await AsyncStorage.getItem(DEFAULT_MARGIN_KEY);
      if (savedMargin) {
        setDefaultMargin(savedMargin);
      }
    } catch (error) {
      console.error('Error loading default margin:', error);
      // Keep default value of '20'
    }
  };

  useEffect(() => {
    if (params.hasMultipleImages === 'true') {
      loadAndProcessMultipleImages();
    } else if (params.hasImage === 'true') {
      loadAndProcessImage();
    } else {
      setItems([createEmptyItem()]);
    }
  }, [params.hasImage, params.hasMultipleImages]);

  const loadAndProcessImage = async () => {
    try {
      setProcessingImage(true);
      const STORAGE_KEY = 'pending_image_base64';
      const imageBase64 = await AsyncStorage.getItem(STORAGE_KEY);
      
      if (!imageBase64) {
        Alert.alert('Error', 'No image found');
        setItems([createEmptyItem()]);
        return;
      }

      await AsyncStorage.removeItem(STORAGE_KEY);
      await processImageWithAI(imageBase64);
    } catch (error: any) {
      console.error('Error loading image:', error);
      Alert.alert('Error', error.message || 'Failed to load image');
      setItems([createEmptyItem()]);
      setProcessingImage(false);
    }
  };

  const loadAndProcessMultipleImages = async () => {
    try {
      setProcessingImage(true);
      const STORAGE_KEY = 'pending_images_base64';
      const imagesJson = await AsyncStorage.getItem(STORAGE_KEY);
      
      if (!imagesJson) {
        Alert.alert('Error', 'No images found');
        setItems([createEmptyItem()]);
        return;
      }

      const imagesBase64: string[] = JSON.parse(imagesJson);
      await AsyncStorage.removeItem(STORAGE_KEY);

      if (imagesBase64.length === 0) {
        Alert.alert('Error', 'No images to process');
        setItems([createEmptyItem()]);
        return;
      }

      // Process all images and merge items
      const allItems: ReviewItem[] = [];
      let processedCount = 0;

      for (let i = 0; i < imagesBase64.length; i++) {
        try {
          setProcessingStatus(`Processing invoice ${i + 1} of ${imagesBase64.length}...`);
          const extracted = await extractInvoiceData(imagesBase64[i]);

          // Store invoice date and vendor from first invoice
          if (i === 0) {
            if (extracted.invoice_date) {
              setInvoiceDate(extracted.invoice_date);
            }
            if (extracted.vendor) {
              setVendorName(extracted.vendor);
            }
          }

          // Add items from this invoice
          const reviewItems: ReviewItem[] = extracted.items.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unit_price: item.unit_price,
            is_carton: false,
            pack_size: '',
          }));

          allItems.push(...reviewItems);
          processedCount++;
        } catch (error: any) {
          console.error(`Error processing image ${i + 1}:`, error);
          // Continue with other images
        }
      }

      if (allItems.length > 0) {
        setItems(allItems);
        Alert.alert(
          'Success',
          `Processed ${processedCount} of ${imagesBase64.length} invoice(s). Found ${allItems.length} items.`
        );
      } else {
        Alert.alert('Error', 'No items could be extracted from the invoices');
        setItems([createEmptyItem()]);
      }
    } catch (error: any) {
      console.error('Error loading images:', error);
      Alert.alert('Error', error.message || 'Failed to load images');
      setItems([createEmptyItem()]);
    } finally {
      setProcessingImage(false);
      setProcessingStatus('');
    }
  };

  const [invoiceDate, setInvoiceDate] = useState<string | null>(null);
  const [vendorName, setVendorName] = useState<string | null>(null);

  const processImageWithAI = async (imageBase64: string) => {
    try {
      setProcessingImage(true);
      const extracted = await extractInvoiceData(imageBase64);

      // Store invoice date and vendor for later use
      if (extracted.invoice_date) {
        setInvoiceDate(extracted.invoice_date);
      }
      if (extracted.vendor) {
        setVendorName(extracted.vendor);
      }

      const reviewItems: ReviewItem[] = extracted.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        is_carton: false,
        pack_size: '',
      }));

      setItems(reviewItems.length > 0 ? reviewItems : [createEmptyItem()]);
    } catch (error: any) {
      console.error('Error processing image:', error);
      Alert.alert('Error', error.message || 'Failed to process image');
      setItems([createEmptyItem()]);
    } finally {
      setProcessingImage(false);
    }
  };

  const createEmptyItem = (): ReviewItem => ({
    name: '',
    quantity: '',
    unit_price: '',
    is_carton: false,
    pack_size: '',
  });

  const addItem = () => {
    setItems([...items, createEmptyItem()]);
  };

  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    } else {
      Alert.alert('Cannot remove', 'At least one item is required');
    }
  };

  const updateItem = (index: number, field: keyof ReviewItem, value: string | boolean) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    setItems(updated);
  };

  const toggleCartonMode = (index: number) => {
    const updated = [...items];
    updated[index].is_carton = !updated[index].is_carton;
    if (!updated[index].is_carton) {
      updated[index].pack_size = '';
    }
    setItems(updated);
  };

  const calculateUnitCost = (item: ReviewItem): number | null => {
    if (!item.is_carton || !item.pack_size || !item.unit_price) {
      return null;
    }

    const packSize = parseFloat(item.pack_size);
    const cartonPrice = parseFloat(item.unit_price);

    if (isNaN(packSize) || isNaN(cartonPrice) || packSize <= 0) {
      return null;
    }

    return cartonPrice / packSize;
  };

  // Check for duplicate invoice based on date and items order
  const checkDuplicateInvoice = async (
    userId: string,
    invoiceDate: string,
    currentItems: ReviewItem[]
  ): Promise<boolean> => {
    try {
      // Normalize current items: create a signature based on item names and quantities in order
      // We need to calculate the invoice quantity (before carton unpacking) for comparison
      const normalizeItem = (item: ReviewItem) => {
        const name = item.name.trim().toLowerCase();
        let qty: number;
        
        // Calculate invoice quantity (same as what will be saved in invoice_items)
        if (item.is_carton && item.pack_size.trim()) {
          const packSize = parseFloat(item.pack_size);
          const userQty = parseFloat(item.quantity.trim());
          if (!isNaN(packSize) && !isNaN(userQty)) {
            qty = userQty; // Cartons quantity (before unpacking)
          } else {
            qty = parseFloat(item.quantity.trim()) || 0;
          }
        } else {
          qty = parseFloat(item.quantity.trim()) || 0;
        }
        
        return `${name}:${qty}`;
      };
      
      const currentSignature = currentItems
        .map(normalizeItem)
        .join('|');

      // Find invoices with the same date
      const { data: existingInvoices, error } = await supabase
        .from('invoices')
        .select('id')
        .eq('user_id', userId)
        .eq('invoice_date', invoiceDate);

      if (error || !existingInvoices || existingInvoices.length === 0) {
        return false; // No invoices with same date, not a duplicate
      }

      // Check each invoice with the same date
      for (const invoice of existingInvoices) {
        // Get items for this invoice, ordered by creation time
        const { data: invoiceItems, error: itemsError } = await supabase
          .from('invoice_items')
          .select('product_name_snapshot, quantity')
          .eq('invoice_id', invoice.id)
          .order('created_at', { ascending: true });

        if (itemsError || !invoiceItems || invoiceItems.length === 0) {
          continue;
        }

        // Normalize existing invoice items
        const existingSignature = invoiceItems
          .map((item) => `${item.product_name_snapshot.trim().toLowerCase()}:${item.quantity}`)
          .join('|');

        // Compare signatures
        if (currentSignature === existingSignature) {
          console.log('Duplicate invoice found:', invoice.id);
          return true; // Found a duplicate
        }
      }

      return false; // No duplicate found
    } catch (err) {
      console.error('Error checking for duplicate invoice:', err);
      return false; // On error, allow saving (fail open)
    }
  };

  // Proceed with saving after user confirms
  const proceedWithSave = async (userId: string, finalInvoiceDate: string) => {
    try {
      // Create invoice first
      const { data: invoiceData, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          user_id: userId,
          vendor_name: vendorName || null,
          invoice_date: finalInvoiceDate,
          total_amount: 0,
        })
        .select()
        .single();

      if (invoiceError) {
        console.error('Error creating invoice:', invoiceError);
        Alert.alert('Error', `Failed to create invoice: ${invoiceError.message}`);
        setLoading(false);
        return;
      }

      await processInvoiceItems(invoiceData.id, userId);
    } catch (error: any) {
      console.error('Error in proceedWithSave:', error);
      Alert.alert('Error', error.message || 'Failed to save invoice');
      setLoading(false);
    }
  };

  // Process and save invoice items
  const processInvoiceItems = async (invoiceId: string, userId: string) => {
    try {
      const marginPercent = parseFloat(defaultMargin) || 20;
      let invoiceTotal = 0;
      let successCount = 0;

      // Track price changes for statistics
      const priceChanges = {
        increased: 0,
        decreased: 0,
        stable: 0,
        new: 0,
      };

      // Process each item and save to Supabase
      for (const item of items) {
        let finalQty: number;
        let finalPrice: number;
        let invoiceItemQty: number; // Quantity for invoice (before carton unpacking)
        let invoiceItemPrice: number; // Price for invoice (before carton unpacking)

        if (item.is_carton) {
          const packSize = parseFloat(item.pack_size);
          const userQty = parseFloat(item.quantity);
          const cartonPrice = parseFloat(item.unit_price);

          if (isNaN(packSize) || isNaN(userQty) || isNaN(cartonPrice)) {
            Alert.alert('Error', `Invalid values for item: ${item.name}`);
            continue;
          }

          finalQty = userQty * packSize;
          finalPrice = cartonPrice / packSize;
          invoiceItemQty = userQty; // Cartons in invoice
          invoiceItemPrice = cartonPrice; // Price per carton
        } else {
          finalQty = parseFloat(item.quantity);
          finalPrice = parseFloat(item.unit_price);

          if (isNaN(finalQty) || isNaN(finalPrice)) {
            Alert.alert('Error', `Invalid values for item: ${item.name}`);
            continue;
          }

          invoiceItemQty = finalQty;
          invoiceItemPrice = finalPrice;
        }

        // Get existing product to check if it's new or existing
        let isExistingProduct = false;
        let oldCostPrice: number | null = null;
        try {
          const { data: existingProduct } = await supabase
            .from('products')
            .select('cost_price, previous_cost_price')
            .eq('user_id', userId)
            .eq('name', item.name.trim())
            .maybeSingle();
          
          if (existingProduct) {
            isExistingProduct = true;
            oldCostPrice = existingProduct.cost_price;
          }
        } catch (err) {
          // Product doesn't exist yet, will be new
          isExistingProduct = false;
        }

        // Save product
        const { error: rpcError } = await supabase.rpc('handle_product_upsert', {
          p_user_id: userId,
          p_name: item.name.trim(),
          p_qty: finalQty,
          p_price: finalPrice,
          p_default_margin: marginPercent,
        });

        if (rpcError) {
          console.error('Error saving item:', rpcError);
          Alert.alert('Error', `Failed to save ${item.name}: ${rpcError.message}`);
          continue;
        }

        // Check price change after saving
        try {
          const { data: updatedProduct } = await supabase
            .from('products')
            .select('cost_price, previous_cost_price')
            .eq('user_id', userId)
            .eq('name', item.name.trim())
            .maybeSingle();

          if (updatedProduct) {
            if (!isExistingProduct) {
              // New product (didn't exist before)
              priceChanges.new++;
            } else {
              // Product existed before - check if price changed
              if (updatedProduct.previous_cost_price !== null) {
                // Has previous_cost_price (price was updated)
                if (updatedProduct.cost_price > updatedProduct.previous_cost_price) {
                  priceChanges.increased++;
                } else if (updatedProduct.cost_price < updatedProduct.previous_cost_price) {
                  priceChanges.decreased++;
                } else {
                  priceChanges.stable++;
                }
              } else if (oldCostPrice !== null && updatedProduct.cost_price !== oldCostPrice) {
                // Price changed but previous_cost_price not set yet (first update)
                if (updatedProduct.cost_price > oldCostPrice) {
                  priceChanges.increased++;
                } else {
                  priceChanges.decreased++;
                }
              } else {
                // Price didn't change
                priceChanges.stable++;
              }
            }
          }
        } catch (err) {
          console.error('Error checking price change:', err);
          // If we can't check, assume it's a new product
          if (!isExistingProduct) {
            priceChanges.new++;
          }
        }

        // Save invoice item
        const itemTotal = invoiceItemQty * invoiceItemPrice;
        invoiceTotal += itemTotal;

        // Try to get product_id from products table
        let productId = null;
        try {
          const { data: productData } = await supabase
            .from('products')
            .select('id')
            .eq('user_id', userId)
            .eq('name', item.name.trim())
            .single();
          productId = productData?.id || null;
        } catch (err) {
          // Product might not exist yet, that's okay
          console.log('Product not found, will save without product_id');
        }

        // Save invoice item with correct column names matching the schema
        const invoiceItemData: any = {
          invoice_id: invoiceId,
          quantity: invoiceItemQty,
          unit_price: invoiceItemPrice,
          line_total: itemTotal,
          product_name_snapshot: item.name.trim(),
        };

        // Add product_id if available
        if (productId) {
          invoiceItemData.product_id = productId;
        }

        const { error: invoiceItemError } = await supabase
          .from('invoice_items')
          .insert(invoiceItemData);

        if (invoiceItemError) {
          console.error('Error saving invoice item:', invoiceItemError);
          // Continue even if invoice item fails - product is already saved via RPC
        } else {
          successCount++;
          console.log('✅ Successfully saved invoice item');
        }
      }

      // Update invoice total
      const { error: updateInvoiceError } = await supabase
        .from('invoices')
        .update({ total_amount: invoiceTotal })
        .eq('id', invoiceId);

      if (updateInvoiceError) {
        console.error('Error updating invoice total:', updateInvoiceError);
      }

      if (successCount > 0) {
        // Show price statistics if there are any changes
        const hasPriceChanges = priceChanges.increased > 0 || priceChanges.decreased > 0 || priceChanges.stable > 0 || priceChanges.new > 0;
        
        if (hasPriceChanges) {
          setPriceStats(priceChanges);
          setShowPriceStats(true);
        } else {
          Alert.alert(
            'Success',
            `${successCount} item(s) saved successfully!\nInvoice Total: ${invoiceTotal.toFixed(2)} DA`,
            [
              {
                text: 'OK',
                onPress: () => router.back(),
              },
            ]
          );
        }
      }
    } catch (error: any) {
      console.error('Error processing invoice items:', error);
      Alert.alert('Error', error.message || 'Failed to save items');
      setLoading(false);
    }
  };

  const saveItems = async () => {
    try {
      setLoading(true);

      // Validate items
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.name.trim()) {
          Alert.alert('Validation Error', `Item ${i + 1}: Name is required`);
          setLoading(false);
          return;
        }
        if (!item.quantity.trim()) {
          Alert.alert('Validation Error', `Item ${i + 1}: Quantity is required`);
          setLoading(false);
          return;
        }
        if (!item.unit_price.trim()) {
          Alert.alert('Validation Error', `Item ${i + 1}: Unit price is required`);
          setLoading(false);
          return;
        }
        if (item.is_carton && !item.pack_size.trim()) {
          Alert.alert('Validation Error', `Item ${i + 1}: Pack size is required for carton items`);
          setLoading(false);
          return;
        }
      }

      const marginPercent = parseFloat(defaultMargin) || 20;

      // Get user ID
      let userId = await getCurrentUserId();
      if (!userId) {
        userId = await signInAnonymously();
      }

      if (!userId) {
        Alert.alert('Error', 'Unable to authenticate. Please check your Supabase configuration.');
        setLoading(false);
        return;
      }

      // Prepare invoice date
      const finalInvoiceDate = invoiceDate || new Date().toISOString().split('T')[0];

      // Check for duplicate invoice before creating
      const isDuplicate = await checkDuplicateInvoice(userId, finalInvoiceDate, items);
      if (isDuplicate) {
        Alert.alert(
          'Duplicate Invoice Detected',
          'This invoice appears to be a duplicate. It has the same date and items as an existing invoice. Please verify before saving.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => setLoading(false),
            },
            {
              text: 'Save Anyway',
              style: 'destructive',
              onPress: () => proceedWithSave(userId, finalInvoiceDate),
            },
          ]
        );
        return;
      }

      // Create invoice first
      const { data: invoiceData, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          user_id: userId,
          vendor_name: vendorName || null, // Use extracted vendor name from AI
          invoice_date: finalInvoiceDate, // Use extracted date from AI or current date
          total_amount: 0, // Will be calculated
        })
        .select()
        .single();

      if (invoiceError) {
        console.error('Error creating invoice:', invoiceError);
        Alert.alert('Error', `Failed to create invoice: ${invoiceError.message}`);
        setLoading(false);
        return;
      }

      // Process invoice items
      await processInvoiceItems(invoiceData.id, userId);
    } catch (error: any) {
      console.error('Error saving items:', error);
      Alert.alert('Error', error.message || 'Failed to save items');
    } finally {
      setLoading(false);
    }
  };

  if (processingImage) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>
          {processingStatus || 'Processing invoice with AI...'}
        </Text>
        <Text style={styles.loadingSubtext}>Please wait</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Vendor Name Section */}
        <View style={styles.vendorCard}>
          <View style={styles.vendorHeader}>
            <Building2 size={24} color="#3b82f6" />
            <Text style={styles.vendorHeaderTitle}>اسم المورد</Text>
          </View>
          <View style={styles.vendorInputContainer}>
            <TextInput
              value={vendorName || ''}
              onChangeText={(text) => setVendorName(text || null)}
              style={styles.vendorInput}
              placeholder="أدخل اسم المورد (اختياري)"
              placeholderTextColor="#9ca3af"
            />
          </View>
        </View>

        {/* Header Section */}
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <Percent size={24} color="#3b82f6" />
            <Text style={styles.headerTitle}>Default Margin</Text>
          </View>
          <View style={styles.marginInputContainer}>
            <TextInput
              value={defaultMargin}
              onChangeText={setDefaultMargin}
              keyboardType="numeric"
              style={styles.marginInput}
              placeholder="20"
            />
            <Text style={styles.percentLabel}>%</Text>
          </View>
        </View>

        {/* Items List */}
        {items.map((item, index) => {
          const unitCost = calculateUnitCost(item);
          return (
            <View key={index} style={styles.itemCard}>
              {/* Item Header */}
              <View style={styles.itemHeader}>
                <View style={styles.itemNumberBadge}>
                  <Text style={styles.itemNumberText}>{index + 1}</Text>
                </View>
                <Text style={styles.itemTitle}>Item {index + 1}</Text>
                {items.length > 1 && (
                  <TouchableOpacity
                    onPress={() => removeItem(index)}
                    style={styles.deleteButton}
                  >
                    <Trash2 size={18} color="#ef4444" />
                  </TouchableOpacity>
                )}
              </View>

              {/* Product Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Product Name</Text>
                <TextInput
                  value={item.name}
                  onChangeText={(text) => updateItem(index, 'name', text)}
                  style={styles.textInput}
                  placeholder="Enter product name"
                  placeholderTextColor="#9ca3af"
                />
              </View>

              {/* Carton Toggle */}
              <View style={styles.toggleContainer}>
                <TouchableOpacity
                  onPress={() => toggleCartonMode(index)}
                  style={[
                    styles.toggleButton,
                    !item.is_carton && styles.toggleButtonActive,
                  ]}
                >
                  <User size={18} color={!item.is_carton ? '#ffffff' : '#6b7280'} />
                  <Text
                    style={[
                      styles.toggleText,
                      !item.is_carton && styles.toggleTextActive,
                    ]}
                  >
                    Unit
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => toggleCartonMode(index)}
                  style={[
                    styles.toggleButton,
                    item.is_carton && styles.toggleButtonActive,
                  ]}
                >
                  <Package size={18} color={item.is_carton ? '#ffffff' : '#6b7280'} />
                  <Text
                    style={[
                      styles.toggleText,
                      item.is_carton && styles.toggleTextActive,
                    ]}
                  >
                    Carton
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Pack Size Input (only for carton) */}
              {item.is_carton && (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Pack Size</Text>
                  <TextInput
                    value={item.pack_size}
                    onChangeText={(text) => updateItem(index, 'pack_size', text)}
                    keyboardType="numeric"
                    style={[styles.textInput, styles.cartonInput]}
                    placeholder="e.g., 12"
                    placeholderTextColor="#9ca3af"
                  />
                  {unitCost !== null && (
                    <View style={styles.unitCostBadge}>
                      <Text style={styles.unitCostText}>
                        Unit cost: {unitCost.toFixed(2)} DA
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* Quantity */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Quantity {item.is_carton ? '(Cartons)' : '(Units)'}
                </Text>
                <TextInput
                  value={item.quantity}
                  onChangeText={(text) => updateItem(index, 'quantity', text)}
                  keyboardType="numeric"
                  style={styles.textInput}
                  placeholder="Enter quantity"
                  placeholderTextColor="#9ca3af"
                />
              </View>

              {/* Unit Price */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Price {item.is_carton ? '(Per Carton)' : '(Per Unit)'} (DA)
                </Text>
                <TextInput
                  value={item.unit_price}
                  onChangeText={(text) => updateItem(index, 'unit_price', text)}
                  keyboardType="numeric"
                  style={styles.textInput}
                  placeholder="Enter price"
                  placeholderTextColor="#9ca3af"
                />
              </View>
            </View>
          );
        })}

        {/* Add Item Button */}
        <TouchableOpacity
          onPress={addItem}
          style={styles.addButton}
        >
          <Plus size={20} color="#3b82f6" />
          <Text style={styles.addButtonText}>Add Item</Text>
        </TouchableOpacity>

        {/* Spacer for Save Button */}
        <View style={styles.spacer} />
      </ScrollView>

      {/* Price Statistics Modal */}
      <Modal
        visible={showPriceStats}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setShowPriceStats(false);
          router.back();
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Price Changes Summary</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowPriceStats(false);
                  router.back();
                }}
                style={styles.modalCloseButton}
              >
                <X size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <View style={styles.statsContainer}>
              {priceStats && (
                <>
                  {priceStats.increased > 0 && (
                    <TouchableOpacity
                      onPress={() => {
                        setShowPriceStats(false);
                        router.push('/products?filter=increased');
                      }}
                      style={[styles.statCard, styles.increasedCard]}
                    >
                      <TrendingUp size={32} color="#ef4444" />
                      <Text style={styles.statNumber}>{priceStats.increased}</Text>
                      <Text style={styles.statLabel}>Price Increased</Text>
                    </TouchableOpacity>
                  )}

                  {priceStats.decreased > 0 && (
                    <TouchableOpacity
                      onPress={() => {
                        setShowPriceStats(false);
                        router.push('/products?filter=decreased');
                      }}
                      style={[styles.statCard, styles.decreasedCard]}
                    >
                      <TrendingDown size={32} color="#10b981" />
                      <Text style={styles.statNumber}>{priceStats.decreased}</Text>
                      <Text style={styles.statLabel}>Price Decreased</Text>
                    </TouchableOpacity>
                  )}

                  {priceStats.stable > 0 && (
                    <TouchableOpacity
                      onPress={() => {
                        setShowPriceStats(false);
                        router.push('/products?filter=stable');
                      }}
                      style={[styles.statCard, styles.stableCard]}
                    >
                      <Minus size={32} color="#6b7280" />
                      <Text style={styles.statNumber}>{priceStats.stable}</Text>
                      <Text style={styles.statLabel}>Price Stable</Text>
                    </TouchableOpacity>
                  )}

                  {priceStats.new > 0 && (
                    <View style={[styles.statCard, styles.newCard]}>
                      <Package size={32} color="#3b82f6" />
                      <Text style={styles.statNumber}>{priceStats.new}</Text>
                      <Text style={styles.statLabel}>New Products</Text>
                    </View>
                  )}
                </>
              )}
            </View>

            <TouchableOpacity
              onPress={() => {
                setShowPriceStats(false);
                router.back();
              }}
              style={styles.modalButton}
            >
              <Text style={styles.modalButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Save Button - Fixed at bottom */}
      <View style={styles.footer}>
        <TouchableOpacity
          onPress={saveItems}
          disabled={loading || items.length === 0}
          style={[
            styles.saveButton,
            (loading || items.length === 0) && styles.saveButtonDisabled,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              <Save size={22} color="#ffffff" />
              <Text style={styles.saveButtonText}>
                Save {items.length} Item{items.length !== 1 ? 's' : ''}
              </Text>
            </>
          )}
        </TouchableOpacity>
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
    fontWeight: '600',
  },
  loadingSubtext: {
    marginTop: 8,
    fontSize: 14,
    color: '#9ca3af',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100, // Space for fixed save button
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginLeft: 8,
  },
  marginInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 2,
    borderColor: '#e5e7eb',
  },
  marginInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  percentLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#6b7280',
    marginLeft: 8,
  },
  itemCard: {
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
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  itemNumberBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemNumberText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  itemTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  deleteButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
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
  cartonInput: {
    borderWidth: 2,
    borderColor: '#ef4444',
    backgroundColor: '#fef2f2',
  },
  unitCostBadge: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#fee2e2',
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  unitCostText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '600',
  },
  toggleContainer: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 12,
  },
  toggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  toggleButtonActive: {
    backgroundColor: '#3b82f6',
    borderColor: '#2563eb',
  },
  toggleText: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '600',
    color: '#6b7280',
  },
  toggleTextActive: {
    color: '#ffffff',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    borderWidth: 2,
    borderColor: '#e5e7eb',
    borderStyle: 'dashed',
  },
  addButtonText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
    color: '#3b82f6',
  },
  spacer: {
    height: 20,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10b981',
    paddingVertical: 18,
    borderRadius: 12,
    shadowColor: '#10b981',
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
    marginLeft: 10,
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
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
    shadowRadius: 12,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  modalCloseButton: {
    padding: 4,
  },
  statsContainer: {
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  increasedCard: {
    backgroundColor: '#fef2f2',
    borderWidth: 2,
    borderColor: '#fee2e2',
  },
  decreasedCard: {
    backgroundColor: '#f0fdf4',
    borderWidth: 2,
    borderColor: '#dcfce7',
  },
  stableCard: {
    backgroundColor: '#f9fafb',
    borderWidth: 2,
    borderColor: '#e5e7eb',
  },
  newCard: {
    backgroundColor: '#eff6ff',
    borderWidth: 2,
    borderColor: '#dbeafe',
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
    minWidth: 40,
  },
  statLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  vendorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 0,
  },
  vendorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  vendorHeaderTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginLeft: 8,
    letterSpacing: 0.2,
  },
  vendorInputContainer: {
    backgroundColor: '#f9fafb',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  vendorInput: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    textAlign: 'right',
  },
  modalButton: {
    backgroundColor: '#3b82f6',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
  },
});
