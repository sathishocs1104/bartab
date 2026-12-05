import { View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

export default function UnwindLogo({ size = 34, borderRadius = 11, style }) {
  return (
    <View style={[{ width: size, height: size, borderRadius, overflow: 'hidden' }, style]}>
      <Svg width={size} height={size} viewBox="0 0 1024 1024">
        <Defs>
          <LinearGradient id="unwindGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#6D28D9" />
            <Stop offset="100%" stopColor="#0EA5BE" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="1024" height="1024" fill="url(#unwindGrad)" />
        <Polygon points="290,322 734,322 512,567" fill="#FFFFFF" />
        <Polygon points="338,345 686,345 512,535" fill="#D4FA56" />
        <Line x1="512" y1="560" x2="512" y2="730" stroke="#FFFFFF" strokeWidth="25" strokeLinecap="round" />
        <Rect x="406" y="721" width="212" height="25" rx="12" ry="12" fill="#FFFFFF" />
        <Line x1="585" y1="424" x2="686" y2="266" stroke="#17304F" strokeWidth="12" strokeLinecap="round" />
        <Circle cx="590" cy="408" r="22" fill="#15803D" />
      </Svg>
    </View>
  );
}
