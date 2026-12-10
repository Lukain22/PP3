import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  IconButton,
  Tooltip,
  Box,
  Container,
  Breadcrumbs,
  Link
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import NotificationBell from './NotificationBell';
import UserProfileMenu from './UserProfileMenu';
import { isAdmin, getHomePath, getRole, can } from '../../lib/auth';
import { getTicketsPath } from '../../lib/ticketViews';
import { useTheme } from '@mui/material/styles';
import { usePreferences } from '../PreferencesProvider';

type Crumb = { label: string; to?: string };

interface SupportShellProps {
  children: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  breadcrumbs?: Crumb[];
  backTo?: string;
  headerAction?: ReactNode;
  headerActionInline?: boolean;
  headerSingleRow?: boolean;
  headerActionGrow?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | false;
  compact?: boolean;
  compactTitle?: boolean;
  matchList?: boolean;
}

export default function SupportShell({
  children,
  title,
  subtitle,
  breadcrumbs,
  backTo,
  headerAction,
  headerActionInline = false,
  headerSingleRow = false,
  headerActionGrow = false,
  maxWidth = false,
  compact = false,
  compactTitle = false,
  matchList = false
}: SupportShellProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const theme = useTheme();
  const { t } = usePreferences();
  const canCreateTicket = can('tickets.create');
  const homeActive = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const ticketsActive = pathname.startsWith('/tickets');
  const activeMark = theme.palette.mode === 'dark' ? '#fff' : theme.palette.text.primary;
  const logoSrc =
    theme.palette.mode === 'dark' ? '/logo-ticketcito-dark.png' : '/logo-ticketcito-light.png';

  const navItemSx = (active: boolean) => ({
    flexShrink: 0,
    alignSelf: 'stretch',
    borderRadius: 0,
    fontWeight: 500,
    borderBottom: '2px solid',
    borderBottomColor: active ? activeMark : 'transparent',
    '&:hover': { bgcolor: 'transparent' }
  });

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: 'background.default',
        ...(compact && {
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        })
      }}
    >
      <AppBar
        position="static"
        elevation={0}
        sx={{
          bgcolor: 'background.paper',
          color: 'text.primary',
          borderBottom: '1px solid',
          borderColor: 'divider'
        }}
      >
        <Toolbar sx={{ gap: 1.5, minHeight: { xs: 56, sm: 64 } }}>
          <Box
            component="img"
            alt="TicketcITo"
            src={logoSrc}
            sx={{
              height: { xs: 30, sm: 38 },
              width: 'auto',
              objectFit: 'contain',
              cursor: 'pointer',
              flexShrink: 0
            }}
            onClick={() => navigate(isAdmin() ? '/dashboard' : getHomePath())}
          />

          <Button
            size="small"
            variant="text"
            onClick={() => navigate('/dashboard')}
            sx={{ ...navItemSx(homeActive), ml: { xs: 0, sm: -0.5 } }}
          >
            {t('nav.home')}
          </Button>

          <Button
            size="small"
            variant="text"
            onClick={() => navigate(getTicketsPath(getRole()))}
            sx={navItemSx(ticketsActive)}
          >
            {t('nav.tickets')}
          </Button>

          <Box sx={{ flexGrow: 1 }} />

          {can('admin.access') && (
            <Tooltip title={t('nav.admin')}>
              <IconButton
                onClick={() => navigate('/admin')}
                size="small"
                color="primary"
                sx={{ flexShrink: 0 }}
              >
                <AdminPanelSettingsIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          {!can('admin.access') &&
            ['kb.create', 'kb.edit', 'kb.delete', 'kb.publish', 'kb.approve'].some((code) => can(code)) && (
              <Tooltip title={t('nav.solutions')}>
                <IconButton
                  onClick={() => navigate('/admin/solutions')}
                  size="small"
                  color="primary"
                  sx={{ flexShrink: 0 }}
                >
                  <MenuBookIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

          <NotificationBell />

          {canCreateTicket && (
            <Button
              size="small"
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => navigate('/create-ticket')}
              sx={{ flexShrink: 0, display: { xs: 'none', sm: 'inline-flex' } }}
            >
              {t('nav.newTicket')}
            </Button>
          )}
          {canCreateTicket && (
            <Tooltip title={t('nav.newTicket')}>
              <IconButton
                color="primary"
                size="small"
                onClick={() => navigate('/create-ticket')}
                sx={{
                  display: { xs: 'inline-flex', sm: 'none' },
                  bgcolor: 'primary.main',
                  color: '#fff',
                  '&:hover': { bgcolor: 'primary.dark' }
                }}
              >
                <AddIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          <UserProfileMenu />
        </Toolbar>
      </AppBar>

      <Container
        maxWidth={maxWidth}
        disableGutters={maxWidth === false}
        sx={{
          py: compact || matchList ? 1.25 : 3,
          ...(compactTitle && !compact && !matchList ? { pt: 1.25 } : {}),
          px:
            maxWidth === false
              ? compact || matchList
                ? { xs: 1.5, sm: 2 }
                : { xs: 2, sm: 3, md: 4, xl: 5 }
              : undefined,
          width: '100%',
          ...(compact && {
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column'
          })
        }}
      >
        {breadcrumbs && breadcrumbs.length > 0 && (
          <Breadcrumbs sx={{ mb: 1.5 }}>
            {breadcrumbs.map((crumb, i) =>
              crumb.to ? (
                <Link
                  key={i}
                  component="button"
                  underline="hover"
                  color="inherit"
                  onClick={() => navigate(crumb.to!)}
                  sx={{ cursor: 'pointer', border: 0, bgcolor: 'transparent', font: 'inherit' }}
                >
                  {crumb.label}
                </Link>
              ) : (
                <Typography key={i} color="text.primary" variant="body2">
                  {crumb.label}
                </Typography>
              )
            )}
          </Breadcrumbs>
        )}

        <Box
          sx={{
            mb: compact || compactTitle ? 1 : 2.5,
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            flexShrink: 0
          }}
        >
          {backTo && (
            <Tooltip title={t('nav.back')}>
              <IconButton
                onClick={() => navigate(backTo)}
                aria-label={t('nav.back')}
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 1,
                  width: 40,
                  height: 40,
                  flexShrink: 0,
                  mt: 0.25
                }}
              >
                <ArrowBackIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: headerActionInline ? 'flex-start' : 'space-between',
                gap: headerActionInline ? (headerSingleRow ? 1.5 : 3) : 2,
                flexWrap: headerSingleRow ? 'nowrap' : 'wrap'
              }}
            >
              <Typography
                variant={compact || compactTitle ? 'h6' : 'h4'}
                noWrap={headerSingleRow && typeof title === 'string'}
                title={headerSingleRow && typeof title === 'string' ? title : undefined}
                sx={{
                  fontWeight: 600,
                  fontSize: compact || compactTitle ? '1.125rem' : { xs: '1.35rem', md: '1.75rem' },
                  lineHeight: compact || compactTitle ? 1.2 : 1.25,
                  ...(headerSingleRow && typeof title !== 'string'
                    ? { flex: '1 1 auto', minWidth: 0 }
                    : headerSingleRow
                      ? { flex: '0 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }
                      : { flexShrink: 0 })
                }}
              >
                {title}
              </Typography>
              {headerActionGrow ? (
                <Box sx={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0 }}>{headerAction}</Box>
              ) : (
                headerAction
              )}
            </Box>
            {subtitle && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {subtitle}
              </Typography>
            )}
          </Box>
        </Box>

        <Box sx={compact ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined}>
          {children}
        </Box>
      </Container>
    </Box>
  );
}
