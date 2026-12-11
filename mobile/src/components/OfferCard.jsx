import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { offerDate, offerStatus } from '../lib/offerDisplay';
import { prettyTime } from './OfferSchedule';
import { Chip, GhostButton, GlassCard, PrimaryButton } from './ui';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function OfferCard({ offer, catalog, now, busy, onEdit, onToggle, style }) {
  const { theme } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const status = offerStatus(offer, now);
  const isBogo = offer.kind === 'BOGO';
  const kindCardBg = isBogo
    ? theme.isDark
      ? '#0A241D'
      : '#ECFDF5'
    : theme.isDark
      ? '#0C1F33'
      : '#EFF6FF';
  const kindBorder = isBogo ? theme.mintBorder : theme.skyBorder;
  const kindBoxBg = theme.isDark ? 'rgba(15, 23, 42, 0.48)' : 'rgba(255, 255, 255, 0.94)';
  const kindIcon = isBogo ? theme.mint : theme.sky;

  const categories = offer.scope === 'CATEGORIES';
  const names = categories
    ? offer.categories
    : offer.menuItemIds.map((id) => {
        const item = catalog.menu.find((entry) => entry.id === id);
        return item ? `${item.name} · ${item.size || 'Standard'}` : 'Item no longer on menu';
      });
  const days = [...new Set(offer.weekdays)].sort();
  const dayLabel =
    days.length === 7
      ? 'Every day'
      : days.join() === '1,2,3,4,5'
        ? 'Mon–Fri'
        : days.join() === '0,6'
          ? 'Sat & Sun'
          : days.map((day) => DAYS[day]).join(', ');

  return (
    <GlassCard borderColor={kindBorder} style={[{ padding: 0, overflow: 'hidden', backgroundColor: kindCardBg }, style]}>
      <View style={{ padding: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Chip label={status.label} tone={status.tone} />
          <View
            style={{
              borderRadius: 999,
              borderWidth: 1,
              borderColor: theme.line,
              backgroundColor: kindBoxBg,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.contentMuted }}>
              {categories
                ? `${names.length} ${names.length === 1 ? 'category' : 'categories'}`
                : `${names.length} ${names.length === 1 ? 'dish' : 'dishes'}`}
            </Text>
          </View>
        </View>

        <View style={{ gap: 2 }}>
          <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 20, color: theme.content }}>
            {isBogo ? `Buy ${offer.buyQty ?? 1} Get ${offer.freeQty ?? 1} free` : `${offer.percent}% off`}
          </Text>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.contentMuted }}>{offer.name}</Text>
        </View>

        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: 0.7, color: theme.contentSubtle }}>
              {categories ? 'On all items in' : 'Dishes included'}
            </Text>
            {names.length > 3 ? (
              <Pressable unstable_pressDelay={0} onPress={() => setExpanded(!expanded)} style={{ paddingVertical: 2 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: kindIcon }}>
                  {expanded ? 'Show less' : `+${names.length - 3} more`}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(expanded ? names : names.slice(0, 3)).map((name, index) => (
              <View
                key={`${name}-${index}`}
                style={{
                  borderRadius: 9,
                  borderWidth: 1,
                  borderColor: kindBorder,
                  backgroundColor: kindBoxBg,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                }}
              >
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.content }}>{name}</Text>
              </View>
            ))}
          </View>
          {isBogo ? (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
              Same item & size, ordered together.
            </Text>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View
            style={{
              flex: 1,
              borderRadius: 11,
              borderWidth: 1,
              borderColor: kindBorder,
              backgroundColor: kindBoxBg,
              padding: 8,
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 7,
            }}
          >
            <Ionicons name="time-outline" size={16} color={kindIcon} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.6, color: theme.contentSubtle }}>
                Time
              </Text>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content, marginTop: 2 }}>
                {offer.allDay ? 'All day' : `${prettyTime(offer.startTime)} – ${prettyTime(offer.endTime)}`}
              </Text>
              {!offer.allDay && offer.endTime < offer.startTime ? (
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 11, color: kindIcon }}>Ends next day</Text>
              ) : null}
            </View>
          </View>

          <View
            style={{
              flex: 1,
              borderRadius: 11,
              borderWidth: 1,
              borderColor: kindBorder,
              backgroundColor: kindBoxBg,
              padding: 8,
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 7,
            }}
          >
            <Ionicons name="calendar-outline" size={16} color={kindIcon} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.6, color: theme.contentSubtle }}>
                Date
              </Text>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content, marginTop: 2 }}>
                {offerDate(offer.startDate)}
                {offer.startDate !== offer.endDate ? ` – ${offerDate(offer.endDate)}` : ''}
              </Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 11, color: theme.contentSubtle }}>
                {offer.startDate !== offer.endDate ? `${dayLabel} · IST` : 'India time (IST)'}
              </Text>
            </View>
          </View>
        </View>

        <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, lineHeight: 16, color: theme.contentMuted }}>
          {status.hint}
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: kindBorder,
          backgroundColor: theme.isDark ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.60)',
          paddingHorizontal: 12,
          paddingVertical: 9,
        }}
      >
        <GhostButton
          small
          style={{ flex: 1, minHeight: 38, paddingVertical: 6 }}
          disabled={busy}
          title={status.tone === 'ended' ? 'Edit dates & reuse' : 'Edit offer'}
          onPress={() => onEdit(offer)}
        />
        {status.tone !== 'ended' ? (
          offer.active ? (
            <GhostButton small style={{ flex: 1, minHeight: 38, paddingVertical: 6 }} disabled={busy} title="Pause" onPress={() => onToggle(offer)} />
          ) : (
            <PrimaryButton small style={{ flex: 1, minHeight: 38, paddingVertical: 6 }} disabled={busy} title="Enable offer" onPress={() => onToggle(offer)} />
          )
        ) : null}
      </View>
    </GlassCard>
  );
}
