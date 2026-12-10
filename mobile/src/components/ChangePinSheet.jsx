import { useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../lib/api';
import { useStaff } from '../context/StaffContext';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { AppInput, PrimaryButton, Sheet } from './ui';

export default function ChangePinSheet({ open, onClose }) {
  const { theme } = useTheme();
  const { staff } = useStaff();
  const manager = staff?.role === 'MANAGER';
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);

  const reset = () => {
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setErr('');
    setOk(false);
    onClose();
  };

  const valid =
    (manager ? currentPin.length >= 4 : /^\d{4}$/.test(currentPin)) &&
    /^\d{4}$/.test(newPin) &&
    newPin === confirmPin;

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
          {manager
            ? 'Enter your current PIN (or existing admin password) and choose a new 4-digit PIN.'
            : 'Enter your current 4-digit PIN and choose a new one.'}
        </Text>
        <AppInput
          placeholder={manager ? 'Current PIN or password' : 'Current PIN'}
          value={currentPin}
          onChangeText={(v) => setCurrentPin(manager ? v : v.replace(/\D/g, '').slice(0, 4))}
          keyboardType={manager ? 'default' : 'number-pad'}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          maxLength={manager ? 128 : 4}
          style={{ textAlign: 'center', fontSize: 20, letterSpacing: currentPin.length <= 4 ? 8 : 1 }}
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
        <AppInput
          placeholder="Confirm new PIN"
          value={confirmPin}
          onChangeText={(v) => setConfirmPin(v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={4}
          style={{ textAlign: 'center', fontSize: 22, letterSpacing: 8 }}
        />
        {newPin && confirmPin && newPin !== confirmPin ? (
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.rose }}>
            New values do not match
          </Text>
        ) : null}
        {err ? <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>{err}</Text> : null}
        {ok ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="checkmark-circle-outline" size={17} color={theme.mint} />
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.mint }}>
              PIN changed. Use it next time you sign in.
            </Text>
          </View>
        ) : null}
        <PrimaryButton title={busy ? 'Saving…' : 'Save new PIN'} disabled={!valid || busy} onPress={submit} />
      </View>
    </Sheet>
  );
}
