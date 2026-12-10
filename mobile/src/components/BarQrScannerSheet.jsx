import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { useResponsive } from '../lib/responsive';
import { parseBarSetupLink } from '../lib/api';
import { GhostButton, Sheet } from './ui';

/**
 * Modal sheet that scans a bar's setup QR code (`https://<bar>.../app-setup`,
 * `bareasy://setup?...`, JSON payload, or bar URL) and connects the app to it.
 */
export default function BarQrScannerSheet({ open, onClose, onDetected }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const lastScanRef = useRef({ raw: '', at: 0 });
  const scanningRef = useRef(false);
  const askedPermRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setBusy(false);
      setErr('');
      scanningRef.current = false;
      lastScanRef.current = { raw: '', at: 0 };
      askedPermRef.current = false;
      return;
    }
    if (!permission?.granted && permission?.canAskAgain !== false && !askedPermRef.current) {
      askedPermRef.current = true;
      requestPermission().catch(() => {});
    }
  }, [open, permission?.granted, permission?.canAskAgain, requestPermission]);

  const handleBarcode = async ({ data }) => {
    if (!open || busy || scanningRef.current || !data) return;
    const raw = String(data).trim();
    const now = Date.now();
    if (lastScanRef.current.raw === raw && now - lastScanRef.current.at <= 2000) return;

    const parsed = parseBarSetupLink(raw, { allowBareSlug: true });
    lastScanRef.current = { raw, at: now };
    if (!parsed?.origin) {
      setErr('Not a valid Bar Easy setup QR code.');
      return;
    }

    scanningRef.current = true;
    setBusy(true);
    setErr('');
    try {
      await onDetected(parsed.origin);
    } catch (e) {
      setErr(e?.message || 'Unable to connect to this bar.');
    } finally {
      scanningRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Scan Bar QR">
      <View style={{ gap: 14 }}>
        <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
          Point the camera at your bar&apos;s Setup QR code from the Manager Admin portal.
        </Text>

        {permission?.granted ? (
          <View
            style={{
              height: r.isTablet ? 290 : r.isCompact ? 210 : 250,
              borderRadius: 22,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: theme.accentBorder,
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
                  width: Math.round(Math.min(r.usableWidth * 0.44, 185)),
                  height: Math.round(Math.min(r.usableWidth * 0.44, 185)),
                  borderRadius: 18,
                  borderWidth: 2,
                  borderColor: theme.accent,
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
                backgroundColor: 'rgba(0,0,0,0.68)',
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}
            >
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: '#C4B5FD' }}>
                {busy ? '● CONNECTING BAR…' : '● LIVE QR SCAN'}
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
              <Ionicons name="qr-code-outline" size={20} color={theme.accent} />
              <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.content, flex: 1 }}>
                Allow camera access to scan the bar setup QR code.
              </Text>
            </View>
            <GhostButton small title="Enable Camera" icon="camera-outline" onPress={requestPermission} />
          </View>
        )}

        {err ? (
          <View
            style={{
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.roseBorder,
              backgroundColor: theme.roseBg,
              paddingVertical: 10,
              paddingHorizontal: 14,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.rose, textAlign: 'center' }}>
              {err}
            </Text>
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}
