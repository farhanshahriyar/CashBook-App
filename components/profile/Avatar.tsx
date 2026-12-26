import React, { useState } from 'react';
import { Image, StyleSheet, type TextStyle, type StyleProp } from 'react-native';
import { Text } from '../ui/Typography';
import { useUser } from '../../contexts/UserContext';

/**
 * The user's picture when there is one, otherwise their initials. It fills its parent,
 * which decides the size, shape and background (the parent needs overflow: 'hidden').
 */
export function AvatarContent({ initials, textStyle }: { initials: string; textStyle: StyleProp<TextStyle> }) {
  const { photo } = useUser();
  const [failed, setFailed] = useState<string | null>(null);

  if (photo && failed !== photo) {
    return (
      <Image
        source={{ uri: photo }}
        style={styles.fill}
        resizeMode="cover"
        resizeMethod="resize" // decode at avatar size, not at the camera's full size
        onError={() => setFailed(photo)}
      />
    );
  }
  return <Text style={textStyle}>{initials}</Text>;
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%', borderRadius: 999 } });
