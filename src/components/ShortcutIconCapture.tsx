import React from 'react';
import { findNodeHandle } from 'react-native';
import ViewShot, { captureRef, type ViewShotRef } from 'react-native-view-shot';
import type { AppId } from '../types/data';
import type { WidgetIconShape } from '../types/shortcut';
import type { ThemeDefinition } from '../types/data';
import IconCanvas from './IconCanvas';
import { canRenderTexturedIcon, getTexturedIconBase64, needsLayerImageLoad } from '../data/furIcons';

interface ShortcutIconCaptureProps {
  appId?: AppId;
  theme: ThemeDefinition;
  shape?: 'round' | 'square' | WidgetIconShape;
  onCaptureReady: (appId: AppId, capture: () => Promise<string>) => void;
}

export default function ShortcutIconCapture({
  appId,
  theme,
  shape,
  onCaptureReady,
}: ShortcutIconCaptureProps) {
  const tileShape = shape === 'circle' || shape === 'roundedDiamond' ? 'widget' : shape;
  const keyboardShape = shape === 'round' ? 'circle' : shape;
  const usesTexturedIcon = Boolean(appId && canRenderTexturedIcon(appId, theme));
  const waitForLayers = Boolean(appId && needsLayerImageLoad(appId, theme));
  const [loadedLayers, setLoadedLayers] = React.useState<{
    appId: typeof appId;
    theme: ThemeDefinition;
    shape: typeof shape;
    error?: Error;
  }>();
  const layersReady = loadedLayers?.appId === appId && loadedLayers?.theme === theme && loadedLayers?.shape === shape
    ? loadedLayers
    : undefined;
  const viewRef = React.useRef<ViewShotRef>(null);
  React.useEffect(() => {
    if (!appId) return;



    if (waitForLayers && !layersReady) return;
    onCaptureReady(appId, () => {
      if (waitForLayers && layersReady?.error) return Promise.reject(layersReady.error);
      if (usesTexturedIcon) {
        const image = getTexturedIconBase64(appId, theme, tileShape, true);
        return image ? Promise.resolve(image) : Promise.reject(new Error('Textured icon unavailable'));
      }
      if (!viewRef.current) return Promise.reject(new Error('Icon view is not ready'));
      const viewHandle = findNodeHandle(viewRef.current);
      if (!viewHandle) return Promise.reject(new Error('Icon view is not attached to the native tree'));
      return captureRef(viewHandle, { format: 'png', result: 'base64', width: 1024, height: 1024 });
    });
  }, [appId, theme, tileShape, onCaptureReady, usesTexturedIcon, waitForLayers, layersReady]);

  if (!appId || usesTexturedIcon) return null;

  return (
    <ViewShot
      ref={viewRef}
      style={styles.capture}
    >
      <IconCanvas appId={appId} theme={theme} size={1024} isCapture={true} shape={tileShape} keyboardShape={keyboardShape} onLayersReady={error => setLoadedLayers({ appId, theme, shape, error })} />
    </ViewShot>
  );
}

const styles = {
  capture: { position: 'absolute' as const, left: -600, top: 0, width: 1024, height: 1024 },
};
