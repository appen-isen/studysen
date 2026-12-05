import { cn } from '@/lib/utils';
import * as React from 'react';
import { Platform, TextInput, View } from 'react-native';

function Input({
  className,
  size = 'default',
  leading,
  trailing,
  ...props
}: React.ComponentProps<typeof TextInput> & {
    // lg : 48 pt, cible tactile confortable sur téléphone
    size?: 'default' | 'lg';
    // Icône décorative à gauche du texte (ex. : utilisateur, cadenas)
    leading?: React.ReactNode;
    // Action à droite du texte (ex. : afficher le mot de passe)
    trailing?: React.ReactNode;
  }) {
  const input = (
    <TextInput
      className={cn(
        'border-input bg-background text-foreground flex h-10 w-full min-w-0 flex-row items-center rounded-md border px-3 py-1 font-sans text-base leading-5 sm:h-9',
        size === 'lg' && 'h-12 rounded-lg px-4 sm:h-12',
        leading ? 'pl-12' : undefined,
        trailing ? 'pr-12' : undefined,
        props.editable === false &&
        cn(
          'opacity-50',
          Platform.select({ web: 'disabled:pointer-events-none disabled:cursor-not-allowed' })
        ),
        Platform.select({
          web: cn(
            'placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground outline-none transition-[color,box-shadow] md:text-sm',
            'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
            'aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive'
          ),
          native: 'placeholder:text-muted-foreground',
        }),
        className
      )}
      {...props}
    />
  );

  if (!leading && !trailing) return input;

  return (
    <View className="relative w-full justify-center">
      {input}
      {leading && (
        <View className="pointer-events-none absolute left-4" aria-hidden>
          {leading}
        </View>
      )}
      {trailing && <View className="absolute right-1">{trailing}</View>}
    </View>
  );
}

export { Input };
