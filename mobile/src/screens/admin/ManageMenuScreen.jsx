import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { staffApi } from '../../lib/api';
import { rupees } from '../../lib/format';
import { useLive } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AppSwitch,
  AuroraBg,
  Chip,
  EditIconButton,
  ErrorToast,
  GhostButton,
  GlassCard,
  PageHeader,
  PrimaryButton,
  SelectSheet,
  Sheet,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';
import MenuWorkbook from '../../components/MenuWorkbook';

const PAGE_SIZE = 30;
const SIZES = [
  '30 ml',
  '60 ml',
  '90 ml',
  '180 ml',
  '330 ml',
  '500 ml',
  '650 ml',
  '750 ml bottle',
  'Glass',
  'Pitcher',
  'Bottle',
  'Can',
  'Plate',
  'Half',
  'Full',
];

const TYPE_LABELS = {
  BAR: 'Bar',
  FOOD: 'Food',
  BEVERAGES: 'Soft Drinks',
  TOBACCO: 'Tobacco',
};

function buildInitialForm(modalState, categories, filter, typeFilter) {
  if (!modalState) {
    return { sortOrder: '0', description: '', type: 'BAR', origin: 'NOT_APPLICABLE', name: '', price: '', category: '', size: '' };
  }
  const { item, another } = modalState;
  const selectedType = item?.type || categories.find((c) => c.name === filter)?.type || typeFilter || 'BAR';
  return {
    sortOrder: String(item?.sortOrder ?? item?.variants?.[0]?.sortOrder ?? 0),
    description: item?.description || item?.variants?.[0]?.description || '',
    type: selectedType,
    origin: item?.origin || 'NOT_APPLICABLE',
    name: item?.name || '',
    category: item?.category || filter || categories.find((c) => c.type === selectedType)?.name || '',
    size: another ? '' : item?.size || '',
    price: !item || another ? '' : String(item.price / 100),
  };
}

