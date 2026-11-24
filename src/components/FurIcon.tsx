import React, { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { getFurIconBase64 } from '../data/furIcons';
import type { AppId, ThemeDefinition } from '../types/data';

interface FurIconProps {
  appId: AppId;
  theme: ThemeDefinition;
  size: number;
  shape?: 'round' | 'square' | 'widget';
}

export default function FurIcon({ appId, theme, size, shape }: FurIconProps) {
  const [image, setImage] = useState('');
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const icon = getFurIconBase64(appId, theme, shape);
      setImage(icon ? `data:image/png;base64,${icon}` : '');
    });
    return () => cancelAnimationFrame(frame);
  }, [appId, theme, shape]);

  return image ? <Image source={{ uri: image }} style={{ width: size, height: size }} /> : null;
}
