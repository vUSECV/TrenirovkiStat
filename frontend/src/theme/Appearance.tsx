import { Image } from 'expo-image';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ScrollViewProps } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type FlatListPropsWithLayout, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { defaultAppearance, readAppearance, removeWallpaper, saveAppearance, wallpaperFile, type Appearance, type AppearanceChange } from './appearanceRepository';
import { ThemeContext, themes, useTheme, withOpacity } from './theme';

const demoWallpaper = require('../../assets/images/gym-wallpaper.jpg') as number;

type Frame = { x: number; y: number; width: number; height: number };
type AppearanceContextValue = {
  appearance: Appearance;
  updateAppearance: (change: AppearanceChange) => Promise<void>;
  ready: boolean;
  busy: boolean;
  source: number | { uri: string } | null;
  onPhotoError: () => void;
};

const AppearanceContext = createContext<AppearanceContextValue>({
  appearance: defaultAppearance,
  updateAppearance: async () => undefined,
  ready: false,
  busy: false,
  source: demoWallpaper,
  onPhotoError: () => undefined,
});
const WallpaperFrameContext = createContext<Frame | null>(null);
type GlassScroll = { offset: SharedValue<number>; layoutVersion: number };
export const GlassScrollContext = createContext<GlassScroll | null>(null);
export const useAppearance = () => useContext(AppearanceContext);

export function AppearanceProvider({ children }: PropsWithChildren) {
  const currentAppearance = useRef(defaultAppearance);
  const pending = useRef(false);
  const [appearance, setAppearance] = useState(defaultAppearance);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [invalidPhoto, setInvalidPhoto] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void readAppearance().then((saved) => {
      if (!active) return;
      currentAppearance.current = saved;
      setAppearance(saved);
    }).catch(() => undefined).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);

  const updateAppearance = useCallback(async (change: AppearanceChange) => {
    if (!ready || pending.current) return;
    pending.current = true;
    setBusy(true);
    const previous = currentAppearance.current;
    let updated: Appearance | null = null;
    try {
      updated = await change(previous);
      if (!updated) return;
      await saveAppearance(updated);
      currentAppearance.current = updated;
      setAppearance(updated);
      if (previous.photo !== updated.photo) removeWallpaper(previous.photo);
    } catch (error) {
      if (updated?.photo && previous.photo !== updated.photo) removeWallpaper(updated.photo);
      throw error;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [ready]);

  const photo = appearance.background === 'photo' && appearance.photo !== invalidPhoto ? appearance.photo : null;
  const source = useMemo(() => {
    if (appearance.background === 'solid') return null;
    return photo ? { uri: wallpaperFile(photo).uri } : demoWallpaper;
  }, [appearance.background, photo]);
  const theme = themes[appearance.theme];
  const onPhotoError = useCallback(() => { if (photo) setInvalidPhoto(photo); }, [photo]);
  const context = useMemo(() => ({ appearance, updateAppearance, ready, busy, source, onPhotoError }),
    [appearance, updateAppearance, ready, busy, source, onPhotoError]);

  return <ThemeContext.Provider value={theme}>
    <AppearanceContext.Provider value={context}>{children}</AppearanceContext.Provider>
  </ThemeContext.Provider>;
}

export function WallpaperBackdrop({ children }: PropsWithChildren) {
  const { appearance, source, onPhotoError } = useAppearance();
  const { colors } = useTheme();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [frame, setFrame] = useState<Frame | null>(null);

  const onLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    anchor.current?.measureInWindow((x, y) => setFrame({ x, y, width: layout.width, height: layout.height }));
  }, []);

  return <WallpaperFrameContext.Provider value={frame}>
    <View ref={anchor} collapsable={false} onLayout={onLayout} style={[styles.root, { backgroundColor: colors.background }]}>
      {source !== null && <>
        <Image source={source} contentFit="cover" cachePolicy="memory" style={StyleSheet.absoluteFill} accessible={false} onError={onPhotoError} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withOpacity(colors.background, appearance.darkness / 100) }]} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs><LinearGradient id="wallpaperShade" x1="0" x2="0" y1="0" y2="1">
              <Stop offset="0" stopColor={colors.background} stopOpacity={0.49} />
              <Stop offset="0.34" stopColor={colors.background} stopOpacity={0.19} />
              <Stop offset="1" stopColor={colors.background} stopOpacity={0.76} />
            </LinearGradient></Defs>
            <Rect width="100%" height="100%" fill="url(#wallpaperShade)" />
          </Svg>
        </View>
      </>}
      {children}
    </View>
  </WallpaperFrameContext.Provider>;
}

