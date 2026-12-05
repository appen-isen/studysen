import { cn } from '@/lib/utils';
import { useEffect } from 'react';
import { Animated, useAnimatedValue, View } from 'react-native';

// La pulsation est faite avec l'Animated natif plutôt que la classe
// "animate-pulse" : celle-ci passe par des shared values Reanimated écrites
// pendant le render, ce qui déclenche l'avertissement strict-mode
function Skeleton({
  className,
  style,
  ...props
}: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  const opacity = useAnimatedValue(1);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: 1000,
          useNativeDriver: true
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true
        })
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View
      className={cn('bg-accent rounded-md', className)}
      style={[style, { opacity }]}
      {...props}
    />
  );
}

export { Skeleton };
