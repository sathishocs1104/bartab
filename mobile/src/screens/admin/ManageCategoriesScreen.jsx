import { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { staffApi } from '../../lib/api';
import { useLive } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AppScrollView,
  AppSwitch,
  AuroraBg,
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

export default function ManageCategoriesScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [rows, setRows] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [type, setType] = useState('BAR');
  const [sortOrder, setSortOrder] = useState('0');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    return staffApi
      .get('/admin/categories')
      .then((r) => setRows(r.categories || []))
      .catch((e) => setErr(e.message));
  }, []);

  useLive('menu:update', load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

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

  const toggleCategory = async (category, nextActive) => {
    setRows((cur) => cur.map((item) => (item.id === category.id ? { ...item, active: nextActive } : item)));
    try {
      await staffApi.patch(`/admin/categories/${category.id}`, { active: nextActive });
    } catch (e) {
      setRows((cur) => cur.map((item) => (item.id === category.id ? { ...item, active: !nextActive } : item)));
      setErr(e.message);
    }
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
          title="Categories"
          subtitle="Turn a category off to stop new orders."
          right={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <GhostButton small icon="arrow-back-outline" title="Menu" onPress={() => navigation.goBack()} />
              <PrimaryButton
                small
                title="Category"
                icon="add-outline"
                onPress={() => {
                  setEditing('new');
                  setName('');
                  setType('BAR');
                  setSortOrder('0');
                }}
              />
            </View>
          }
        />

        {!rows.length ? (
          <GlassCard style={{ paddingVertical: 24 }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>
              Add categories such as Whiskey, Brandy, Rum, Cocktails, Mocktails and Beers.
            </Text>
          </GlassCard>
        ) : null}

        {rows.map((c) => (
          <GlassCard key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: theme.content }}>
                {c.name} · {{ BAR: 'Bar', FOOD: 'Food', BEVERAGES: 'Soft Drinks', TOBACCO: 'Tobacco' }[c.type] || c.type} · Position {c.sortOrder ?? 0}
              </Text>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: c.active ? theme.mint : theme.contentMuted }}>
                {c.active ? 'Available' : 'Unavailable — new orders blocked'}
              </Text>
            </View>
            <EditIconButton
              disabled={busy}
              accessibilityLabel={`Edit ${c.name}`}
              onPress={() => {
                setEditing(c);
                setName(c.name);
                setType(c.type);
                setSortOrder(String(c.sortOrder ?? 0));
              }}
            />
            <AppSwitch
              value={!!c.active}
              disabled={busy}
              accessibilityLabel={`Toggle ${c.name} availability`}
              onValueChange={(next) => toggleCategory(c, next)}
            />
          </GlassCard>
        ))}
      </AppScrollView>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add category' : 'Edit category'}>
        <View style={{ gap: 12 }}>
          <SelectSheet
            label="Type"
            value={type}
            options={[
              { value: 'BAR', label: 'Bar' },
              { value: 'FOOD', label: 'Food' },
              { value: 'BEVERAGES', label: 'Soft Drinks' },
              { value: 'TOBACCO', label: 'Tobacco' },
            ]}
            onChange={setType}
          />
          <AppInput
            placeholder="Display order (0)"
            keyboardType="number-pad"
            value={sortOrder}
            onChangeText={(v) => setSortOrder(v.replace(/\D/g, ''))}
          />
          <AppInput placeholder="Category name (e.g. Whiskey)" value={name} maxLength={30} onChangeText={setName} />
          <PrimaryButton
            title="Save category"
            disabled={
              busy ||
              !name.trim() ||
              sortOrder === '' ||
              !Number.isInteger(Number(sortOrder)) ||
              Number(sortOrder) < 0 ||
              Number(sortOrder) > 100000
            }
            loading={busy}
            onPress={() =>
              run(() =>
                editing === 'new'
                  ? staffApi.post('/admin/categories', { name: name.trim(), type, sortOrder: Number(sortOrder) })
                  : staffApi.patch(`/admin/categories/${editing.id}`, {
                      name: name.trim(),
                      type,
                      sortOrder: Number(sortOrder),
                    })
              )
            }
          />
        </View>
      </Sheet>

      <ErrorToast message={err} onDone={() => setErr('')} />
    </AuroraBg>
  );
}
