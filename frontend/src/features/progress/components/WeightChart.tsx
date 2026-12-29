import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { weightLabel, type WeightPoint } from '@/features/progress/statistics';
import { useTheme, useThemeStyles, type AppTheme } from '@/theme/theme';

const repColor = '#FFB6DE';
const top = 14;
const bottom = 121;
const chartHeight = 151;

function plotY(value: number, min: number, max: number) {
  return min === max ? (top + bottom) / 2 : bottom - (value - min) / (max - min) * (bottom - top);
}

function dateLabel(date: Date) {
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export default function WeightChart({ points }: { points: WeightPoint[] }) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const [width, setWidth] = useState(320);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;

  const weights = points.map(({ weight }) => weight);
  const reps = points.map((point) => point.reps);
  const minWeight = Math.min(...weights);
  const maxWeight = Math.max(...weights);
  const minReps = Math.min(...reps);
  const maxReps = Math.max(...reps);
  const weightTicks = minWeight === maxWeight ? [minWeight] : [maxWeight, minWeight + (maxWeight - minWeight) / 2, minWeight];
  const repTicks = [...new Set([maxReps, Math.floor((minReps + maxReps) / 2), minReps])];
  const weightScale = weightTicks.map((weight) => ({
    y: plotY(weight, minWeight, maxWeight),
    label: weight >= 1_000_000 ? weight.toExponential(1).replace('.', ',') : weightLabel(weight),
  }));

  const left = Math.max(32, ...weightScale.map(({ label }) => 8 + label.length * 7));
  const right = width - 34;
  const startDay = first.date.getDate();
  const span = last.date.getDate() - startDay;
  const dots = points.map((point) => ({
    ...point,
    day: point.date.getDate(),
    x: span === 0 ? (left + right) / 2 : left + (point.date.getDate() - startDay) / span * (right - left),
    weightY: plotY(point.weight, minWeight, maxWeight),
    repsY: plotY(point.reps, minReps, maxReps),
  }));
  const firstDot = dots[0]!;
  const lastDot = dots.at(-1)!;
  const active = dots.find(({ day }) => day === selectedDay) ?? lastDot;
  const line = (axis: 'weightY' | 'repsY') => dots.map((dot, index) => `${index === 0 ? 'M' : 'L'}${dot.x} ${dot[axis]}`).join(' ');
  const weightPath = line('weightY');
  const middleDot = dots.find(({ x }) => x > left + 62 && x < right - 62);
  const dates = dots.length === 1 ? [firstDot] : middleDot ? [firstDot, middleDot, lastDot] : [firstDot, lastDot];

  return <View style={styles.chart} onLayout={({ nativeEvent }) => setWidth(Math.max(180, Math.floor(nativeEvent.layout.width)))}>
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <Svg width={21} height={12} viewBox="0 0 21 12" accessible={false}>
          <Line x1={1} x2={20} y1={6} y2={6} stroke={colors.primary} strokeWidth={2.6} strokeLinecap="round" />
        </Svg>
        <Text style={styles.muted}>Вес, кг</Text>
      </View>
      <View style={styles.legendItem}>
        <Svg width={21} height={12} viewBox="0 0 21 12" accessible={false}>
          <Line x1={1} x2={20} y1={6} y2={6} stroke={repColor} strokeWidth={2} strokeDasharray="4 3" />
        </Svg>
        <Text style={styles.muted}>Повторы</Text>
      </View>
    </View>
    <Svg width="100%" height={chartHeight} viewBox={`0 0 ${width} ${chartHeight}`} accessibilityLabel="График рабочего веса и повторов">
      {weightScale.map(({ y }) => <Line key={y} x1={left} x2={right} y1={y} y2={y} stroke={colors.glassBorder} strokeWidth={1} strokeDasharray="3 5" />)}
      {dots.length > 1 && <>
        <Path d={`${weightPath} L${lastDot.x} ${bottom} L${firstDot.x} ${bottom} Z`} fill={colors.primary} fillOpacity={0.09} />
        <Line x1={active.x} x2={active.x} y1={top} y2={bottom} stroke={colors.glassBorder} strokeWidth={1} />
        <Path d={weightPath} fill="none" stroke={colors.primary} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={line('repsY')} fill="none" stroke={repColor} strokeWidth={1.8} strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {dots.map((dot) => <Circle key={dot.day} cx={dot.x} cy={dot.weightY} r={dot === active ? 5 : 3.5}
        fill={colors.primary} stroke={colors.surface} strokeWidth={1} />)}
      {dots.map((dot) => <Rect key={dot.day} x={dot.x - 2.6} y={dot.repsY - 2.6} width={5.2} height={5.2}
        rx={0.8} fill={repColor} stroke={colors.surface} strokeWidth={0.8} />)}
      {weightScale.map(({ y, label }) => <SvgText key={y} x={left - 7} y={y + 4}
        fill={colors.primary} fontSize={11} textAnchor="end">{label}</SvgText>)}
      {repTicks.map((value) => <SvgText key={value} x={right + 7} y={plotY(value, minReps, maxReps) + 4}
        fill={repColor} fontSize={11}>{value}</SvgText>)}
      {dates.map((dot) => <SvgText key={dot.day} x={dot.x} y={143} fill={colors.textSecondary} fontSize={11}
        textAnchor={dates.length === 1 ? 'middle' : dot === firstDot ? 'start' : dot === lastDot ? 'end' : 'middle'}>
        {dateLabel(dot.date)}
      </SvgText>)}
      {dots.length > 1 && dots.map((dot, index) => {
        const previous = dots[index - 1];
        const next = dots[index + 1];
        const hitLeft = previous ? (previous.x + dot.x) / 2 : left - 8;
        const hitRight = next ? (next.x + dot.x) / 2 : right + 8;
        return <Rect key={dot.day} x={hitLeft} y={0} width={hitRight - hitLeft} height={chartHeight}
          fill="transparent" accessible accessibilityLabel={`${dateLabel(dot.date)}, ${weightLabel(dot.weight)} кг, ${dot.reps} повт.`}
          onPress={() => setSelectedDay(dot.day)} />;
      })}
    </Svg>
    <View style={styles.detail} accessibilityLiveRegion="polite">
      <Text style={styles.muted}>{dateLabel(active.date)}</Text>
      <Text style={styles.value}>{weightLabel(active.weight)} кг × {active.reps} повт.</Text>
    </View>
  </View>;
}

const createStyles = ({ colors }: AppTheme) => StyleSheet.create({
  chart: { gap: 5 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  muted: { color: colors.textSecondary, fontSize: 12 },
  detail: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  value: { color: colors.text, fontSize: 13, fontWeight: '600' },
});
