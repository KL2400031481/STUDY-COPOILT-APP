// Animated SVG progress ring used for Life / Study / Focus scores.

import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import { colors, fonts } from "@/src/theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface Props {
  value: number; // 0 - 100
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
  sublabel?: string;
  testID?: string;
}

export default function ScoreRing({
  value,
  size = 120,
  stroke = 12,
  color = "#34C759",
  label,
  sublabel,
  testID,
}: Props) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(clamped / 100, { duration: 900 });
  }, [clamped, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  return (
    <View style={[styles.wrap, { width: size, height: size }]} testID={testID}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.border}
          strokeWidth={stroke}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[styles.center, { pointerEvents: "none" }]}>
        <Text style={styles.value}>{Math.round(clamped)}</Text>
        {label ? <Text style={styles.label}>{label}</Text> : null}
        {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  center: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  value: { fontFamily: fonts.headingBold, fontSize: 28, color: colors.text },
  label: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.textSecondary, letterSpacing: 1.2, textTransform: "uppercase" },
  sublabel: { fontFamily: fonts.body, fontSize: 11, color: colors.textTertiary, marginTop: 2 },
});
