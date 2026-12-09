import { Bell, Menu } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { usePageHeaderMeta } from '../../contexts/PageHeaderContext';
import { useUnreadNotifications } from '../../hooks/useUnreadNotifications';
import { cn } from '../../lib/utils';
import { RentDisplayToggle } from '../ui/RentDisplayToggle';
import { ThemeToggle } from '../ui/ThemeToggle';
import { Button } from '../ui/Button';

interface HeaderProps {
  onMenuClick?: () => void;
  notificationsPath?: string;
  className?: string;
}

export function Header({
  onMenuClick,
  notificationsPath = '/broker/notifications',
  className,
}: HeaderProps) {
  const { user } = useAuth();
  const { meta } = usePageHeaderMeta();
  const firstName = user?.full_name?.split(' ')[0] ?? 'משתמש';
  const unread = useUnreadNotifications(user?.id);
  const pageTitle = meta.title;
  const pageSubtitle = meta.subtitle;

  return (
    <header
      className={cn(
        'flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4',
        className,
      )}
    >
      <div className="flex min-w-0 w-full items-start gap-3">
        {onMenuClick && (
          <Button
            variant="outline"
            size="icon"
            className="mt-0.5 shrink-0 lg:hidden"
            onClick={onMenuClick}
            aria-label="תפריט"
          >
            <Menu className="h-5 w-5" />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          {pageTitle ? (
            <>
              <h1 className="text-page-title whitespace-normal break-words leading-snug text-foreground">
                {pageTitle}
              </h1>
              {pageSubtitle ? (
                <p className="text-meta mt-1 whitespace-normal break-words text-muted-foreground">
                  {pageSubtitle}
                </p>
              ) : null}
            </>
          ) : (
            <h1 className="text-section-title text-foreground">שלום, {firstName}</h1>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-stretch sm:self-center">
        <ThemeToggle />
        {meta.showRentVat ? <RentDisplayToggle className="max-sm:py-1.5 max-sm:text-[11px]" /> : null}
        <Link to={notificationsPath} aria-label={unread > 0 ? `${unread} התראות שלא נקראו` : 'התראות'}>
          <Button
            variant="outline"
            size="icon"
            className={cn('relative border-border/80 bg-card/80', unread > 0 && 'border-destructive/40')}
          >
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute -top-1 -start-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] font-bold text-white ring-2 ring-workspace">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </Button>
        </Link>
      </div>
    </header>
  );
}