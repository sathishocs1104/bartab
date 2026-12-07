import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
    <GlassCard style={[{ padding: 0, overflow: 'hidden' }, style]}>
      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Chip label={status.label} tone={status.tone} />
          <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12, color: theme.contentSubtle }}>
            {categories
              ? `${names.length} ${names.length === 1 ? 'category' : 'categories'}`
              : `${names.length} ${names.length === 1 ? 'item' : 'items'}`}
          </Text>
        </View>

        <View style={{ gap: 2 }}>
          <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 22, color: theme.accent }}>
            {offer.kind === 'BOGO' ? 'Buy 1 Get 1 free' : `${offer.percent}% off`}
          </Text>
          <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 14, color: theme.contentMuted }}>{offer.name}</Text>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.contentSubtle }}>
            {categories ? 'On all items in' : 'On these items'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(expanded ? names : names.slice(0, 2)).map((name, index) => (
              <View
                key={`${name}-${index}`}
                style={{ borderRadius: 8, backgroundColor: theme.surfaceSoft, paddingHorizontal: 10, paddingVertical: 6 }}
              >
                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.content }}>{name}</Text>
              </View>
            ))}
          </View>
          {names.length > 2 ? (
            <Pressable unstable_pressDelay={0} onPress={() => setExpanded(!expanded)} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: theme.accent }}>
                {expanded ? 'Show less' : `View ${names.length - 2} more`}
              </Text>
            </Pressable>
          ) : null}
          {offer.kind === 'BOGO' ? (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
              Same item & size, ordered together.
            </Text>
          ) : null}
        </View>

        <View style={{ borderRadius: 14, backgroundColor: theme.surfaceSoft, padding: 12, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: theme.content }}>
              {offer.allDay ? 'All day' : `${prettyTime(offer.startTime)} – ${prettyTime(offer.endTime)}`}
            </Text>
            {!offer.allDay && offer.endTime < offer.startTime ? (
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.accent }}>next day</Text>
            ) : null}
          </View>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>
            {offerDate(offer.startDate)}
            {offer.startDate !== offer.endDate ? ` – ${offerDate(offer.endDate)}` : ''}
          </Text>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
            {offer.startDate !== offer.endDate ? `${dayLabel} · India time` : 'India time'}
          </Text>
        </View>

        <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: theme.contentMuted }}>
          {status.hint}
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: theme.line,
          padding: 12,
        }}
      >
        <GhostButton
          small
          style={{ flex: 1 }}
          disabled={busy}
          title={status.tone === 'ended' ? 'Edit dates & reuse' : 'Edit offer'}
          onPress={() => onEdit(offer)}
        />
        {status.tone !== 'ended' ? (
          offer.active ? (
            <GhostButton small style={{ flex: 1 }} disabled={busy} title="Pause" onPress={() => onToggle(offer)} />
          ) : (
            <PrimaryButton small style={{ flex: 1 }} disabled={busy} title="Enable offer" onPress={() => onToggle(offer)} />
          )
        ) : null}
      </View>
    </GlassCard>
  );
}
