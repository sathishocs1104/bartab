import { useResponsive } from '../lib/responsive';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { staffApi } from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { AppInput, PrimaryButton, Sheet } from './ui';

export default function AddSeatsSheet({ open, onClose, bookingId, online, onSaved }) {
  const { theme } = useTheme();
  const { isTablet } = useResponsive();
  const [tables, setTables] = useState(null);
  const [selected, setSelected] = useState({});
  const [guests, setGuests] = useState('1');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setTables(null); setSelected({}); setGuests('1'); setError('');
    staffApi.get('/staff/tables').then(r => { if (active) setTables(r.tables); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [open, bookingId]);
  const groups = Object.entries(selected).filter(([, seats]) => seats.length).map(([tableId, seats]) => ({ tableId, seats }));
  const count = groups.reduce((n, g) => n + g.seats.length, 0);
  const valid = Number.isInteger(Number(guests)) && Number(guests) > 0 && Number(guests) <= Math.min(count, 200);
  const toggle = (id, seat) => setSelected(prev => ({ ...prev, [id]: (prev[id] || []).includes(seat) ? prev[id].filter(n => n !== seat) : [...(prev[id] || []), seat] }));
  const save = async () => {
    if (saving.current || !valid || !online) return;
    saving.current = true; setBusy(true); setError('');
    try {
      await staffApi.post(`/staff/bookings/${bookingId}/seats`, { groups, additionalGuests: Number(guests) });
      onSaved(); onClose();
    } catch (e) {
      setError(e.message);
      try { const r = await staffApi.get('/staff/tables'); setTables(r.tables); setSelected({}); } catch {}
    } finally { saving.current = false; setBusy(false); }
  };
  const available = tables?.filter(t => new Set(t.bookings.flatMap(b => b.seats)).size < t.seats);
  const caption = { fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted };
  return <Sheet open={open} onClose={() => { if (!saving.current) onClose(); }} title="Add table / seats" footer={<View style={{ gap: 8 }}>
    <Text accessibilityLiveRegion="polite" style={{ ...caption, textAlign: 'center' }}>{count ? `${count} seats selected across ${groups.length} table${groups.length === 1 ? '' : 's'}` : 'Select free seats to continue'}</Text>
    <PrimaryButton title={!online ? 'Waiting for connection…' : 'Add to this booking'} loading={busy} disabled={busy || !online || !valid} onPress={save} style={{ width: '100%', maxWidth: '100%' }} />
  </View>}>
    <View style={{ gap: 14 }}>
      <Text style={caption}>More guests joining? Add their seats to the same order and bill.</Text>
      <View style={{ padding: 12, borderRadius: 18, borderWidth: 1, borderColor: theme.accentBorder, backgroundColor: theme.accentBg, gap: 10 }}>
        <Text style={{ ...caption, color: theme.content, fontFamily: FONTS.sansBold }}>Additional guests</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {[-1, 0, 1].map(delta => delta === 0 ? <AppInput key="count" accessibilityLabel="Additional guests" value={guests} onChangeText={v => setGuests(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" maxLength={3} editable={!busy} style={{ flex: 1, minWidth: 0, minHeight: 48, textAlign: 'center', fontFamily: FONTS.sansBold }} /> : <Pressable key={delta} accessibilityRole="button" accessibilityLabel={delta < 0 ? 'Fewer guests' : 'More guests'} disabled={busy || (delta < 0 ? Number(guests) <= 1 : Number(guests) >= 200)} onPress={() => setGuests(String(Math.min(200, Math.max(1, Number(guests) + delta))))} style={{ width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.inputBg, borderWidth: 1, borderColor: theme.inputBorder, opacity: busy || (delta < 0 ? Number(guests) <= 1 : Number(guests) >= 200) ? 0.4 : 1 }}><Text style={{ fontSize: 23, color: theme.accent }}>{delta < 0 ? '−' : '+'}</Text></Pressable>)}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ ...caption, color: theme.content, fontFamily: FONTS.sansBold }}>Choose seats</Text>
        <Text style={{ ...caption, fontSize: 11 }}>○ Free   ● Selected   × Taken</Text>
      </View>
      {!!error && <Text accessibilityRole="alert" style={{ ...caption, color: theme.rose }}>{error}</Text>}
      {!tables && !error && <Text style={caption}>Loading available seats…</Text>}
      {available?.length === 0 && <Text style={caption}>No free seats available.</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {available?.map(t => {
        const taken = new Set(t.bookings.flatMap(b => b.seats));
        return <View key={t.id} style={{ width: isTablet ? '48%' : '100%', padding: 12, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surfaceSoft }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontFamily: FONTS.sansBold, color: theme.content }}>{t.name}</Text><Text style={caption}>{selected[t.id]?.length ? `${selected[t.id].length} selected` : `${t.seats - taken.size} free`}</Text></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: t.seats }, (_, i) => i + 1).map(n => {
            const chosen = selected[t.id]?.includes(n) || false;
            return <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${t.name} seat ${n}`} accessibilityState={{ selected: chosen, disabled: busy || taken.has(n) }} disabled={busy || taken.has(n)} onPress={() => toggle(t.id, n)} style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: chosen ? theme.accentSolid : theme.glassBorder, backgroundColor: chosen ? theme.accentSolid : theme.inputBg, opacity: taken.has(n) ? 0.25 : 1 }}><Text style={{ fontFamily: FONTS.sansBold, textDecorationLine: taken.has(n) ? 'line-through' : 'none', color: chosen ? '#FFFFFF' : theme.content }}>{n}</Text></Pressable>;
          })}</View>
        </View>;
      })}
      </View>
      {count > 0 && !valid && <Text style={{ ...caption, color: theme.rose }}>Enter 1–200 guests and choose at least one free seat per guest.</Text>}
    </View>
  </Sheet>;
}