const MenuGroupCard = memo(function MenuGroupCard({
  group,
  cardWidth,
  categoryAvailable,
  theme,
  onAddSize,
  onEditVariant,
  onToggleVariant,
  onToggleGroup,
}) {
  const anyActive = group.variants.some((m) => m.active);
  return (
    <GlassCard animate={false} style={{ width: cardWidth, gap: 7, padding: 11 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: theme.content }}>{group.name}</Text>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
            {TYPE_LABELS[group.type] || group.type} · {group.category}
            {group.origin !== 'NOT_APPLICABLE' ? ` · ${group.origin === 'LOCAL' ? 'Local' : 'Imported'}` : ''}
            {!categoryAvailable ? ' · Category off' : ''}
          </Text>
        </View>
        <GhostButton small icon="add-outline" title="Size" onPress={() => onAddSize(group)} />
      </View>

      {group.variants.length > 1 ? (
        <View
          style={{
            borderRadius: 10,
            borderWidth: 1,
            borderColor: theme.line,
            backgroundColor: theme.surfaceSoft,
            paddingHorizontal: 10,
            paddingVertical: 5,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.contentMuted }}>
            All sizes
          </Text>
          <AppSwitch
            value={anyActive}
            accessibilityLabel={`Toggle all sizes for ${group.name}`}
            onValueChange={(next) => onToggleGroup(group.variants, next)}
          />
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        {group.variants.map((m) => {
          const inStock = m.active && categoryAvailable;
          return (
            <View
              key={m.id}
              style={{
                borderRadius: 12,
                backgroundColor: theme.surfaceSoft,
                paddingHorizontal: 10,
                paddingVertical: 7,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                  {m.size || 'Standard serving'} · {rupees(m.price)} · Position {m.sortOrder ?? 0}
                </Text>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11.5, color: inStock ? theme.mint : theme.contentMuted }}>
                  {!m.active ? 'Out of stock' : !categoryAvailable ? 'Category off' : 'In stock'}
                </Text>
              </View>

              <EditIconButton
                accessibilityLabel={`Edit ${m.size || group.name}`}
                onPress={() => onEditVariant(m)}
              />

              <AppSwitch
                value={!!m.active}
                accessibilityLabel={`Toggle ${m.size || group.name} stock`}
                onValueChange={(next) => onToggleVariant(m, next)}
              />
            </View>
          );
        })}
      </View>
    </GlassCard>
  );
});

const MenuEditSheet = memo(function MenuEditSheet({ modalState, categories, filter, typeFilter, onClose, onSaved, onError }) {
  const [form, setForm] = useState(() => buildInitialForm(modalState, categories, filter, typeFilter));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (modalState) {
      setForm(buildInitialForm(modalState, categories, filter, typeFilter));
      setSaving(false);
    }
  }, [modalState, categories, filter, typeFilter]);

  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const isNew = !modalState?.item || modalState?.another;
  const price = Math.round(Number(form.price) * 100);
  const valid =
    form.sortOrder !== '' &&
    Number.isInteger(Number(form.sortOrder)) &&
    Number(form.sortOrder) >= 0 &&
    Number(form.sortOrder) <= 100000 &&
    form.name.trim() &&
    form.category &&
    Number.isFinite(price) &&
    price > 0 &&
    price <= 10000000;

  const save = async () => {
    if (saving || !valid || !modalState) return;
    setSaving(true);
    const body = {
      sortOrder: Number(form.sortOrder),
      description: (form.description || '').trim(),
      type: form.type,
      origin: form.type === 'FOOD' ? 'NOT_APPLICABLE' : form.origin,
      name: form.name.trim(),
      category: form.category,
      size: form.size.trim(),
      price,
    };
    try {
      if (isNew) {
        await staffApi.post('/admin/menu', body);
      } else {
        await staffApi.patch(`/admin/menu/${modalState.item.id}`, body);
      }
      onClose();
      await onSaved();
    } catch (e) {
      onError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={!!modalState} onClose={onClose} title={isNew ? 'Add item / serving' : 'Edit serving'}>
      <View style={{ gap: 10 }}>
        <SelectSheet
          label="Item type"
          value={form.type}
          options={[
            { value: 'BAR', label: 'Bar' },
            { value: 'FOOD', label: 'Food' },
            { value: 'BEVERAGES', label: 'Soft Drinks' },
            { value: 'TOBACCO', label: 'Tobacco' },
          ]}
          onChange={(v) =>
            setForm((f) => ({
              ...f,
              type: v,
              category: categories.find((c) => c.type === v)?.name || '',
              origin: 'NOT_APPLICABLE',
            }))
          }
        />

        {form.type === 'BAR' ? (
          <SelectSheet
            label="Origin"
            value={form.origin}
            options={[
              { value: 'LOCAL', label: 'Local' },
              { value: 'IMPORTED', label: 'Imported' },
              { value: 'NOT_APPLICABLE', label: 'Not applicable' },
            ]}
            onChange={(v) => change('origin', v)}
          />
        ) : null}

        <AppInput placeholder="Item / brand (required)" value={form.name} maxLength={60} onChangeText={(v) => change('name', v)} />

        <SelectSheet
          label="Category"
          value={form.category}
          options={categories
            .filter((c) => c.type === form.type)
            .map((c) => ({ value: c.name, label: c.name + (c.active ? '' : ' (off)') }))}
          onChange={(v) => change('category', v)}
        />

        <AppInput
          placeholder="Description (optional)"
          value={form.description}
          multiline
          onChangeText={(v) => change('description', v)}
          style={{ minHeight: 68 }}
        />

        <AppInput
          placeholder="Serving size (e.g. 60 ml, Glass, Plate)"
          value={form.size}
          maxLength={30}
          onChangeText={(v) => change('size', v)}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6 }}>
          {SIZES.map((s) => (
            <Chip key={s} label={s} tone={form.size === s ? 'accent' : 'neutral'} selected={form.size === s} onPress={() => change('size', s)} />
          ))}
        </ScrollView>

        <AppInput
          placeholder="Display order (0)"
          keyboardType="number-pad"
          value={form.sortOrder}
          onChangeText={(v) => change('sortOrder', v.replace(/\D/g, ''))}
        />

        <AppInput
          placeholder="Price (₹, required)"
          keyboardType="decimal-pad"
          value={form.price}
          onChangeText={(v) => change('price', v)}
        />

        <PrimaryButton title={saving ? 'Saving…' : 'Save serving'} disabled={saving || !valid} loading={saving} onPress={save} />
      </View>
    </Sheet>
  );
});

