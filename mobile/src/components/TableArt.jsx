import { useId } from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

const RING_COLORS = {
  mint: { stroke: '#6EE7B7', glow: 'rgba(110, 231, 183, 0.30)' },
  amber: { stroke: '#FCD34D', glow: 'rgba(252, 211, 77, 0.30)' },
  coral: { stroke: '#FDA4AF', glow: 'rgba(253, 164, 175, 0.30)' },
};

const PRESET_ANGLES = {
  1: [180],
  2: [180, 0],
  3: [210, 330, 90],
  4: [220, 320, 40, 140],
  6: [210, 270, 330, 30, 90, 150],
  8: [210, 250, 290, 330, 30, 70, 110, 150],
};

export function TableIllustration({ number = '1', seats = 4, round = true, ring = 'mint', width = 104, height = 90, style }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ringColors = RING_COLORS[ring] || RING_COLORS.mint;
  const count = Math.max(1, Math.floor(Number(seats) || 4));
  const chairAngles = PRESET_ANGLES[count] || Array.from({ length: count }, (_, i) => -90 + (360 / count) * i);
  const labelText = String(number ?? '');
  const fontSize = labelText.length > 4 ? 8.5 : labelText.length > 2 ? 10 : 11;

  const renderChair = (deg, idx) => {
    const rad = (deg * Math.PI) / 180;
    const rx = round ? 46 : 45;
    const ry = round ? 30 : 29;
    const cx = 70 + Math.cos(rad) * rx;
    const cy = 62 + Math.sin(rad) * ry;
    const isBack = Math.sin(rad) < 0;
    return (
      <G key={`${isBack ? 'b' : 'f'}-${idx}`} transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`} opacity={isBack ? 0.92 : 1}>
        <Line x1="-8" y1="8" x2="-8" y2="20" stroke="#3B261D" strokeWidth="2.4" strokeLinecap="round" />
        <Line x1="8" y1="8" x2="8" y2="20" stroke="#3B261D" strokeWidth="2.4" strokeLinecap="round" />
        <Ellipse cx="0" cy="6" rx="11" ry="6.5" fill="#6D48A8" stroke="#4C2D7A" strokeWidth="1" />
        <Path
          d={isBack ? 'M-10,3 Q-11,-12 0,-13 Q11,-12 10,3 Z' : 'M-9,5 Q-10,-8 0,-9 Q10,-8 9,5 Z'}
          fill={`url(#${uid}-chairGrad)`}
          stroke="#4C2D7A"
          strokeWidth="1"
        />
      </G>
    );
  };

  const backChairs = chairAngles.map((deg, idx) => (Math.sin((deg * Math.PI) / 180) < 0 ? renderChair(deg, idx) : null));
  const frontChairs = chairAngles.map((deg, idx) => (Math.sin((deg * Math.PI) / 180) >= 0 ? renderChair(deg, idx) : null));

  return (
    <View style={[{ width, height }, style]}>
      <Svg width={width} height={height} viewBox="0 0 140 120">
        <Defs>
          <LinearGradient id={`${uid}-woodTop`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#EAB377" />
            <Stop offset="55%" stopColor="#D49254" />
            <Stop offset="100%" stopColor="#B87339" />
          </LinearGradient>
          <LinearGradient id={`${uid}-woodEdge`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#B87339" />
            <Stop offset="100%" stopColor="#854D22" />
          </LinearGradient>
          <LinearGradient id={`${uid}-chairGrad`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#8B5CF6" />
            <Stop offset="100%" stopColor="#5B3596" />
          </LinearGradient>
        </Defs>

        <Ellipse cx="70" cy="86" rx="54" ry="26" fill={ringColors.glow} stroke={ringColors.stroke} strokeWidth="2.5" />

        {backChairs}

        <Rect x="65" y="60" width="10" height="24" rx="3" fill="#4A2E1F" />
        <Ellipse cx="70" cy="84" rx="18" ry="6.5" fill="#3A2317" />

        {round ? (
          <>
            <Ellipse cx="70" cy="56" rx="36" ry="21" fill={`url(#${uid}-woodEdge)`} />
            <Ellipse cx="70" cy="52" rx="36" ry="20" fill={`url(#${uid}-woodTop)`} stroke="#F6CDA0" strokeWidth="1" />
          </>
        ) : (
          <>
            <Path d="M32,53 L70,34 L108,53 L108,58 L70,77 L32,58 Z" fill={`url(#${uid}-woodEdge)`} />
            <Path d="M32,52 L70,33 L108,52 L70,71 Z" fill={`url(#${uid}-woodTop)`} stroke="#F6CDA0" strokeWidth="1" />
          </>
        )}

        <G transform="translate(70, 39)">
          <Ellipse cx="0" cy="6" rx="5.5" ry="3" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="0.8" />
          <Path d="M-4,5 L-3,0 L3,0 L4,5 Z" fill="#F8FAFC" />
          <Circle cx="-3" cy="-3" r="3.5" fill="#22C55E" />
          <Circle cx="3" cy="-3" r="3.5" fill="#16A34A" />
          <Circle cx="0" cy="-6" r="3.8" fill="#4ADE80" />
        </G>

        <G transform="translate(52, 45)">
          <Path d="M0 18 5 0h29l3 18Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.9" />
          <Path d="m34 0 6 15-3 3Z" fill="#E2E8F0" />
          <SvgText x="18" y="13" textAnchor="middle" fontSize={fontSize} fontWeight="900" fill="#1E1B4B">
            {labelText}
          </SvgText>
        </G>

        {frontChairs}
      </Svg>
    </View>
  );
}

export function HeroCornerArt({ width = 224, height = 96, style }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      <Svg width={width} height={height} viewBox="0 0 280 120">
        <Defs>
          <RadialGradient id={`${uid}-lampGlow`} cx="50%" cy="22%" r="60%">
            <Stop offset="0%" stopColor="#FDE68A" stopOpacity={0.8} />
            <Stop offset="100%" stopColor="#FDE68A" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={`${uid}-heroWood`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#EAB377" />
            <Stop offset="100%" stopColor="#C98245" />
          </LinearGradient>
          <LinearGradient id={`${uid}-heroChair`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#8B6EB8" />
            <Stop offset="100%" stopColor="#654994" />
          </LinearGradient>
        </Defs>
        <Circle cx="150" cy="36" r="56" fill={`url(#${uid}-lampGlow)`} />
        <Line x1="150" y1="0" x2="150" y2="22" stroke="#94A3B8" strokeWidth="1.8" />
        <Path d="M128,34 Q150,11 172,34 Z" fill="#D97706" />
        <Ellipse cx="150" cy="34" rx="22" ry="4.5" fill="#FEF3C7" />
        <Path d="M68,94 Q70,64 90,64 Q110,64 112,94 Z" fill={`url(#${uid}-heroChair)`} opacity={0.85} />
        <Path d="M192,94 Q194,64 214,64 Q234,64 236,94 Z" fill={`url(#${uid}-heroChair)`} opacity={0.85} />
        <Path d="M22,120 Q24,84 46,84 Q68,84 70,120 Z" fill={`url(#${uid}-heroChair)`} opacity={0.72} />
        <Ellipse cx="152" cy="108" rx="82" ry="20" fill="#B87339" opacity={0.92} />
        <Ellipse cx="152" cy="103" rx="82" ry="18" fill={`url(#${uid}-heroWood)`} />
        <G transform="translate(152, 88)">
          <Rect x="-6" y="4" width="12" height="10" rx="2.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.8" />
          <Circle cx="-4" cy="-1" r="4.5" fill="#22C55E" />
          <Circle cx="4" cy="-1" r="4.5" fill="#16A34A" />
          <Circle cx="0" cy="-5" r="5" fill="#4ADE80" />
        </G>
        <Rect x="128" y="96" width="4" height="6" rx="1" fill="#E2E8F0" />
        <Rect x="172" y="94" width="5" height="7" rx="1.5" fill="#F8FAFC" />
      </Svg>
    </View>
  );
}
