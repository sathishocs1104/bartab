import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getApiOrigin, getApiToken, staffApi, triggerUnauthorized } from '../lib/api';
import { useStaff } from '../context/StaffContext';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { GhostButton, GlassCard, PrimaryButton, Sheet } from './ui';

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_XLSX_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 90000;

const FILTERS = [
  ['ALL', 'All'],
  ['IMPORTED', 'Imported'],
  ['SKIPPED', 'Skipped'],
  ['ERROR', 'Errors'],
];

const matchesFilter = (row, value) =>
  value === 'ALL' || (value === 'IMPORTED' ? ['CREATED', 'UPDATED'].includes(row.status) : row.status === value);

export default function MenuWorkbook({ onImported }) {
  const { theme } = useTheme();
  const { online } = useStaff();
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const working = useRef(false);

  const showReport = (data, file) => {
    setResult({ ...data, file, time: new Date().toISOString() });
    setFilter('ALL');
    setReportOpen(true);
  };

  const download = async (sample) => {
    if (working.current) return;
    if (!online) {
      setError('You are offline. Connect to the internet and try again.');
      setSuccess('');
      return;
    }
    working.current = true;
    setBusy(sample ? 'sample' : 'export');
    setError('');
    setSuccess('');
    let timer;
    try {
      const token = getApiToken();
      const dest = new File(Paths.cache, `menu-${sample ? 'sample' : 'export'}.xlsx`);
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('Download interrupted or timed out. Check your connection and try again.');
          err.name = 'AbortError';
          reject(err);
        }, REQUEST_TIMEOUT_MS);
      });
      const downloaded = await Promise.race([
        File.downloadFileAsync(`${getApiOrigin()}/api/admin/menu/workbook${sample ? '?sample=true' : ''}`, dest, {
          idempotent: true,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }),
        timeoutPromise,
      ]);
      if (!downloaded?.size) {
        throw new Error('The downloaded file was empty. Please try again.');
      }
      await Sharing.shareAsync(downloaded.uri, {
        mimeType: MIME,
        UTI: 'org.openxmlformats.spreadsheetml.sheet',
        dialogTitle: sample ? 'Sample Menu XLSX' : 'Export Menu XLSX',
      });
      setSuccess(`${sample ? 'Sample' : 'Menu export'} is ready.`);
    } catch (e) {
      const raw = e?.message || '';
      if (raw.includes('401')) {
        triggerUnauthorized();
        setError('Your session expired. Sign in again to continue.');
      } else if (e?.name === 'AbortError' || e instanceof TypeError) {
        setError('Download interrupted or timed out. Check your connection and try again.');
      } else {
        setError(raw || 'Download failed. Please try again.');
      }
    } finally {
      if (timer) clearTimeout(timer);
      working.current = false;
      setBusy('');
    }
  };

  const pickAndUpload = async () => {
    if (working.current) return;
    setError('');
    setSuccess('');
    if (!online) {
      setError('You are offline. Connect to the internet and try again.');
      return;
    }
    let fileName = 'menu.xlsx';
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [MIME, '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      fileName = asset.name || 'menu.xlsx';
      if (!/\.xlsx$/i.test(fileName) || (asset.size !== undefined && (asset.size <= 0 || asset.size > MAX_XLSX_BYTES))) {
        const message = 'Choose a non-empty .xlsx file up to 2 MB.';
        setError(message);
        showReport({ rows: [{ status: 'ERROR', messages: [message] }] }, fileName);
        return;
      }

      working.current = true;
      setBusy('import');
      const buffer = await new File(asset.uri).arrayBuffer();
      if (!buffer.byteLength || buffer.byteLength > MAX_XLSX_BYTES) {
        const message = 'Choose a non-empty .xlsx file up to 2 MB.';
        setError(message);
        showReport({ rows: [{ status: 'ERROR', messages: [message] }] }, fileName);
        return;
      }

      const data = await staffApi.postBinary('/admin/menu/import', MIME, buffer, { timeoutMs: REQUEST_TIMEOUT_MS });
      if (!data || !Array.isArray(data.rows)) {
        throw new Error('The server returned an unexpected result. Refresh the menu before trying again.');
      }
      showReport(data, fileName);
      setSuccess(
        `Import complete: ${data.created} inserted, ${data.updated} updated, ${data.skipped} skipped, ${data.errorCount} errors.`
      );
      try {
        await onImported?.();
      } catch {
        setError('Import saved, but the menu view could not refresh. Pull down to refresh and see the changes.');
      }
    } catch (e) {
      let message = e?.message || 'Import failed. Please try again.';
      if (e?.status === 401) {
        message = 'Your session expired. Sign in again to continue.';
      } else if (e?.name === 'AbortError' || e instanceof TypeError) {
        message =
          'Connection lost or request timed out. The import result could not be confirmed. Refresh or export the menu to check before importing again.';
      }
      setError(message);
      const report = e?.data?.total !== undefined ? e.data : { rows: [{ status: 'ERROR', messages: [message] }] };
      showReport(report, fileName);
    } finally {
      working.current = false;
      setBusy('');
    }
  };

  const reportRows = result?.rows || [];
  const visibleRows = reportRows.filter((row) => matchesFilter(row, filter));

  const shareReportCsv = async () => {
    if (!visibleRows.length || !result) return;
    try {
      const cell = (value) =>
        `"${String(value ?? '')
          .replace(/^[=+@\-\t\r]/, "'$&")
          .replace(/"/g, '""')}"`;
      const rows = [
        [
          'File',
          'Time (UTC)',
          'Total rows',
          'Inserted count',
          'Updated count',
          'Skipped count',
          'Error count',
          'Excel row',
          'Item ID',
          'Item',
          'Type',
          'Subcategory',
          'Size',
          'Status',
          'Details',
        ],
        ...visibleRows.map((row) => [
          result.file,
          result.time,
          result.total,
          result.created,
          result.updated,
          result.skipped,
          result.errorCount,
          row.row,
          row.itemId,
          row.name,
          row.type,
          row.category,
          row.size,
          row.status,
          (row.messages || []).join('; '),
        ]),
      ];
      const csv = `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`;
      const csvFile = new File(Paths.cache, `menu-import-report-${filter.toLowerCase()}.csv`);
      await csvFile.write(csv);
      await Sharing.shareAsync(csvFile.uri, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
        dialogTitle: 'Menu import report (CSV)',
      });
    } catch (e) {
      setError(e?.message || 'Could not export CSV report.');
    }
  };

  return (
    <GlassCard style={{ gap: 8, padding: 11 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content, flex: 1 }}>
          Import / export menu (XLSX)
        </Text>
        <Pressable
          unstable_pressDelay={0}
          onPress={() => setInfoOpen(true)}
          hitSlop={8}
          accessibilityLabel="Import and export menu instructions"
          style={({ pressed }) => ({
            width: 30,
            height: 30,
            borderRadius: 999,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: theme.accentBorder,
            backgroundColor: theme.accentSoft,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Ionicons name="information-circle-outline" size={18} color={theme.accent} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <GhostButton
          small
          icon="document-text-outline"
          title={busy === 'sample' ? 'Preparing…' : 'Sample XLSX'}
          disabled={!!busy || !online}
          onPress={() => download(true)}
          style={{ borderColor: theme.amberBorder, backgroundColor: theme.amberBg }}
        />
        <GhostButton
          small
          icon="download-outline"
          title={busy === 'export' ? 'Exporting…' : 'Export menu'}
          disabled={!!busy || !online}
          onPress={() => download(false)}
          style={{ borderColor: theme.skyBorder, backgroundColor: theme.skyBg }}
        />
        <PrimaryButton
          small
          icon="cloud-upload-outline"
          title={busy === 'import' ? 'Importing…' : 'Import XLSX'}
          disabled={!!busy || !online}
          loading={busy === 'import'}
          onPress={pickAndUpload}
        />
      </View>

      {!online ? (
        <View
          style={{
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.roseBorder,
            backgroundColor: theme.roseBg,
            padding: 10,
          }}
        >
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.rose }}>
            You are offline. Reconnect to import or export your menu.
          </Text>
        </View>
      ) : null}

      {busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.accent, flex: 1 }}>
            {busy === 'import'
              ? 'Uploading and checking menu rows. Please keep this screen open…'
              : 'Preparing your XLSX download…'}
          </Text>
        </View>
      ) : null}

      {success ? (
        <View
          style={{
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.mintBorder,
            backgroundColor: theme.mintBg,
            padding: 10,
          }}
        >
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.mint }}>{success}</Text>
        </View>
      ) : null}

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
        <GhostButton small title="View last import report" onPress={() => setReportOpen(true)} />
      ) : null}

      <Sheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Menu import report"
        footer={
          <PrimaryButton
            style={{ width: '100%', maxWidth: '100%' }}
            disabled={!visibleRows.length}
            title={`Download ${filter === 'ALL' ? 'full' : filter.toLowerCase()} report (CSV)`}
            onPress={shareReportCsv}
          />
        }
      >
        <View style={{ gap: 10 }}>
          {result?.file ? (
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.contentMuted }}>
              {result.file}
            </Text>
          ) : null}

          {result?.total !== undefined ? (
            <View
              style={{
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.line,
                backgroundColor: theme.surfaceSoft,
                padding: 12,
              }}
            >
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                {result.total} rows · {result.created} inserted · {result.updated} updated · {result.skipped} skipped ·{' '}
                {result.errorCount} errors
              </Text>
            </View>
          ) : null}

          <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: theme.contentSubtle }}>
            Errors are invalid rows; skipped rows have conflicts. Neither is imported. Correct the details below before re-importing.
          </Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {FILTERS.map(([value, label]) => {
              const active = filter === value;
              const count = reportRows.filter((row) => matchesFilter(row, value)).length;
              return (
                <Pressable
                  key={value}
                  unstable_pressDelay={0}
                  onPress={() => setFilter(value)}
                  style={{
                    minHeight: 38,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    justifyContent: 'center',
                    alignItems: 'center',
                    backgroundColor: active ? theme.accentSolid : theme.surfaceSoft,
                    borderWidth: 1,
                    borderColor: active ? theme.accentSolid : theme.line,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: FONTS.sansSemi,
                      fontSize: 12,
                      color: active ? '#FFFFFF' : theme.content,
                    }}
                  >
                    {label} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={{
              maxHeight: 320,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.line,
              padding: 8,
            }}
          >
            <ScrollView nestedScrollEnabled style={{ maxHeight: 300 }}>
              <View style={{ gap: 8 }}>
                {visibleRows.map((row, index) => {
                  const okRow = ['CREATED', 'UPDATED'].includes(row.status);
                  return (
                    <View
                      key={`${row.row ?? 'file'}-${index}`}
                      style={{
                        borderRadius: 10,
                        backgroundColor: theme.surfaceSoft,
                        padding: 10,
                        gap: 4,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: theme.content, flex: 1 }}>
                          {row.row ? `Row ${row.row}` : 'File'}
                          {row.name ? ` · ${row.name}` : ''}
                          {row.size ? ` · ${row.size}` : ''}
                        </Text>
                        <Text
                          style={{
                            fontFamily: FONTS.sansBold,
                            fontSize: 11.5,
                            color: okRow ? theme.mint : theme.rose,
                          }}
                        >
                          {row.status}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 17, color: theme.contentMuted }}>
                        {(row.messages || []).join('; ')}
                      </Text>
                    </View>
                  );
                })}
                {!visibleRows.length ? (
                  <Text
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 13,
                      color: theme.contentSubtle,
                      textAlign: 'center',
                      padding: 16,
                    }}
                  >
                    No rows in this category.
                  </Text>
                ) : null}
              </View>
            </ScrollView>
          </View>
        </View>
      </Sheet>

      <Sheet open={infoOpen} onClose={() => setInfoOpen(false)} title="Import / export menu (XLSX)">
        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 19, color: theme.contentMuted }}>
            Download the sample or export your menu, edit the Menu sheet, then import it. Matching servings update; new servings are added. Repeated items update in row order; the last valid row wins. Invalid or conflicting rows are reported. Prices are in rupees.
          </Text>
          <View
            style={{
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.line,
              backgroundColor: theme.surfaceSoft,
              padding: 11,
              gap: 6,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, lineHeight: 18, color: theme.content }}>
              Rules & limits
            </Text>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
              Type = Bar / Food / Beverages / Tobacco. Subcategory = Rum, Whisky, Starters, etc. Keep exported Item IDs when editing. Maximum 2 MB / 2000 rows.
            </Text>
          </View>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
            Sample includes: 30 ml · 60 ml · Bottle · Beer · Food · Soft drinks · Tobacco
          </Text>
        </View>
      </Sheet>
    </GlassCard>
  );
}