export default function ManageMenuScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [menu, setMenu] = useState([]);
  const [categories, setCategories] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [modalState, setModalState] = useState(null);
  const [err, setErr] = useState('');

  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [stock, setStock] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [originFilter, setOriginFilter] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [q, filter, stock, typeFilter, originFilter]);

  const listRef = useRef(null);
  const searchInputRef = useRef(null);
  const filterYRef = useRef(0);

  const refreshMenu = useCallback(
    () =>
      staffApi.get('/admin/menu').then((res) => {
        setMenu(res.menu || []);
        setCategories(res.categories || []);
      }),
    []
  );
  const load = useCallback(() => refreshMenu().catch((e) => setErr(e.message)), [refreshMenu]);

  useLive('menu:update', load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const categoryActiveMap = useMemo(() => {
    const map = new Map();
    for (const c of categories) map.set(c.name, c.active !== false);
    return map;
  }, [categories]);

  const groups = useMemo(() => {
    const found = new Map();
    for (const m of menu) {
      const key = `${m.category}\0${m.name}\0${m.origin}`;
      if (!found.has(key)) found.set(key, { key, name: m.name, category: m.category, type: m.type, origin: m.origin, variants: [] });
      found.get(key).variants.push(m);
    }
    const query = q.trim().toLowerCase();
    return [...found.values()]
      .map((product) => ({
        ...product,
        variants: product.variants.sort(
          (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.price - b.price || a.size.localeCompare(b.size)
        ),
      }))
      .filter(
        (g) =>
          (!filter || g.category === filter) &&
          (!typeFilter || g.type === typeFilter) &&
          (!originFilter || g.origin === originFilter) &&
          (!query || `${g.name} ${g.category} ${g.variants.map((m) => m.size).join(' ')}`.toLowerCase().includes(query)) &&
          (!stock || g.variants.some((m) => String(m.active && categoryActiveMap.get(g.category) !== false) === stock))
      );
  }, [menu, categoryActiveMap, q, filter, stock, typeFilter, originFilter]);

  const scrollFilterToTop = useCallback(() => {
    const targetY = Math.max(0, filterYRef.current);
    setTimeout(() => {
      listRef.current?.scrollToOffset({ offset: targetY, animated: true });
    }, 60);
  }, []);

  const handleOpenNew = useCallback(() => setModalState({ item: null, another: false }), []);
  const handleAddSize = useCallback((group) => setModalState({ item: group, another: true }), []);
  const handleEditVariant = useCallback((variant) => setModalState({ item: variant, another: false }), []);
  const handleCloseModal = useCallback(() => setModalState(null), []);

  const handleToggleVariant = useCallback(async (variant, nextActive) => {
    setMenu((cur) => cur.map((item) => (item.id === variant.id ? { ...item, active: nextActive } : item)));
    try {
      await staffApi.patch(`/admin/menu/${variant.id}`, { active: nextActive });
    } catch (e) {
      setMenu((cur) => cur.map((item) => (item.id === variant.id ? { ...item, active: !nextActive } : item)));
      setErr(e.message);
    }
  }, []);

  const handleToggleGroup = useCallback(
    async (variants, nextActive) => {
      const ids = variants.map((m) => m.id);
      const idSet = new Set(ids);
      setMenu((cur) => cur.map((item) => (idSet.has(item.id) ? { ...item, active: nextActive } : item)));
      try {
        await staffApi.post('/admin/menu/availability', { ids, active: nextActive });
      } catch (e) {
        setErr(e.message);
        load();
      }
    },
    [load]
  );

  const numCols = r.twoColOnTablet;
  const cardWidth = r.colWidth(numCols);
  const categoryOptions = useMemo(
    () => [
      { value: '', label: 'All categories' },
      ...categories.filter((c) => !typeFilter || c.type === typeFilter).map((c) => ({ value: c.name, label: c.name })),
    ],
    [categories, typeFilter]
  );

  const listHeader = (
    <View style={{ gap: r.gap }}>
      <PageHeader
        title="Menu & stock"
        subtitle="Out of stock stops new orders only."
        right={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <GhostButton small title="Categories" onPress={() => navigation.navigate('ManageCategories')} />
            <PrimaryButton small icon="add-outline" title="Item" disabled={!categories.length} onPress={handleOpenNew} />
          </View>
        }
      />

      <MenuWorkbook onImported={refreshMenu} />

      <View
        onLayout={(e) => {
          filterYRef.current = e.nativeEvent.layout.y;
        }}
      >
        <GlassCard animate={false} style={{ gap: 6, padding: 10 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={{ flex: 1 }}>
              <SelectSheet
                compact
                label="Type"
                value={typeFilter}
                options={[
                  { value: '', label: 'All Types' },
                  { value: 'BAR', label: 'Bar' },
                  { value: 'FOOD', label: 'Food' },
                  { value: 'BEVERAGES', label: 'Soft Drinks' },
                  { value: 'TOBACCO', label: 'Tobacco' },
                ]}
                onChange={(v) => {
                  setTypeFilter(v);
                  setFilter('');
                  setOriginFilter('');
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectSheet
                compact
                label="Origin"
                value={originFilter}
                options={[
                  { value: '', label: 'All origins' },
                  { value: 'LOCAL', label: 'Domestic' },
                  { value: 'IMPORTED', label: 'Imported' },
                  { value: 'NOT_APPLICABLE', label: 'Not applicable' },
                ]}
                onChange={setOriginFilter}
              />
            </View>
          </View>

          <View
            style={{
              minHeight: 38,
              borderRadius: 11,
              borderWidth: 1,
              borderColor: searchFocused ? theme.accentBorder : theme.inputBorder,
              backgroundColor: theme.inputBg,
              paddingHorizontal: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Ionicons name="search-outline" size={16} color={searchFocused ? theme.accent : theme.contentMuted} />
            <TextInput
              ref={searchInputRef}
              value={q}
              onChangeText={setQ}
              onFocus={() => {
                setSearchFocused(true);
                scrollFilterToTop();
              }}
              onBlur={() => setSearchFocused(false)}
              placeholder="Search item, category or size…"
              placeholderTextColor={theme.placeholder}
              selectionColor={theme.accentSolid}
              returnKeyType="search"
              style={{
                flex: 1,
                paddingVertical: 6,
                fontFamily: FONTS.sansMedium,
                fontSize: 13.5,
                color: theme.content,
              }}
            />
            {q.length > 0 ? (
              <Pressable
                unstable_pressDelay={0}
                hitSlop={8}
                accessibilityLabel="Clear search"
                onPress={() => {
                  setQ('');
                  searchInputRef.current?.focus();
                }}
                style={({ pressed }) => ({
                  padding: 2,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <Ionicons name="close" size={18} color={theme.contentMuted} />
              </Pressable>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={{ flex: 1 }}>
              <SelectSheet compact label="Category" value={filter} options={categoryOptions} onChange={setFilter} />
            </View>
            <View style={{ flex: 1 }}>
              <SelectSheet
                compact
                label="Stock"
                value={stock}
                options={[
                  { value: '', label: 'All stock' },
                  { value: 'true', label: 'In stock' },
                  { value: 'false', label: 'Unavailable' },
                ]}
                onChange={setStock}
              />
            </View>
          </View>
        </GlassCard>
      </View>
    </View>
  );

  const visibleGroups = useMemo(() => groups.slice(0, limit), [groups, limit]);
  const hasMoreGroups = groups.length > limit;

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <FlatList
        ref={listRef}
        key={`menu-cols-${numCols}`}
        data={visibleGroups}
        numColumns={numCols}
        keyExtractor={(item) => item.key}
        keyboardShouldPersistTaps="always"
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        contentContainerStyle={r.scrollContentStyle({
          paddingBottom: searchFocused ? Math.max(260, Math.round(r.height * 0.42)) : 20,
        })}
        columnWrapperStyle={numCols > 1 ? { gap: r.gap } : undefined}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <GlassCard animate={false} style={{ paddingVertical: 20, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>No matching items.</Text>
          </GlassCard>
        }
        ListFooterComponent={
          hasMoreGroups ? (
            <View style={{ alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 8 }}>
              <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12, color: theme.contentMuted }}>
                Showing {Math.min(limit, groups.length)} of {groups.length} items
              </Text>
              <GhostButton
                small
                title={`Load more (${Math.min(PAGE_SIZE, groups.length - limit)} more)`}
                onPress={() => setLimit((n) => n + PAGE_SIZE)}
              />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <MenuGroupCard
            group={item}
            cardWidth={cardWidth}
            categoryAvailable={categoryActiveMap.get(item.category) !== false}
            theme={theme}
            onAddSize={handleAddSize}
            onEditVariant={handleEditVariant}
            onToggleVariant={handleToggleVariant}
            onToggleGroup={handleToggleGroup}
          />
        )}
      />

      <MenuEditSheet
        modalState={modalState}
        categories={categories}
        filter={filter}
        typeFilter={typeFilter}
        onClose={handleCloseModal}
        onSaved={load}
        onError={setErr}
      />

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
