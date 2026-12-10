import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../lib/api';
import { rupees, subCategoryEmoji } from '../lib/format';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { useResponsive } from '../lib/responsive';
import { AppInput } from './ui';
import MenuProductCard from './MenuProductCard';

const SCOPES = [
  ['ALL', 'All Items'],
  ['BAR', 'Bar'],
  ['BEVERAGES', 'Soft Drinks'],
  ['FOOD', 'Food'],
  ['TOBACCO', 'Tobacco'],
];

/**
 * Full-height bottom sheet allowing waiters to search across all menu categories,
 * add/adjust items directly, and see live draft totals reflected back on the order screen.
 */
export default function MenuSearchSheet({
  open,
  onClose,
  onPlaceOrder,
  allProducts,
  groupMenuProducts,
  online,
  quantities,
  pendingVariants,
  busy,
  canAdd,
  draftCount,
  draftTotal,
  onQuantityChange,
}) {
  const { theme } = useTheme();
  const r = useResponsive();
  const insets = r.insets;
  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const reqIdRef = useRef(0);

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('ALL');
  const [searching, setSearching] = useState(false);
  const [apiResults, setApiResults] = useState(null);

  useEffect(() => {
    if (!open) {
      if (timerRef.current) clearTimeout(timerRef.current);
      reqIdRef.current += 1;
      setSearching(false);
      return;
    }
    setQuery('');
    setScope('ALL');
    setApiResults(null);
    const t = setTimeout(() => {
      inputRef.current?.focus?.();
    }, 140);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const term = query.trim();
    if (term.length < 3 || !online) {
      reqIdRef.current += 1;
      setApiResults(null);
      setSearching(false);
      return undefined;
    }

    setSearching(true);
    timerRef.current = setTimeout(async () => {
      const reqId = ++reqIdRef.current;
      try {
        const res = await staffApi.get(`/menu?q=${encodeURIComponent(term)}`);
        if (reqId !== reqIdRef.current) return;
        const list = Array.isArray(res?.menu) ? res.menu : null;
        setApiResults(list ? groupMenuProducts(list) : null);
      } catch {
        if (reqId === reqIdRef.current) setApiResults(null);
      } finally {
        if (reqId === reqIdRef.current) setSearching(false);
      }
    }, 280);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [open, query, online, groupMenuProducts]);

  const availableScopes = useMemo(() => {
    const present = new Set(allProducts.map((p) => p.type));
    return SCOPES.filter(([key]) => key === 'ALL' || present.has(key));
  }, [allProducts]);

  const results = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const base = trimmed.length >= 3 && Array.isArray(apiResults) ? apiResults : allProducts;
    return base.filter((p) => {
      if (scope !== 'ALL' && p.type !== scope) return false;
      if (!trimmed) return true;
      return `${p.name} ${p.category} ${p.type} ${p.variants.map((v) => v.size).join(' ')}`
        .toLowerCase()
        .includes(trimmed);
    });
  }, [allProducts, apiResults, query, scope]);

  const cols = r.twoColOnTablet;
  const sheetHeight = Math.round(r.height * (r.isLandscape ? 0.94 : 0.92));

  return (
    <Modal visible={open} transparent statusBarTranslucent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end' }}
      >
        <Pressable
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.72)',
          }}
        />

        <View
          style={{
            width: '100%',
            maxWidth: r.sheetMaxWidth || r.contentMaxWidth,
            alignSelf: 'center',
            height: sheetHeight,
            backgroundColor: theme.sheetBg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderTopWidth: 1.5,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderColor: theme.isDark ? 'rgba(196, 181, 253, 0.28)' : theme.glassStrongBorder,
            overflow: 'hidden',
            elevation: 24,
          }}
        >
          {/* Header + Search input + Scope filters */}
          <LinearGradient
            colors={theme.sheetHeaderGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              paddingTop: 8,
              paddingBottom: 12,
              paddingHorizontal: 16,
              borderBottomWidth: 1,
              borderBottomColor: theme.line,
              gap: 10,
            }}
          >
            <View
              style={{
                alignSelf: 'center',
                width: 40,
                height: 4,
                borderRadius: 999,
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.16)',
              }}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View style={{ width: 4, height: 22, borderRadius: 2, backgroundColor: theme.accentSolid }} />
                <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 19, color: theme.content }}>
                  Search Menu
                </Text>
                <View
                  style={{
                    borderRadius: 999,
                    backgroundColor: theme.accentBg,
                    paddingHorizontal: 9,
                    paddingVertical: 2,
                  }}
                >
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, color: theme.accent }}>
                    {results.length}
                  </Text>
                </View>
                {searching ? <ActivityIndicator size="small" color={theme.accent} /> : null}
              </View>

              <Pressable
                unstable_pressDelay={0}
                onPress={onClose}
                hitSlop={8}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  borderRadius: 999,
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.content }}>Close</Text>
                <Ionicons name="close-outline" size={16} color={theme.contentMuted} />
              </Pressable>
            </View>

            <View style={{ position: 'relative', justifyContent: 'center' }}>
              <Ionicons
                name="search-outline"
                size={18}
                color={theme.accentSolid}
                style={{ position: 'absolute', left: 13, zIndex: 2 }}
              />
              <AppInput
                ref={inputRef}
                disableAutoScroll
                returnKeyType="search"
                placeholder="Search Beer, Whisky, Chicken 65, Soda…"
                value={query}
                onChangeText={setQuery}
                style={{
                  minHeight: 46,
                  borderRadius: 14,
                  paddingLeft: 40,
                  paddingRight: query ? 38 : 14,
                  borderColor: theme.accentBorder,
                }}
              />
              {query ? (
                <Pressable
                  unstable_pressDelay={0}
                  hitSlop={6}
                  accessibilityLabel="Clear search"
                  onPress={() => setQuery('')}
                  style={{
                    position: 'absolute',
                    right: 10,
                    width: 26,
                    height: 26,
                    borderRadius: 999,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: theme.surfaceSoft,
                  }}
                >
                  <Ionicons name="close-outline" size={16} color={theme.contentMuted} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 6, paddingRight: 6 }}
            >
              {availableScopes.map(([key, label]) => {
                const active = scope === key;
                return (
                  <Pressable
                    key={key}
                    unstable_pressDelay={0}
                    onPress={() => setScope(key)}
                    style={({ pressed }) => ({
                      borderRadius: 999,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderWidth: 1,
                      borderColor: active ? theme.accentSolid : theme.line,
                      backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
                      opacity: pressed ? 0.8 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontFamily: active ? FONTS.sansBold : FONTS.sansSemi,
                        fontSize: 12.5,
                        color: active ? theme.accent : theme.contentMuted,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </LinearGradient>

          {/* Scrollable matching menu cards */}
          <FlatList
            key={`cols-${cols}`}
            data={results}
            numColumns={cols}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={12}
            maxToRenderPerBatch={12}
            windowSize={7}
            keyExtractor={(m) => `${m.type}-${m.category}-${m.name}-${m.origin}`}
            contentContainerStyle={{
              padding: 14,
              gap: 10,
              paddingBottom: 24,
            }}
            columnWrapperStyle={cols > 1 ? { gap: 10 } : undefined}
            ListEmptyComponent={
              <View style={{ paddingVertical: 42, alignItems: 'center', gap: 8 }}>
                <Ionicons name="search-outline" size={32} color={theme.contentSubtle} />
                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 14.5, color: theme.contentMuted, textAlign: 'center' }}>
                  {searching ? 'Searching menu…' : 'No matching menu items found.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <MenuProductCard
                product={item}
                icon={subCategoryEmoji(item.category, item.type)}
                quantities={quantities}
                pendingVariants={pendingVariants}
                busy={busy}
                canAdd={canAdd}
                compact={!r.isTablet}
                showCategoryBadge
                onQuantityChange={onQuantityChange}
                style={cols > 1 ? { flex: 1 } : undefined}
              />
            )}
          />

          {/* Sticky Footer with Live Order Summary */}
          <View
            style={{
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom + 10, 14),
              borderTopWidth: 1,
              borderTopColor: theme.line,
              backgroundColor: theme.sheetBg,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                {draftCount > 0 ? `${draftCount} ${draftCount === 1 ? 'item' : 'items'} in draft` : 'No items selected'}
              </Text>
              <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 15, color: draftCount > 0 ? theme.accent : theme.contentMuted }}>
                {draftCount > 0 ? rupees(draftTotal) : 'Tap + to add items'}
              </Text>
            </View>

            <Pressable
              unstable_pressDelay={0}
              onPress={onClose}
              style={({ pressed }) => ({
                height: 44,
                borderRadius: 13,
                paddingHorizontal: 16,
                borderWidth: 1,
                borderColor: theme.glassBorder,
                backgroundColor: theme.surfaceSoft,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>Done</Text>
            </Pressable>

            {draftCount > 0 && onPlaceOrder ? (
              <Pressable
                unstable_pressDelay={0}
                onPress={() => {
                  onClose();
                  onPlaceOrder();
                }}
                style={({ pressed }) => ({
                  height: 44,
                  borderRadius: 13,
                  overflow: 'hidden',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 14,
                  opacity: pressed ? 0.9 : 1,
                })}
              >
                <LinearGradient
                  colors={['#16A34A', '#15803D']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                />
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: '#FFFFFF' }}>Place Order</Text>
                <Ionicons name="chevron-forward-outline" size={16} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
