import { cn } from '@/lib/utils';
import { View } from 'react-native';

// AspectRatio React Native Reusables : sur natif, le ratio est porté par le style
// (pas de primitive @rn-primitives — la box garde toujours width/height = ratio)
function AspectRatio({
  ratio = 1,
  className,
  style,
  ...props
}: React.ComponentProps<typeof View> & React.RefAttributes<View> & { ratio?: number }) {
  return <View className={cn(className)} style={[style, { aspectRatio: ratio }]} {...props} />;
}

export { AspectRatio };
