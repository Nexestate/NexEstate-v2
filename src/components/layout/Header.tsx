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
  showRentVatToggle?: boolean;
  className?: string;
}

export function Header({
  onMenuClick,
  notificationsPath = '/broker/notifications',
  showRentVatToggle = false,
  className,
}: HeaderProps) {
  const { user } = useAuth();
  const { meta } = usePageHeaderMeta();
  const firstName = user?.full_name?.split(' ')[0] ?? 'משתמש';
  const unread = useUnreadNotifications(user?.id);
  const pageTitle = meta.title;
  const pageSubtitle = meta.subtitle;

  return (
    <header className={cn('flex min-w-0 items-center justify-between gap-3 sm:gap-4', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {onMenuClick && (
          <Button variant="outline" size="icon" className="lg:hidden" onClick={onMenuClick} aria-label="תפריט">
            <Menu className="h-5 w-5" />
          </Button>
        )}
        <div className="min-w-0">
          {pageTitle ? (
            <>
              <h1 className="text-page-title truncate text-foreground">{pageTitle}</h1>
              {pageSubtitle ? (
                <p className="text-meta mt-0.5 max-w-xl truncate">{pageSubtitle}</p>
              ) : null}
            </>
          ) : (
            <h1 className="text-section-title text-foreground">שלום, {firstName}</h1>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ThemeToggle />
        {showRentVatToggle && <RentDisplayToggle />}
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
