import { cn } from '@/lib/utils';
import * as SwitchPrimitives from '@rn-primitives/switch';
import { Platform } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

const AnimatedThumb = Animated.createAnimatedComponent(SwitchPrimitives.Thumb);

// translate-x-3.5 = 0.875rem = 14px
const THUMB_TRANSLATE_X = 14;

function Switch({
  className,
  checked,
  ...props
}: React.ComponentProps<typeof SwitchPrimitives.Root>) {
  // Le glissement du thumb est animé par Reanimated et non par la classe
  // "transition-transform" : celle-ci passe par des shared values lues
  // pendant le render, ce qui déclenche l'avertissement strict-mode
  const thumbStyle = useAnimatedStyle(
    () => ({
      transform: [
        { translateX: withTiming(checked ? THUMB_TRANSLATE_X : 0, { duration: 150 }) }
      ]
    }),
    [checked]
  );

  return (
    <SwitchPrimitives.Root
      className={cn(
        'flex h-[1.15rem] w-8 shrink-0 flex-row items-center rounded-full border border-transparent',
        Platform.select({
          web: 'focus-visible:border-ring focus-visible:ring-ring/50 peer inline-flex outline-none transition-all focus-visible:ring-[3px] disabled:cursor-not-allowed',
        }),
        // Rail décoché en sombre : gris neutre, pas le gris bleuté translucide de --input
        checked ? 'bg-primary' : 'bg-input dark:bg-foreground/20',
        props.disabled && 'opacity-50',
        className
      )}
      checked={checked}
      {...props}>
      <AnimatedThumb
        className={cn(
          'bg-background size-4 rounded-full',
          Platform.select({
            web: 'pointer-events-none block ring-0 transition-transform',
          }),
          checked ? 'dark:bg-primary-foreground' : 'dark:bg-foreground',
          Platform.select({ web: checked ? 'translate-x-3.5' : 'translate-x-0' })
        )}
        style={Platform.OS === 'web' ? undefined : thumbStyle}
      />
    </SwitchPrimitives.Root>
  );
}

export { Switch };
