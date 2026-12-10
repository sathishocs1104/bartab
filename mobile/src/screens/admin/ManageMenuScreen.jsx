import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { rupees } from '../../lib/format';
import { useLive } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AuroraBg,
  Chip,
  ErrorToast,
  GhostButton,
  GlassCard,
  PageHeader,
  PrimaryButton,
  SelectSheet,
  Sheet,
  AppScrollView,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';
import MenuWorkbook from '../../components/MenuWorkbook';

const SIZES = ['30 ml', '60 ml', '90 ml', '180 ml', '330 ml', '500 ml', '650 ml', '750 ml bottle', 'Glass', 'Pitcher', 'Bottle', 'Can', 'Plate', 'Half', 'Full'];

export default function ManageMenuScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [menu, setMenu] = useState([]);
  const [categories, setCategories] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ sortOrder: '0', description: '', type: 'BAR', origin: 'NOT_APPLICABLE', name: '', price: '', category: '', size: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [stock, setStock] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [originFilter, setOriginFilter] = useState('');

  const refreshMenu = useCallback(
    () =>
      staffApi.get('/admin/menu').then((r) => {
        setMenu(r.menu || []);
        setCategories(r.categories || []);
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

  const availableCategory = (name) => categories.find((c) => c.name === name)?.active !== false;

  const groups = useMemo(() => {
    const found = new Map();
    for (const m of menu) {
      const key = JSON.stringify([m.category, m.name, m.origin]);
      if (!found.has(key)) found.set(key, { name: m.name, category: m.category, type: m.type, origin: m.origin, variants: [] });
      found.get(key).variants.push(m);
    }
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
          `${g.name} ${g.category} ${g.variants.map((m) => m.size).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()) &&
          (!stock || g.variants.some((m) => String(m.active && availableCategory(g.category)) === stock))
      );
  }, [menu, categories, q, filter, stock, typeFilter, originFilter]);

  const open = (item, another = false) => {
    setEditing(!item || another ? 'new' : item);
    const selectedType = item?.type || categories.find((c) => c.name === filter)?.type || typeFilter || 'BAR';
    setForm({
      sortOrder: String(item?.sortOrder ?? item?.variants?.[0]?.sortOrder ?? 0),
      description: item?.description || item?.variants?.[0]?.description || '',
      type: selectedType,
      origin: item?.origin || 'NOT_APPLICABLE',
      name: item?.name || '',
      category: item?.category || filter || categories.find((c) => c.type === selectedType)?.name || '',
      size: another ? '' : item?.size || '',
      price: !item || another ? '' : String(item.price / 100),
    });
  };

  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      setEditing(null);
      await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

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

  const save = () => {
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
    return run(() =>
      editing === 'new' ? staffApi.post('/admin/menu', body) : staffApi.patch(`/admin/menu/${editing.id}`, body)
    );
  };

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader
          title="Menu & stock"
          subtitle="Out of stock stops new orders only."
          right={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <GhostButton small title="Categories" onPress={() => navigation.navigate('ManageCategories')} />
              <PrimaryButton small icon="add-outline" title="Item" disabled={!categories.length} onPress={() => open()} />
            </View>
          }
        />

        <MenuWorkbook onImported={refreshMenu} />

        <GlassCard style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <SelectSheet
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

          <AppInput placeholder="Search item, category or size…" value={q} onChangeText={setQ} style={{ minHeight: 44 }} />

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <SelectSheet
                label="Category"
                value={filter}
                options={[
                  { value: '', label: 'All categories' },
                  ...categories.filter((c) => !typeFilter || c.type === typeFilter).map((c) => ({ value: c.name, label: c.name })),
                ]}
                onChange={setFilter}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectSheet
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

        {!groups.length ? (
          <GlassCard style={{ paddingVertical: 24, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>No matching items.</Text>
          </GlassCard>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
        {groups.map((g) => (
          <GlassCard key={`${g.category}-${g.name}-${g.origin}`} style={{ width: r.colWidth(r.twoColOnTablet), gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 17, color: theme.content }}>{g.name}</Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                  {{ BAR: 'Bar', FOOD: 'Food', BEVERAGES: 'Soft Drinks', TOBACCO: 'Tobacco' }[g.type] || g.type} · {g.category}
                  {g.origin !== 'NOT_APPLICABLE' ? ` · ${g.origin === 'LOCAL' ? 'Domestic' : 'Imported'}` : ''}
                  {!availableCategory(g.category) ? ' · Category off' : ''}
                </Text>
              </View>
              <GhostButton small icon="add-outline" title="Size" disabled={busy} onPress={() => open(g, true)} />
            </View>

            {g.variants.length > 1 ? (
              <GhostButton
                small
                title={g.variants.some((m) => m.active) ? 'All sizes off' : 'All sizes on'}
                disabled={busy}
                onPress={() =>
                  run(() =>
                    staffApi.post('/admin/menu/availability', {
                      ids: g.variants.map((m) => m.id),
                      active: !g.variants.some((m) => m.active),
                    })
                  )
                }
              />
            ) : null}

            <View style={{ gap: 8 }}>
              {g.variants.map((m) => {
                const inStock = m.active && availableCategory(m.category);
                return (
                  <View
                    key={m.id}
                    style={{
                      borderRadius: 14,
                      backgroundColor: theme.surfaceSoft,
                      padding: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: theme.content }}>
                        {m.size || 'Standard serving'} · {rupees(m.price)} · Position {m.sortOrder ?? 0}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: inStock ? theme.mint : theme.contentMuted }}>
                        {!m.active ? 'Out of stock' : !availableCategory(m.category) ? 'Category off' : 'In stock'}
                      </Text>
                    </View>
                    <GhostButton small title="Edit" disabled={busy} onPress={() => open(m)} />
                    <GhostButton
                      small
                      danger={m.active}
                      title={m.active ? 'Off' : 'On'}
                      disabled={busy}
                      onPress={() => run(() => staffApi.patch(`/admin/menu/${m.id}`, { active: !m.active }))}
                    />
                  </View>
                );
              })}
            </View>
          </GlassCard>
        ))}
        </View>
      </AppScrollView>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add item / serving' : 'Edit serving'}>
        <View style={{ gap: 12 }}>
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
                { value: 'LOCAL', label: 'Domestic' },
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
            style={{ minHeight: 74 }}
          />

          <AppInput
            placeholder="Serving size (e.g. 60 ml, Glass, Plate)"
            value={form.size}
            maxLength={30}
            onChangeText={(v) => change('size', v)}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6 }}>
            {SIZES.map((s) => (
              <Chip key={s} label={s} tone={form.size === s ? 'accent' : 'neutral'} onPress={() => change('size', s)} />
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

          <PrimaryButton title={busy ? 'Saving…' : 'Save serving'} disabled={busy || !valid} loading={busy} onPress={save} />
        </View>
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
