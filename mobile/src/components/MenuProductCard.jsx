import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { rupees } from '../lib/format';

export default function MenuProductCard({
  product,
  icon,
  quantities,
  pendingVariants,
  busy,
  canAdd,
  compact = false,
  showCategoryBadge = false,
  onQuantityChange,
  style,
}) {
  const { theme } = useTheme();
  const isDark = theme.isDark;
  const total = product.variants.reduce((sum, variant) => sum + (quantities[variant.id] || 0), 0);
  const hasSelection = total > 0;
  const offers = [...new Set(product.variants.map((v) => v.offer?.label).filter(Boolean))];

  const cardBg = isDark ? ['#211D30', '#171421'] : ['#FFFFFF', '#FCFAFF'];
  const cardBorder = hasSelection ? (isDark ? '#A57AFF' : '#9460FF') : isDark ? '#413450' : '#E2DAF9';
  const iconColors = isDark ? ['#463066', '#28335B'] : ['#EDE5FF', '#DFE6FF'];
  const iconBorder = isDark ? '#665284' : '#DBD0FB';
  const rowBorder = isDark ? 'rgba(255,255,255,0.09)' : '#E9E2FA';
  const titleColor = isDark ? '#F5F0FF' : '#151134';
  const mutedColor = isDark ? '#B9AFCA' : '#676080';
  const priceColor = isDark ? '#86B9FF' : '#123DE0';
  const offerBg = isDark ? '#123F2D' : '#E1F7E9';
  const offerFg = isDark ? '#9BE5BB' : '#087733';

  return (
    <View
      style={[
        {
          borderRadius: compact ? 20 : 24,
          borderWidth: 1,
          borderColor: cardBorder,
          backgroundColor: isDark ? '#1A1633' : '#FFFFFF',
          overflow: 'hidden',
          shadowColor: isDark ? '#000000' : hasSelection ? '#7C3AED' : '#5536A6',
          shadowOpacity: isDark ? 0.28 : hasSelection ? 0.25 : 0.16,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 5 },
          elevation: hasSelection ? 6 : 4,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={cardBg}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ paddingHorizontal: compact ? 11 : 16, paddingTop: compact ? 9 : 14, paddingBottom: 2 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 9 : 12, paddingBottom: compact ? 6 : 11 }}>
          <LinearGradient
            colors={iconColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: compact ? 38 : 48,
              height: compact ? 38 : 48,
              borderRadius: compact ? 11 : 14,
              borderWidth: 1,
              borderColor: iconBorder,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: compact ? 21 : 28, lineHeight: compact ? 25 : 32, color: titleColor }}>{icon}</Text>
          </LinearGradient>

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FONTS.displayExtra, fontSize: compact ? 16 : 17.5, color: titleColor }}>
              {product.name}
            </Text>
            <Text numberOfLines={1} style={{ marginTop: 2, fontFamily: FONTS.sansMedium, fontSize: compact ? 12 : 13, color: mutedColor }}>
              {showCategoryBadge ? `${product.category} · ${product.type}` : product.category}
            </Text>
          </View>

          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {hasSelection ? (
                <LinearGradient
                  colors={['#9D48FF', '#467CFF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}
                >
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: '#FFFFFF' }}>{total} added</Text>
                </LinearGradient>
              ) : null}
              {['LOCAL', 'IMPORTED'].includes(product.origin) ? (
                <View
                  style={{
                    borderRadius: 999,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    backgroundColor:
                      product.origin === 'IMPORTED'
                        ? isDark
                          ? '#24395B'
                          : '#E0EDFF'
                        : isDark
                          ? '#123F2D'
                          : '#D5F7E5',
                  }}
                >
                  <Text
                    style={{
                      fontFamily: FONTS.sansBold,
                      fontSize: 11,
                      color:
                        product.origin === 'IMPORTED'
                          ? isDark
                            ? '#A6CCFF'
                            : '#2757A1'
                          : isDark
                            ? '#9BE5BB'
                            : '#087733',
                    }}
                  >
                    {product.origin === 'LOCAL' ? 'Domestic' : 'Imported'}
                  </Text>
                </View>
              ) : null}
            </View>
            {offers.map((label) => (
              <View key={label} style={{ borderRadius: 6, backgroundColor: offerBg, paddingHorizontal: 7, paddingVertical: 2.5 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 10.5, color: offerFg }}>{label}</Text>
              </View>
            ))}
          </View>
        </View>

        {product.description && product.description !== product.category ? (
          <Text numberOfLines={2} style={{ marginBottom: 5, fontFamily: FONTS.sans, fontSize: 12, lineHeight: 16, color: mutedColor }}>
            {product.description}
          </Text>
        ) : null}

        {product.variants.map((variant) => {
          const quantity = quantities[variant.id] || 0;
          const pending = !!pendingVariants[variant.id];
          const size = variant.size?.trim();
          const label = !size || /^(standard( serving)?|serving)$/i.test(size) ? 'Serving' : size;
          const minusDisabled = busy || pending || !canAdd || quantity === 0;
          const plusDisabled = busy || pending || !canAdd || quantity >= 50;

          return (
            <View
              key={variant.id}
              style={{
                borderTopWidth: 1,
                borderTopColor: rowBorder,
                paddingVertical: compact ? 6 : 9,
                gap: 4,
                opacity: pending ? 0.65 : 1,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, fontFamily: FONTS.sansBold, fontSize: compact ? 13.5 : 14.5, color: titleColor }}>
                  {label}
                </Text>

                <Text
                  style={{
                    fontFamily: FONTS.displayExtra,
                    fontSize: compact ? 17 : 19,
                    color: priceColor,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {rupees(variant.price)}
                </Text>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Pressable
                    disabled={minusDisabled}
                    unstable_pressDelay={0}
                    hitSlop={4}
                    accessibilityLabel={`Decrease ${product.name} ${label}`}
                    onPress={() => onQuantityChange(variant, -1)}
                    style={({ pressed }) => ({
                      width: compact ? 36 : 42,
                      height: compact ? 36 : 42,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: minusDisabled ? (isDark ? '#302B3B' : '#EEEDF5') : isDark ? '#163B29' : '#E4F8EB',
                      borderWidth: 1,
                      borderColor: minusDisabled ? (isDark ? '#40384F' : '#E7E4F0') : isDark ? '#358055' : '#31A765',
                      transform: [{ scale: pressed && !minusDisabled ? 0.94 : 1 }],
                    })}
                  >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M5 12h14"
                        stroke={minusDisabled ? (isDark ? '#81768F' : '#A6A0BB') : isDark ? '#A5EBBF' : '#087C38'}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                    </Svg>
                  </Pressable>

                  <Text
                    style={{
                      minWidth: 22,
                      textAlign: 'center',
                      fontFamily: FONTS.displayExtra,
                      fontSize: compact ? 15.5 : 17,
                      color: titleColor,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {quantity}
                  </Text>

                  <Pressable
                    disabled={plusDisabled}
                    unstable_pressDelay={0}
                    hitSlop={4}
                    accessibilityLabel={`Increase ${product.name} ${label}`}
                    onPress={() => onQuantityChange(variant, 1)}
                    style={({ pressed }) => ({
                      width: compact ? 36 : 42,
                      height: compact ? 36 : 42,
                      borderRadius: 11,
                      overflow: 'hidden',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: plusDisabled ? (isDark ? '#302B3B' : '#EEEDF5') : '#13AF44',
                      borderWidth: plusDisabled ? 1 : 0,
                      borderColor: plusDisabled ? (isDark ? '#40384F' : '#E7E4F0') : 'transparent',
                      transform: [{ scale: pressed && !plusDisabled ? 0.94 : 1 }],
                    })}
                  >
                    {!plusDisabled ? (
                      <LinearGradient
                        colors={['#13AF44', '#079532']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                      />
                    ) : null}
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M12 5v14M5 12h14"
                        stroke={plusDisabled ? (isDark ? '#81768F' : '#A6A0BB') : '#FFFFFF'}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                    </Svg>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </LinearGradient>
    </View>
  );
}
