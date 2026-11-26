import React, { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { getTexturedIconBase64 } from '../data/furIcons';
import type { AppId, ThemeDefinition } from '../types/data';

interface FurIconProps {
  appId: AppId;
  theme: ThemeDefinition;
  size: number;
  publishedMask?: string;
  shape?: 'round' | 'square' | 'widget';
}

export default function FurIcon({ appId, theme, size, shape, publishedMask }: FurIconProps) {
  const [image, setImage] = useState('');
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const icon = getTexturedIconBase64(appId, theme, shape);
      setImage(icon ? `data:image/png;base64,${icon}` : '');
    });
    return () => cancelAnimationFrame(frame);
  }, [appId, theme, shape, publishedMask]);

  return image ? <Image source={{ uri: image }} style={{ width: size, height: size }} /> : null;
}