export function useGlassScroll() {
  const offset = useSharedValue(0);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const previousSize = useRef({ width: 0, height: 0 });
  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => { offset.value = contentOffset.y; });
  const onLayoutChange = useCallback((width: number, height: number) => {
    if (previousSize.current.width !== width || previousSize.current.height !== height) {
      previousSize.current = { width, height };
      setLayoutVersion((version) => version + 1);
    }
  }, []);
  const context = useMemo(() => ({ offset, layoutVersion }), [offset, layoutVersion]);
  return { context, onScroll, onContentSizeChange: onLayoutChange };
}

export function GlassScrollView(props: Omit<ScrollViewProps, 'onScroll' | 'onContentSizeChange'>) {
  const scroll = useGlassScroll();
  return <GlassScrollContext.Provider value={scroll.context}>
    <Animated.ScrollView {...props} onScroll={scroll.onScroll} onContentSizeChange={scroll.onContentSizeChange} scrollEventThrottle={16} />
  </GlassScrollContext.Provider>;
}

export function GlassFlatList<Item>(props: Omit<FlatListPropsWithLayout<Item>, 'onScroll' | 'onContentSizeChange' | 'removeClippedSubviews'>) {
  const scroll = useGlassScroll();
  return <GlassScrollContext.Provider value={scroll.context}>
    <Animated.FlatList {...props} removeClippedSubviews={false}
      onScroll={scroll.onScroll} onContentSizeChange={scroll.onContentSizeChange} scrollEventThrottle={16} />
  </GlassScrollContext.Provider>;
}

export function GlassFill({ kind = 'button', strength = 0.63 }: { kind?: 'button' | 'panel'; strength?: number }) {
  const { appearance, source } = useAppearance();
  const frame = useContext(WallpaperFrameContext);
  const { colors } = useTheme();
  const scroll = useContext(GlassScrollContext);
  const offset = scroll?.offset;
  const blur = kind === 'panel' ? appearance.panelBlur : appearance.blur;
  const showPhoto = source !== null && blur > 0;
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [position, setPosition] = useState<{ x: number; y: number; scrollY: number } | null>(null);

  const locate = useCallback(() => {
    if (!frame || !showPhoto) return;
    anchor.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) setPosition({ x, y, scrollY: offset?.get() ?? 0 });
    });
  }, [frame, offset, showPhoto]);

  useEffect(() => {
    const request = requestAnimationFrame(locate);
    return () => cancelAnimationFrame(request);
  }, [locate, scroll?.layoutVersion]);

  const photoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (frame?.x ?? 0) - (position?.x ?? 0) },
      { translateY: (frame?.y ?? 0) - (position?.y ?? 0) + (offset?.value ?? 0) - (position?.scrollY ?? 0) },
    ],
  }));

  const opacity = source === null ? 1 : 1 - (1 - strength) * (1 - appearance.darkness / 100);

  return <View ref={anchor} collapsable={false} pointerEvents="none" onLayout={locate} style={StyleSheet.absoluteFill}>
    {source !== null && showPhoto && frame && position ? <Animated.View style={[styles.copy, { width: frame.width, height: frame.height }, photoStyle]}>
      <Image source={source} blurRadius={blur} contentFit="cover" cachePolicy="memory" accessible={false} style={StyleSheet.absoluteFill} />
    </Animated.View> : null}
    <View style={[StyleSheet.absoluteFill, { backgroundColor: withOpacity(colors.glassTint, opacity) }]} />
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  copy: { position: 'absolute', top: 0, left: 0 },
});
