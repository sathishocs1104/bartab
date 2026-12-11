import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../../lib/api';
import { useLive } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import {
  AppInput,
  AppScrollView,
  AuroraBg,
  GhostButton,
  GlassCard,
  PageHeader,
  PrimaryButton,
  Sheet,
} from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';
import OfferCard from '../../components/OfferCard';
import OfferMenuPicker from '../../components/OfferMenuPicker';
import OfferSchedule, { indiaToday, prettyTime } from '../../components/OfferSchedule';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fresh = () => ({
  name: '',
  kind: 'PERCENT',
  percent: 20,
  buyQty: 1,
  freeQty: 1,
  active: true,
  startDate: indiaToday(),
  endDate: indiaToday(),
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  allDay: false,
  startTime: '16:00',
  endTime: '19:00',
  scope: 'CATEGORIES',
  menuItemIds: [],
  categories: [],
});

export default function OffersScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [offers, setOffers] = useState([]);
  const [now, setNow] = useState(Date.now);
  const [catalog, setCatalog] = useState({ menu: [], categories: [] });
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [range, setRange] = useState(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const working = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const load = useCallback(async () => {
    try {
      const [data, menu] = await Promise.all([staffApi.get('/admin/offers'), staffApi.get('/admin/menu')]);
      setOffers(data.offers || []);
      setCatalog(menu || { menu: [], categories: [] });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useLive('menu:update', load);
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const open = (offer) => {
    setEditing(offer || null);
    setStep(0);
    setForm(offer ? Object.fromEntries(Object.keys(fresh()).map((key) => [key, offer[key] ?? fresh()[key]])) : fresh());
    setRange(!!offer && offer.startDate !== offer.endDate);
    setError('');
  };

  const change = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const selectedNames = form
    ? form.scope === 'CATEGORIES'
      ? form.categories
      : form.menuItemIds.map((id) => {
          const item = (catalog.menu || []).find((entry) => entry.id === id);
          return item ? `${item.name} (${item.size || 'Standard'})` : 'Unavailable menu item';
        })
    : [];

  const discountLabel = form?.kind === 'BOGO' ? `Buy ${form.buyQty} Get ${form.freeQty} free` : `${form?.percent}% off`;
  const suggestedName = `${discountLabel} · ${selectedNames[0] || 'Happy hours'}${
    selectedNames.length > 1 ? ` + ${selectedNames.length - 1} more` : ''
  }`.slice(0, 80);

  const goTo = (next) => {
    setError('');
    setStep(next);
  };

  const validateStep = (current) => {
    if (
      current === 0 &&
      form.kind === 'PERCENT' &&
      (!Number.isInteger(Number(form.percent)) || Number(form.percent) < 1 || Number(form.percent) > 100)
    ) {
      return 'Enter a discount from 1% to 100%.';
    }
    if (
      current === 0 &&
      form.kind === 'BOGO' &&
      (![form.buyQty, form.freeQty].every((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 49) ||
        Number(form.buyQty) + Number(form.freeQty) > 50)
    ) {
      return 'Enter whole quantities of at least 1, with a combined total of 50 or fewer.';
    }
    if (current === 1 && !selectedNames.length) {
      return 'Choose at least one category or item for this offer.';
    }
    if (current === 2) {
      if (!form.startDate || (range && (!form.endDate || form.endDate < form.startDate))) {
        return 'Choose a start date and an end date on or after it.';
      }
      if (range && !form.weekdays.length) {
        return 'Choose at least one day for this offer.';
      }
      if (!form.allDay && form.startTime === form.endTime) {
        return 'Choose a different end time, or select All day.';
      }
    }
    return '';
  };

  const save = async () => {
    if (working.current || !form) return;
    if (step < 3) {
      const message = validateStep(step);
      if (message) {
        setError(message);
        return;
      }
      goTo(step + 1);
      return;
    }
    for (let current = 0; current < 3; current++) {
      const message = validateStep(current);
      if (message) {
        goTo(current);
        setError(message);
        return;
      }
    }
    working.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = {
        ...form,
        buyQty: Number(form.buyQty),
        freeQty: Number(form.freeQty),
        name: form.name.trim() || suggestedName,
        menuItemIds: form.scope === 'ITEMS' ? form.menuItemIds : [],
        categories: form.scope === 'CATEGORIES' ? form.categories : [],
        percent: form.kind === 'BOGO' ? 0 : Number(form.percent),
        endDate: range ? form.endDate : form.startDate,
        weekdays: range ? form.weekdays : [0, 1, 2, 3, 4, 5, 6],
      };
      if (editing) {
        await staffApi.patch(`/admin/offers/${editing.id}`, { ...data, version: editing.version });
      } else {
        await staffApi.post('/admin/offers', data);
      }
      setForm(null);
      setSuccess(
        data.active
          ? 'Offer saved. It will apply automatically during the hours you chose.'
          : 'Offer saved as paused. Enable it when you’re ready.'
      );
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const toggleActive = async (offer) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await staffApi.patch(`/admin/offers/${offer.id}`, { active: !offer.active, version: offer.version });
      await load();
      setSuccess(`Offer ${offer.active ? 'paused' : 'enabled'}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      working.current = false;
      setBusy(false);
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
          title="Offers"
          subtitle="Choose an offer, choose the menu, and set the hours. We’ll apply it automatically."
          right={<PrimaryButton small icon="add-outline" title="Create offer" onPress={() => open(null)} />}
        />

        <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>
          All dates and times use India time (IST).
        </Text>

        {error && !form ? (
          <View
            style={{
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.roseBorder,
              backgroundColor: theme.roseBg,
              padding: 12,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>{error}</Text>
          </View>
        ) : null}

        {success ? (
          <View
            style={{
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.mintBorder,
              backgroundColor: theme.mintBg,
              padding: 12,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.mint }}>{success}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={{ paddingVertical: 32, alignItems: 'center', gap: 8 }}>
            <ActivityIndicator color={theme.accent} />
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 14, color: theme.contentMuted }}>
              Loading offers…
            </Text>
          </View>
        ) : !offers.length ? (
          <GlassCard style={{ paddingVertical: 28, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 14.5, color: theme.contentMuted, textAlign: 'center' }}>
              No offers yet. Start with a discount or a Buy X Get Y free offer.
            </Text>
          </GlassCard>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
            {offers.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                catalog={catalog}
                now={now}
                busy={busy}
                onEdit={open}
                onToggle={toggleActive}
                style={{ width: r.colWidth(r.twoColOnTablet) }}
              />
            ))}
          </View>
        )}
      </AppScrollView>

      <Sheet
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null);
        }}
        title={editing ? 'Edit offer' : 'Create offer'}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {step > 0 ? (
              <GhostButton title="Back" disabled={busy} style={{ paddingHorizontal: 18 }} onPress={() => goTo(step - 1)} />
            ) : null}
            <PrimaryButton
              style={{ flex: 1 }}
              loading={busy}
              disabled={busy}
              title={
                busy
                  ? 'Saving…'
                  : step < 3
                    ? ['Next: Choose menu', 'Next: Set date & time', 'Review offer'][step]
                    : editing
                      ? 'Save changes'
                      : form?.active
                        ? 'Create offer'
                        : 'Save paused offer'
              }
              onPress={save}
            />
          </View>
        }
      >
        {form ? (
          <View style={{ gap: 14 }}>
            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.accent }}>
                Step {step + 1} of 4 · {['Offer', 'Menu', 'Date & time', 'Review'][step]}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {[0, 1, 2, 3].map((value) => (
                  <View
                    key={value}
                    style={{
                      flex: 1,
                      height: 6,
                      borderRadius: 999,
                      backgroundColor: value <= step ? theme.accentSolid : theme.surfaceSoft,
                    }}
                  />
                ))}
              </View>
              <Text style={{ fontFamily: FONTS.displayBold, fontSize: 20, color: theme.content }}>
                {['What’s the offer?', 'Which menu items?', 'When should it run?', 'Does everything look right?'][step]}
              </Text>
            </View>

            {step === 0 ? (
              <View style={{ gap: 12 }}>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentSubtle }}>
                  Choose what your customers get.
                </Text>

                <View style={{ gap: 10 }}>
                  {[
                    ['PERCENT', 'Discount on the price', 'For example, 20% off selected drinks'],
                    ['BOGO', 'Buy X Get Y free', 'Choose how many items to buy and how many are free'],
                  ].map(([kind, title, hint]) => {
                    const active = form.kind === kind;
                    return (
                      <Pressable
                        key={kind}
                        unstable_pressDelay={0}
                        onPress={() =>
                          setForm((prev) => ({
                            ...prev,
                            kind,
                            percent: Number(prev.percent) > 0 ? prev.percent : 20,
                          }))
                        }
                        style={{
                          borderRadius: 16,
                          borderWidth: 1,
                          borderColor: active ? theme.accent : theme.line,
                          backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
                          padding: 14,
                          gap: 4,
                        }}
                      >
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content }}>
                          {active ? '✓ ' : ''}
                          {title}
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>{hint}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {form.kind === 'PERCENT' ? (
                  <View style={{ gap: 10 }}>
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                      How much discount?
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {[10, 20, 25, 50].map((percent) => {
                        const active = Number(form.percent) === percent;
                        return (
                          <Pressable
                            key={percent}
                            unstable_pressDelay={0}
                            onPress={() => change('percent', percent)}
                            style={{
                              flex: 1,
                              minHeight: 48,
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: active ? theme.accent : theme.line,
                              backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 17, color: active ? theme.accent : theme.content }}>
                              {percent}%
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                      Or enter another percentage
                    </Text>
                    <AppInput
                      keyboardType="number-pad"
                      maxLength={3}
                      value={String(form.percent ?? '')}
                      onChangeText={(v) => change('percent', v.replace(/\D/g, ''))}
                    />
                    {Number(form.percent) > 0 && Number(form.percent) <= 100 ? (
                      <View style={{ borderRadius: 12, backgroundColor: theme.accentBg, padding: 12 }}>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.content }}>
                          A ₹100 item becomes{' '}
                          <Text style={{ fontFamily: FONTS.sansBold, color: theme.content }}>
                            ₹{Number((100 - Number(form.percent)).toFixed(2))}
                          </Text>{' '}
                          before taxes.
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      {[
                        ['buyQty', 'Buy (X)'],
                        ['freeQty', 'Get free (Y)'],
                      ].map(([key, label]) => (
                        <View key={key} style={{ flex: 1, gap: 6 }}>
                          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>{label}</Text>
                          <AppInput
                            keyboardType="number-pad"
                            maxLength={2}
                            value={String(form[key] ?? '')}
                            onChangeText={(v) => change(key, v.replace(/\D/g, ''))}
                          />
                        </View>
                      ))}
                    </View>
                    {!validateStep(0) ? (
                      <View style={{ borderRadius: 12, backgroundColor: theme.accentBg, padding: 12, gap: 4 }}>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: theme.content }}>
                          • Add {Number(form.buyQty) + Number(form.freeQty)} items to the same order round.
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: theme.content }}>
                          • Pay for {form.buyQty} items; {form.freeQty} items are free.
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: theme.content }}>
                          • All items must be the same menu item and size.
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: theme.content }}>
                          • Each complete group of {Number(form.buyQty) + Number(form.freeQty)} gets this offer. Extra items are charged at the regular price.
                        </Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: theme.content }}>
                          • Example: {Number(form.buyQty) + Number(form.freeQty) + 1} items → {form.freeQty} free, pay for {Number(form.buyQty) + 1}.
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            ) : null}

            {step === 1 ? (
              <OfferMenuPicker
                catalog={catalog}
                scope={form.scope}
                selected={form[form.scope === 'ITEMS' ? 'menuItemIds' : 'categories']}
                onScopeChange={(scope) => change('scope', scope)}
                onChange={(values) => change(form.scope === 'ITEMS' ? 'menuItemIds' : 'categories', values)}
              />
            ) : null}

            {step === 2 ? (
              <OfferSchedule form={form} setForm={setForm} range={range} setRange={setRange} />
            ) : null}

            {step === 3 ? (
              <View style={{ gap: 12 }}>
                <View style={{ borderRadius: 16, borderWidth: 1, borderColor: theme.line, overflow: 'hidden' }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: theme.accentBg,
                      padding: 14,
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.displayBold, fontSize: 19, color: theme.accent }}>{discountLabel}</Text>
                    <Pressable unstable_pressDelay={0} onPress={() => goTo(0)} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.accent }}>Change</Text>
                    </Pressable>
                  </View>

                  <View style={{ borderTopWidth: 1, borderTopColor: theme.line, padding: 14, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>On this menu</Text>
                      <Pressable unstable_pressDelay={0} onPress={() => goTo(1)} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
                        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.accent }}>Change</Text>
                      </Pressable>
                    </View>
                    {selectedNames.map((name, index) => (
                      <Text key={`${name}-${index}`} style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
                        • {name}
                      </Text>
                    ))}
                    {form.scope === 'CATEGORIES' ? (
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle, marginTop: 4 }}>
                        Includes all items and sizes in these categories.
                      </Text>
                    ) : null}
                  </View>

                  <View style={{ borderTopWidth: 1, borderTopColor: theme.line, padding: 14, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>During these hours</Text>
                      <Pressable unstable_pressDelay={0} onPress={() => goTo(2)} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
                        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.accent }}>Change</Text>
                      </Pressable>
                    </View>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.content }}>
                      {new Date(`${form.startDate}T00:00:00Z`).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        timeZone: 'UTC',
                      })}
                      {range
                        ? ` – ${new Date(`${form.endDate}T00:00:00Z`).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            timeZone: 'UTC',
                          })}`
                        : ''}
                    </Text>
                    {range ? (
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.content }}>
                        {form.weekdays.length === 7
                          ? 'Every day'
                          : DAYS.filter((_, day) => form.weekdays.includes(day)).join(', ')}
                      </Text>
                    ) : null}
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.content }}>
                      {form.allDay
                        ? 'All day'
                        : `${prettyTime(form.startTime)} – ${prettyTime(form.endTime)}${form.endTime < form.startTime ? ' (next day)' : ''}`}{' '}
                      · IST
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                    Offer name <Text style={{ fontFamily: FONTS.sans, color: theme.contentSubtle }}>(optional)</Text>
                  </Text>
                  <AppInput
                    maxLength={80}
                    placeholder={suggestedName}
                    value={form.name}
                    onChangeText={(v) => change('name', v)}
                  />
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
                    Leave blank to use “{suggestedName}”.
                  </Text>
                </View>

                <Pressable
                  unstable_pressDelay={0}
                  onPress={() => change('active', !form.active)}
                  style={{
                    minHeight: 60,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: theme.line,
                    padding: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <Ionicons
                    name={form.active ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={form.active ? theme.accentSolid : theme.contentSubtle}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>
                      Run automatically at the chosen time
                    </Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
                      {form.active ? 'You can pause this offer anytime.' : 'Saved as paused. Enable it from the offers list later.'}
                    </Text>
                  </View>
                </Pressable>

                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: theme.contentSubtle }}>
                  If offers overlap, customers get the best eligible offer. Orders already confirmed keep their original prices.
                </Text>
              </View>
            ) : null}

            {error ? (
              <View
                style={{
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: theme.roseBorder,
                  backgroundColor: theme.roseBg,
                  padding: 12,
                }}
              >
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>{error}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </AuroraBg>
  );
}
