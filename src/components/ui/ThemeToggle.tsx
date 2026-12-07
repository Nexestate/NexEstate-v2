import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { cn } from '../../lib/utils';
import { Button } from './Button';

type ThemeToggleProps = {
  className?: string;
  size?: 'sm' | 'default';
};

export function ThemeToggle({ className, size = 'default' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'עבור למצב בהיר' : 'עבור למצב כהה';

  return (
    <Button
      type="button"
      variant="outline"
      size={size === 'sm' ? 'sm' : 'icon'}
      className={cn('border-border/80 bg-card/80', size === 'sm' && 'gap-2 px-3', className)}
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
    >
      {isDark ? <Sun className="h-4 w-4 shrink-0" aria-hidden /> : <Moon className="h-4 w-4 shrink-0" aria-hidden />}
      {size === 'sm' ? <span className="text-sm font-medium">{isDark ? 'בהיר' : 'כהה'}</span> : null}
    </Button>
  );
}