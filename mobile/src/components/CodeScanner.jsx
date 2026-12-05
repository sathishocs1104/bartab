import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { useResponsive } from '../lib/responsive';
import { AppInput, ForestPillButton, GhostButton } from './ui';

export default function CodeScanner({ onCode, busy }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState('');
  const lastScanRef = useRef({ code: '', at: 0 });
  const scanningRef = useRef(false);

  const handleBarcode = async ({ data }) => {
    if (busy || scanningRef.current || !data) return;
    const raw = String(data).trim();
    const now = Date.now();
    if (!/^\d{6}$/.test(raw)) return;
    if (lastScanRef.current.code === raw && now - lastScanRef.current.at <= 2000) return;
    scanningRef.current = true;
    lastScanRef.current = { code: raw, at: now };
    try {
      await onCode(raw);
    } finally {
      scanningRef.current = false;
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {permission?.granted ? (
        <View
          style={{
            height: r.isTablet ? 270 : r.isCompact ? 190 : 230,
            borderRadius: 22,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: theme.mintBorder,
            backgroundColor: '#000',
          }}
        >
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={handleBarcode}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              inset: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: Math.round(Math.min(r.usableWidth * 0.42, 180)),
                height: Math.round(Math.min(r.usableWidth * 0.42, 180)),
                borderRadius: 18,
                borderWidth: 2,
                borderColor: theme.mint,
                backgroundColor: 'rgba(0,0,0,0.08)',
              }}
            />
          </View>
          <View
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              borderRadius: 999,
              backgroundColor: 'rgba(0,0,0,0.65)',
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: '#2EE6A6' }}>
              ● LIVE QR SCAN
            </Text>
          </View>
        </View>
      ) : (
        <View
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: theme.accentBorder,
            backgroundColor: theme.accentBg,
            padding: 14,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="wine-outline" size={20} color={theme.accent} />
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.content, flex: 1 }}>
              Allow camera access to scan the customer's QR, or enter their 6-digit code below.
            </Text>
          </View>
          <GhostButton small title="Enable Camera" icon="camera-outline" onPress={requestPermission} />
        </View>
      )}

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.contentMuted, textTransform: 'uppercase' }}>
            Customer 6-digit code
          </Text>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.contentSubtle }}>
            {manual.length}/6
          </Text>
        </View>
        <AppInput
          value={manual}
          onChangeText={(v) => setManual(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="000000"
          style={{ textAlign: 'center', fontSize: 24, letterSpacing: 10, fontFamily: FONTS.displayBold }}
        />
      </View>

      <ForestPillButton
        title={busy ? 'Verifying…' : 'Verify Customer'}
        icon="checkmark-outline"
        loading={busy}
        disabled={busy || manual.length !== 6}
        onPress={() => onCode(manual)}
      />
    </View>
  );
}
