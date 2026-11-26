import React, { useMemo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { publishedLogoPaths } from '../data/furRenderer';

export default function PublishedLogo({ mask, color, size }: { mask: string; color: string; size: number }) {
  const paths = useMemo(() => publishedLogoPaths(mask), [mask]);
  return (
    <Svg width={size * 1.5} height={size * 1.5} viewBox="0 0 96 96">
      {paths.map((path, level) => path ? (
        <Path key={level} d={path} fill={color} fillOpacity={level / 15} />
      ) : null)}
    </Svg>
  );
}
