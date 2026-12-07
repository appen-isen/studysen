import {
  typography,
  type FontWeightName,
  type TypographyVariant,
} from '@/constants/tokens';
import { cn } from '@/lib/utils';
import { Slot } from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { Platform, Text as RNText, type Role } from 'react-native';

// Poids -> utilitaire NativeWind ; la famille MonaSans choisit le fichier correspondant
const WEIGHT_CLASS: Record<FontWeightName, string> = {
  regular: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
};

// Variantes du design system, générées depuis constants/tokens.ts (text-caption, text-body...)
const TYPOGRAPHY_CLASS = Object.fromEntries(
  Object.entries(typography.variants).map(([name, token]) => [
    name,
    `text-${name} ${WEIGHT_CLASS[token.fontWeight]}`,
  ])
) as Record<TypographyVariant, string>;

const textVariants = cva(
  cn(
    'font-sans',
    TYPOGRAPHY_CLASS.body,
    Platform.select({
      web: 'select-text',
    })
  ),
  {
    variants: {
      variant: {
        // Variantes React Native Reusables d'origine (conservées pour compatibilité)
        default: TYPOGRAPHY_CLASS.body,
        h1: cn(
          'text-center text-4xl font-extrabold tracking-tight',
          Platform.select({ web: 'scroll-m-20 text-balance' })
        ),
        h2: cn(
          'border-border border-b pb-2 text-3xl font-semibold tracking-tight',
          Platform.select({ web: 'scroll-m-20 first:mt-0' })
        ),
        h3: cn('text-2xl font-semibold tracking-tight', Platform.select({ web: 'scroll-m-20' })),
        h4: cn('text-xl font-semibold tracking-tight', Platform.select({ web: 'scroll-m-20' })),
        p: 'mt-3 leading-7 sm:mt-6',
        blockquote: 'mt-4 border-l-2 pl-3 italic sm:mt-6 sm:pl-6',
        code: cn(
          'bg-muted relative rounded px-[0.3rem] py-[0.2rem] font-mono text-sm font-semibold'
        ),
        lead: 'text-muted-foreground text-xl',
        large: 'text-lg font-semibold',
        muted: 'text-muted-foreground text-sm',
        // Échelle typographique Studysen (remplace aussi l'ancien "small")
        ...TYPOGRAPHY_CLASS,
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

type TextVariantProps = VariantProps<typeof textVariants>;

type TextVariant = NonNullable<TextVariantProps['variant']>;

// Tons sémantiques : couleurs du thème actif via les variables CSS (global.css)
const TONE_CLASS = {
  default: 'text-foreground',
  muted: 'text-muted-foreground',
  primary: 'text-primary',
  // Texte posé sur un fond `primary` (bouton plein)
  onPrimary: 'text-primary-foreground',
  destructive: 'text-destructive',
  success: 'text-success',
  warning: 'text-warning',
  info: 'text-info',
  inherit: '',
} as const;

type TextTone = keyof typeof TONE_CLASS;

const ROLE: Partial<Record<TextVariant, Role>> = {
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  title: 'heading',
  heading: 'heading',
  display: 'heading',
  hero: 'heading',
  blockquote: Platform.select({ web: 'blockquote' as Role }),
  code: Platform.select({ web: 'code' as Role }),
};

const ARIA_LEVEL: Partial<Record<TextVariant, string>> = {
  h1: '1',
  h2: '2',
  h3: '3',
  h4: '4',
};

const TextClassContext = React.createContext<string | undefined>(undefined);

// Ordre de priorité : ton par défaut < variante < couleur héritée (bouton, badge...) < ton explicite < className
function textClassName({
  variant = 'default',
  tone = 'default',
  inheritedClassName,
  className,
}: {
  variant?: TextVariant | null;
  tone?: TextTone;
  inheritedClassName?: string;
  className?: string;
}) {
  return cn(
    tone === 'default' && TONE_CLASS.default,
    textVariants({ variant }),
    inheritedClassName,
    tone !== 'default' && TONE_CLASS[tone],
    className
  );
}

function Text({
  className,
  asChild = false,
  variant = 'default',
  tone = 'default',
  ...props
}: React.ComponentProps<typeof RNText> &
  React.RefAttributes<typeof RNText> &
  TextVariantProps & {
    asChild?: boolean;
    tone?: TextTone;
  }) {
  const textClass = React.useContext(TextClassContext);
  const Component = asChild ? Slot : RNText;
  return (
    <Component
      className={textClassName({ variant, tone, inheritedClassName: textClass, className })}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      {...props}
    />
  );
}

export { Text, TextClassContext, textClassName };
export type { TextTone, TextVariant };
