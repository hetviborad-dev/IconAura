

import React from 'react';
import { findNodeHandle } from 'react-native';
import ViewShot, { captureRef, type ViewShotRef } from 'react-native-view-shot';
import type { AppId } from '../types/data';
import type { ThemeDefinition } from '../types/data';
import IconCanvas from './IconCanvas';
import { canRenderTexturedIcon, getTexturedIconBase64, needsLayerImageLoad } from '../data/furIcons';

interface DynamicIconRendererProps {
  appId: AppId;
  theme: ThemeDefinition;
  onReady: (capture: () => Promise<string>) => void;
}

export default function DynamicIconRenderer({
  appId,
  theme,
  onReady,
}: DynamicIconRendererProps) {
  const usesTexturedIcon = Boolean(appId && canRenderTexturedIcon(appId, theme));
  const waitForLayers = Boolean(appId && needsLayerImageLoad(appId, theme));
  const [loadedLayers, setLoadedLayers] = React.useState<{
    appId: typeof appId;
    theme: ThemeDefinition;
    error?: Error;
  }>();
  const layersReady = loadedLayers?.appId === appId && loadedLayers?.theme === theme
    ? loadedLayers
    : undefined;
  const viewRef = React.useRef<ViewShotRef>(null);

  React.useEffect(() => {
    if (waitForLayers && !layersReady) return;
    onReady(() => {
      if (waitForLayers && layersReady?.error) return Promise.reject(layersReady.error);
      if (usesTexturedIcon) {
        const image = getTexturedIconBase64(appId, theme, 'round', true);
        return image ? Promise.resolve(image) : Promise.reject(new Error('Textured icon unavailable'));
      }
      if (!viewRef.current) return Promise.reject(new Error('Icon view not ready'));
      const viewHandle = findNodeHandle(viewRef.current);
      if (!viewHandle) return Promise.reject(new Error('Icon view not attached'));
      return captureRef(viewHandle, {
        format: 'png',
        result: 'base64',
        width: 1024,
        height: 1024,
      });
    });
  }, [appId, theme, onReady, usesTexturedIcon, waitForLayers, layersReady]);

  if (usesTexturedIcon) return null;

  return (
    <ViewShot ref={viewRef} style={styles.capture}>
      <IconCanvas
        appId={appId}
        theme={theme}
        size={1024}
        isCapture={waitForLayers}
        onLayersReady={error => setLoadedLayers({ appId, theme, error })}
      />
    </ViewShot>
  );
}

const styles = {
  capture: { position: 'absolute' as const, left: -2000, top: 0, width: 1024, height: 1024 },
};
