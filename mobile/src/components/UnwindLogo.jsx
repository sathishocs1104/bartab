import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useStaff } from '../context/StaffContext';

export default function UnwindLogo({ size = 42, borderRadius = 13, style }) {
  const { barSelected, site, apiOrigin } = useStaff();
  const [imgErr, setImgErr] = useState(false);
  const rawLogo = barSelected ? site?.logo || '' : '';
  const logoUri = !barSelected
    ? ''
    : rawLogo
      ? /^(data:|https?:)/i.test(rawLogo)
        ? rawLogo
        : `${apiOrigin}${rawLogo.startsWith('/') ? '' : '/'}${rawLogo}`
      : apiOrigin
        ? `${apiOrigin}/api/pwa/icon/192.png`
        : '';

  useEffect(() => {
    setImgErr(false);
  }, [logoUri]);

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          overflow: 'hidden',
          shadowColor: '#6D28D9',
          shadowOpacity: 0.25,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
          elevation: 4,
        },
        style,
      ]}
    >
      {logoUri && !imgErr ? (
        <Image
          source={{ uri: logoUri }}
          style={{ width: size, height: size }}
          resizeMode="contain"
          onError={() => setImgErr(true)}
        />
      ) : (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Defs>
          <LinearGradient id="unwindMarkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#A36BFF" />
            <Stop offset="55%" stopColor="#6E20ED" />
            <Stop offset="100%" stopColor="#3E06B9" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="64" height="64" rx="14" fill="url(#unwindMarkGrad)" />
        <Path d="M12 17h40L32 38 12 17Z" stroke="#FFFFFF" strokeWidth="3" strokeLinejoin="round" />
        <Path d="M19 23h26L32 36 19 23Z" fill="#DDD6FE" />
        <Path
          d="M32 38v16m-10 3c0-4 20-4 20 0H22Z"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path d="m35 27 15-17" stroke="#FCD34D" strokeWidth="3" strokeLinecap="round" />
        <Circle cx="35" cy="27" r="5" fill="#84CC16" />
        <Circle cx="35" cy="27" r="2" fill="#F97316" />
        <Path d="M15 13c8-2 26-2 34 0" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth="2" strokeLinecap="round" />
        </Svg>
      )}
    </View>
  );
}
