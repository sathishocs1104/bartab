import { useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { AppInput, PrimaryButton, Sheet } from './ui';

export default function ChangePinSheet({ open, onClose }) {
  const { theme } = useTheme();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);

  const reset = () => {
    setCurrentPin('');
    setNewPin('');
    setErr('');
    setOk(false);
    onClose();
  };

  const valid = /^\d{4}$/.test(currentPin) && /^\d{4}$/.test(newPin);

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setErr('');
    try {
      await staffApi.post('/staff/change-pin', { currentPin, newPin });
      setOk(true);
      setTimeout(reset, 1000);
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={reset} title="Change PIN">
      <View style={{ gap: 12 }}>
        <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
          Enter your current 4-digit PIN and choose a new PIN.
        </Text>
        <AppInput
          placeholder="Current PIN"
          value={currentPin}
          onChangeText={(v) => setCurrentPin(v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={4}
          style={{ textAlign: 'center', fontSize: 22, letterSpacing: 8 }}
        />
        <AppInput
          placeholder="New 4-digit PIN"
          value={newPin}
          onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={4}
          style={{ textAlign: 'center', fontSize: 22, letterSpacing: 8 }}
        />
        {err ? <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>{err}</Text> : null}
        {ok ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="checkmark-circle-outline" size={17} color={theme.mint} />
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.mint }}>PIN updated</Text>
          </View>
        ) : null}
        <PrimaryButton title={busy ? 'Updating…' : 'Update PIN'} disabled={!valid || busy} onPress={submit} />
      </View>
    </Sheet>
  );
}
