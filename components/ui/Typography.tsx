import React from 'react';
import {
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  type TextProps,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import { FONT_WEIGHT_MAPS } from '../../contexts/FontContext';
import { COLORS, isDark } from '../../lib/constants';

/**
 * App-wide typography.
 *
 * React Native 0.81's Text is a plain function component, so the old trick of patching
 * `Text.render` no longer did anything and most screens fell back to the phone's
 * default font. Every screen now imports Text/TextInput from here instead of from
 * 'react-native'; these pick the right Inter file for each weight (Inter-Bold for 700,
 * and so on), so the whole app uses one clean font.
 */
let weightMap: Record<string, string> = FONT_WEIGHT_MAPS.Inter;

/** Switch the font family used by every Text (called by the root layout). */
export function setAppFontWeightMap(map: Record<string, string>) {
  weightMap = map;
}

function withFont(style: TextProps['style']): TextProps['style'] {
  const flat = (StyleSheet.flatten(style) || {}) as TextStyle;
  // Text with no colour of its own uses the theme's text colour, so nothing falls back
  // to Android's default black on a dark screen. An explicit colour still wins.
  const base = { color: COLORS.text };
  if (flat.fontFamily) return [base, style]; // an explicit family wins (e.g. font previews)
  const weight = String(flat.fontWeight ?? '400');
  const family = weightMap[weight] || weightMap['400'];
  // The weight is carried by the font file itself; also asking Android for bold
  // would thicken it a second time.
  return [base, style, { fontFamily: family, fontWeight: 'normal' }];
}

export function Text({ style, ...rest }: TextProps & { ref?: React.Ref<RNText> }) {
  return <RNText {...rest} style={withFont(style)} />;
}

export function TextInput({ style, ...rest }: TextInputProps & { ref?: React.Ref<RNTextInput> }) {
  return (
    <RNTextInput
      placeholderTextColor={COLORS.muted}
      keyboardAppearance={isDark() ? 'dark' : 'light'}
      {...rest}
      style={withFont(style) as TextInputProps['style']}
    />
  );
}
