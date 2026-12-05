import { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getApiOrigin, getApiToken, staffApi, triggerUnauthorized } from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { GhostButton, GlassCard, PrimaryButton } from './ui';

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_XLSX_BYTES = 2 * 1024 * 1024;

export default function MenuWorkbook({ onImported }) {
  const { theme } = useTheme();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const working = useRef(false);

  const download = async (sample) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    try {
      const token = getApiToken();
      const dest = new File(Paths.cache, `menu-${sample ? 'sample' : 'export'}.xlsx`);
      const downloaded = await File.downloadFileAsync(
        `${getApiOrigin()}/api/admin/menu/workbook${sample ? '?sample=true' : ''}`,
        dest,
        {
          idempotent: true,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }
      );
      await Sharing.shareAsync(downloaded.uri, {
        mimeType: MIME,
        UTI: 'org.openxmlformats.spreadsheetml.sheet',
        dialogTitle: sample ? 'Sample Menu XLSX' : 'Export Menu XLSX',
      });
    } catch (e) {
      const msg = e?.message || 'Download failed';
      if (msg.includes('401')) triggerUnauthorized();
      setError(msg);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const pickAndUpload = async () => {
    if (working.current) return;
    setResult(null);
    setError('');
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [MIME, '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      if (!/\.xlsx$/i.test(asset.name || '') || (asset.size !== undefined && (asset.size <= 0 || asset.size > MAX_XLSX_BYTES))) {
        setError('Choose a non-empty .xlsx file up to 2 MB.');
        return;
      }

      working.current = true;
      setBusy(true);
      const buffer = await new File(asset.uri).arrayBuffer();
      if (!buffer.byteLength || buffer.byteLength > MAX_XLSX_BYTES) {
        setError('Choose a non-empty .xlsx file up to 2 MB.');
        return;
      }
      const data = await staffApi.postBinary('/admin/menu/import', MIME, buffer);
      if (data?.total !== undefined) setResult(data);
      await onImported?.();
    } catch (e) {
      if (e?.data?.total !== undefined) setResult(e.data);
      setError(e?.message || 'Import failed. No changes were saved.');
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <GlassCard style={{ gap: 10 }}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: theme.content }}>
          Import / export menu (XLSX)
        </Text>
        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 18, color: theme.contentMuted }}>
          Download the sample or export your menu, edit the Menu sheet, then import it. Matching servings update; new servings are added. Invalid rows are skipped. Prices are in rupees.
        </Text>
        <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: theme.contentSubtle }}>
          Type = Bar / Food / Beverages / Tobacco. Subcategory = Rum, Whisky, Starters, etc. Keep exported Item IDs when editing. Maximum 2 MB / 2000 rows.
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <GhostButton small icon="download-outline" title="Sample XLSX" disabled={busy} onPress={() => download(true)} />
        <GhostButton small icon="share-outline" title="Export menu" disabled={busy} onPress={() => download(false)} />
        <PrimaryButton
          small
          icon="cloud-upload-outline"
          title={busy ? 'Processing…' : 'Import XLSX'}
          disabled={busy}
          loading={busy}
          onPress={pickAndUpload}
        />
      </View>

      {error ? (
        <View
          style={{
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.roseBorder,
            backgroundColor: theme.roseBg,
            padding: 10,
          }}
        >
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.rose }}>{error}</Text>
        </View>
      ) : null}

      {result ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
            {result.total} rows · {result.created} added · {result.updated} updated · {result.skipped} skipped
          </Text>
          {result.errors?.length ? (
            <View
              style={{
                maxHeight: 220,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.line,
                backgroundColor: theme.surfaceSoft,
                padding: 10,
              }}
            >
              <ScrollView nestedScrollEnabled style={{ maxHeight: 200 }}>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted, marginBottom: 8 }}>
                  Correct these rows and re-import. Successfully imported rows will update when imported again.
                </Text>
                <View style={{ gap: 8 }}>
                  {result.errors.map((entry) => (
                    <View key={entry.row} style={{ gap: 2 }}>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.content }}>
                        Row {entry.row}
                        {entry.name ? ` — ${entry.name}` : ''}
                      </Text>
                      {entry.messages.map((message, index) => (
                        <Text key={index} style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.rose, paddingLeft: 10 }}>
                          • {message}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          ) : null}
        </View>
      ) : null}
    </GlassCard>
  );
}
