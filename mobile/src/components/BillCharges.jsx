import { Text, View } from 'react-native';
import { rupees } from '../lib/format';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';

export default function BillCharges({ bill, card = false, subtotalHint }) {
  const { theme } = useTheme();
  if (!bill) return null;

  const rows = [
    ['Subtotal', bill.subtotal ?? bill.total],
    ...(bill.offerDiscount > 0 ? [['Offer discount', -bill.offerDiscount]] : []),
    ...(bill.discountPercent ? [[`Discount ${bill.discountPercent}%`, -bill.discountAmount]] : []),
    ...(bill.gstRate
      ? [
          [`CGST (${bill.gstRate / 2}%)`, bill.cgst],
          [`SGST (${bill.gstRate / 2}%)`, bill.sgst],
        ]
      : []),
    ...(bill.vatRate ? [[`VAT (${bill.vatRate}%)`, bill.vat]] : []),
    ['Round off', bill.roundOff || 0],
  ];

  if (card) {
    return (
      <View
        style={{
          borderRadius: 16,
          borderWidth: 1,
          borderColor: theme.line,
          backgroundColor: theme.surfaceSoft,
          padding: 14,
          gap: 8,
        }}
      >
        <View style={{ gap: 6 }}>
          {rows.map(([label, amount]) => (
            <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>{label}</Text>
              <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content, fontVariant: ['tabular-nums'] }}>
                  {rupees(amount)}
                </Text>
                {label === 'Subtotal' && subtotalHint ? (
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentMuted, marginTop: 2, textAlign: 'right' }}>
                    {subtotalHint}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
        <View
          style={{
            borderTopWidth: 1,
            borderStyle: 'dashed',
            borderTopColor: theme.line,
            paddingTop: 10,
            marginTop: 2,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 16, color: theme.content }}>Grand Total</Text>
          <Text
            style={{
              fontFamily: FONTS.displayExtra,
              fontSize: 18,
              color: theme.isDark ? '#7DD3FC' : '#1D4ED8',
              fontVariant: ['tabular-nums'],
            }}
          >
            {rupees(bill.total)}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ marginVertical: 8, gap: 6 }}>
      {rows.map(([label, amount]) => (
        <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: theme.contentMuted }}>{label}</Text>
          <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>{rupees(amount)}</Text>
            {label === 'Subtotal' && subtotalHint ? (
              <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentMuted, marginTop: 2, textAlign: 'right' }}>
                {subtotalHint}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: theme.line,
          paddingTop: 8,
          marginTop: 2,
          flexDirection: 'row',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>Grand Total</Text>
        <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>{rupees(bill.total)}</Text>
      </View>
    </View>
  );
}
