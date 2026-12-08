import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { staffApi } from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { AppInput, GlassCard, PrimaryButton, Sheet } from './ui';

export default function AddSeatsSheet({ open, onClose, bookingId, online, onSaved }) {
  const { theme } = useTheme();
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
  return <Sheet open={open} onClose={() => { if (!saving.current) onClose(); }} title="Add table / seats">
    <View style={{ gap: 14 }}>
      <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>Seat additional guests with this party. Orders continue on the same bill.</Text>
      {!!error && <Text accessibilityRole="alert" style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.rose }}>{error}</Text>}
      {!tables && !error && <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>Loading available seats…</Text>}
      {available?.length === 0 && <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>No free seats available.</Text>}
      {available?.map(t => {
        const taken = new Set(t.bookings.flatMap(b => b.seats));
        return <GlassCard key={t.id} style={{ padding: 14, gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontFamily: FONTS.sansBold, color: theme.content }}>{t.name}</Text><Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>{t.seats - taken.size} free seats</Text></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: t.seats }, (_, i) => i + 1).map(n => {
            const chosen = selected[t.id]?.includes(n) || false;
            return <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${t.name} seat ${n}`} accessibilityState={{ selected: chosen, disabled: busy || taken.has(n) }} disabled={busy || taken.has(n)} onPress={() => toggle(t.id, n)} style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: chosen ? theme.mint : theme.line, backgroundColor: chosen ? theme.mint : theme.surfaceSoft, opacity: taken.has(n) ? 0.25 : 1 }}><Text style={{ fontFamily: FONTS.sansBold, color: chosen ? theme.greenText : theme.content }}>{n}</Text></Pressable>;
          })}</View>
        </GlassCard>;
      })}
      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.contentMuted }}>Additional guests</Text>
      <AppInput accessibilityLabel="Additional guests" value={guests} onChangeText={(v) => setGuests(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" editable={!busy} />
      <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>{count} seats selected · Choose at least one seat per additional guest.</Text>
      <PrimaryButton title={busy ? 'Adding…' : 'Add to this booking'} loading={busy} disabled={busy || !online || !valid} onPress={save} />
    </View>
  </Sheet>;
}
