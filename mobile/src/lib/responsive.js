import { useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';

/**
 * Provides live viewport metrics and responsive layout helpers across:
 * - Compact phones / iPods (< 365pt width)
 * - Standard & large phones (365pt - 599pt)
 * - Tablets / iPads (600pt - 899pt)
 * - Wide tablets / landscape iPads (>= 900pt)
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const inTabBar = (useContext(BottomTabBarHeightContext) || 0) > 0;
  const effectiveBottomInset = inTabBar ? 0 : insets.bottom;

  const usableWidth = Math.max(280, width - insets.left - insets.right);
  const isCompact = usableWidth < 365;
  const isPhone = usableWidth < 600;
  const isTablet = usableWidth >= 600;
  const isWideTablet = usableWidth >= 900;
  const isLandscape = width > height;

  const gutter = isCompact ? 12 : isTablet ? 24 : 16;
  const padL = Math.max(insets.left + (isLandscape && insets.left ? 8 : 0), gutter);
  const padR = Math.max(insets.right + (isLandscape && insets.right ? 8 : 0), gutter);
  const gap = isCompact ? 8 : isTablet ? 12 : 9;

  const contentMaxWidth = isWideTablet ? 1120 : isTablet ? 900 : 620;
  const sheetMaxWidth = isTablet ? 580 : undefined;

  const cardColumns = isWideTablet ? 3 : isTablet ? 2 : 1;
  const twoColOnTablet = isTablet ? 2 : 1;
  const kpiColumns = isTablet ? 4 : 2;

  const containerWidth = Math.min(width, contentMaxWidth);
  const innerWidth = Math.max(240, containerWidth - padL - padR);

  const colWidth = (cols, itemGap = gap) => {
    if (!cols || cols <= 1) return '100%';
    return Math.floor((innerWidth - itemGap * (cols - 1)) / cols);
  };

  const scrollContentStyle = (extra = {}) => ({
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingLeft: padL,
    paddingRight: padR,
    paddingTop: isCompact ? 8 : isTablet ? 12 : 10,
    paddingBottom: Math.max(effectiveBottomInset + 16, 20),
    gap,
    ...extra,
  });

  return {
    width,
    height,
    insets,
    inTabBar,
    usableWidth,
    innerWidth,
    isCompact,
    isPhone,
    isTablet,
    isWideTablet,
    isLandscape,
    gutter,
    padL,
    padR,
    gap,
    contentMaxWidth,
    sheetMaxWidth,
    cardColumns,
    twoColOnTablet,
    kpiColumns,
    colWidth,
    scrollContentStyle,
  };
}
