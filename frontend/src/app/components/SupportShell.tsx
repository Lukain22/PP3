import { useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  ButtonBase,
  IconButton,
  Tooltip,
  Box,
  Container,
  Breadcrumbs,
  Divider,
  Drawer,
  Link
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MenuIcon from '@mui/icons-material/Menu';
import NotificationBell from './NotificationBell';
import UserProfileMenu from './UserProfileMenu';
import { isAdmin, getHomePath, getRole, can } from '../../lib/auth';
import { getTicketsPath } from '../../lib/ticketViews';
import { usePreferences } from '../PreferencesProvider';

const SIDEBAR_COLLAPSED_KEY = 'pp3-sidebar-collapsed';
const SIDEBAR_EXPANDED_WIDTH = 228;
const SIDEBAR_COLLAPSED_WIDTH = 68;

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
  const { t, navLayout } = usePreferences();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isLeftNav = navLayout === 'left';
  const sidebarWidth = collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH;
  const canCreateTicket = can('tickets.create');
  const canAdmin = can('admin.access');
  const canSolutions =
    !canAdmin &&
    ['kb.create', 'kb.edit', 'kb.delete', 'kb.publish', 'kb.approve'].some((code) => can(code));
  const homeActive = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const ticketsActive = pathname.startsWith('/tickets');
  const adminActive = pathname.startsWith('/admin');
  const solutionsActive = pathname.startsWith('/admin/solutions');
  const activeMark = theme.palette.mode === 'dark' ? '#fff' : theme.palette.text.primary;
  const logoSrc =
    theme.palette.mode === 'dark' ? '/logo-ticketcito-dark.png' : '/logo-ticketcito-light.png';
  const logoIconSrc =
    theme.palette.mode === 'dark' ? '/logo-ticketcito-icon-dark.png' : '/logo-ticketcito-icon-light.png';

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // Ignorar errores de almacenamiento.
      }
      return next;
    });
  };

  const navItemSx = (active: boolean) => ({
    flexShrink: 0,
    alignSelf: 'stretch',
    borderRadius: 0,
    fontWeight: 500,
    borderBottom: '2px solid',
    borderBottomColor: active ? activeMark : 'transparent',
    '&:hover': { bgcolor: 'transparent' }
  });

  const sidebarItems = [
    {
      key: 'home',
      label: t('nav.home'),
      icon: <HomeOutlinedIcon fontSize="small" />,
      active: homeActive,
      to: '/dashboard'
    },
    {
      key: 'tickets',
      label: t('nav.tickets'),
      icon: <ConfirmationNumberOutlinedIcon fontSize="small" />,
      active: ticketsActive,
      to: getTicketsPath(getRole())
    },
    ...(canAdmin
      ? [
          {
            key: 'admin',
            label: t('nav.admin'),
            icon: <AdminPanelSettingsIcon fontSize="small" />,
            active: adminActive,
            to: '/admin'
          }
        ]
      : []),
    ...(canSolutions
      ? [
          {
            key: 'solutions',
            label: t('nav.solutions'),
            icon: <MenuBookIcon fontSize="small" />,
            active: solutionsActive,
            to: '/admin/solutions'
          }
        ]
      : [])
  ];

  const renderSidebarContent = (expanded: boolean, isDrawer = false) => {
    const goTo = (path: string) => {
      if (isDrawer) setMobileNavOpen(false);
      navigate(path);
    };

    const activeBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.1);
    const activeHoverBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.22 : 0.14);

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        <Box
          sx={{
            minHeight: 64,
            px: expanded ? 2 : 1,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderBottom: '1px solid',
            borderColor: 'divider',
            flexShrink: 0
          }}
        >
          {expanded ? (
            <>
              <Box
                component="img"
                alt="TicketcITo"
                src={logoSrc}
                sx={{
                  height: 30,
                  maxWidth: 142,
                  width: 'auto',
                  objectFit: 'contain',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
                onClick={() => goTo(isAdmin() ? '/dashboard' : getHomePath())}
              />

              {!isDrawer && (
                <Tooltip title={t('nav.collapse')} placement="right">
                  <IconButton
                    size="small"
                    onClick={toggleCollapsed}
                    aria-label={t('nav.collapse')}
                    className="sidebar-collapse-btn"
                    sx={{
                      position: 'absolute',
                      right: 8,
                      color: 'text.secondary',
                      opacity: 0,
                      pointerEvents: 'none',
                      transition: 'opacity 0.16s ease, background-color 0.16s ease, color 0.16s ease',
                      '&:hover': { color: 'primary.main', bgcolor: 'action.hover' },
                      '&:focus-visible': { opacity: 1, pointerEvents: 'auto' }
                    }}
                  >
                    <ChevronLeftIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </>
          ) : (
            <Tooltip title={t('nav.expand')} placement="right">
              <ButtonBase
                onClick={toggleCollapsed}
                aria-label={t('nav.expand')}
                sx={{
                  width: 56,
                  height: 48,
                  borderRadius: 1.5,
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background-color 0.16s ease',
                  '& .sidebar-brand-icon': {
                    opacity: 1,
                    transform: 'scale(1)',
                    transition: 'opacity 0.16s ease, transform 0.16s ease'
                  },
                  '& .sidebar-expand-icon': {
                    opacity: 0,
                    transform: 'scale(0.85)',
                    transition: 'opacity 0.16s ease, transform 0.16s ease'
                  },
                  '&:hover, &:focus-visible': {
                    bgcolor: 'action.hover',
                    '& .sidebar-brand-icon': {
                      opacity: 0,
                      transform: 'scale(0.85)'
                    },
                    '& .sidebar-expand-icon': {
                      opacity: 1,
                      transform: 'scale(1)'
                    }
                  }
                }}
              >
                <Box
                  component="img"
                  alt="TicketcITo"
                  src={logoIconSrc}
                  className="sidebar-brand-icon"
                  sx={{
                    width: 52,
                    height: 38,
                    objectFit: 'contain'
                  }}
                />
                <Box
                  className="sidebar-expand-icon"
                  sx={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'primary.main'
                  }}
                >
                  <ChevronRightIcon />
                </Box>
              </ButtonBase>
            </Tooltip>
          )}
        </Box>

        {canCreateTicket && (
          <Box
            sx={{
              px: expanded ? 1.5 : 1,
              pt: 1.5,
              pb: 0.75,
              display: 'flex',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            {expanded ? (
              <Button
                fullWidth
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => goTo('/create-ticket')}
                sx={{ py: 0.875, fontWeight: 600, whiteSpace: 'nowrap' }}
              >
                {t('nav.newTicket')}
              </Button>
            ) : (
              <Tooltip title={t('nav.newTicket')} placement="right">
                <IconButton
                  size="small"
                  aria-label={t('nav.newTicket')}
                  onClick={() => goTo('/create-ticket')}
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 1.5,
                    bgcolor: 'primary.main',
                    color: '#fff',
                    '&:hover': { bgcolor: 'primary.dark' }
                  }}
                >
                  <AddIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        )}

        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            px: expanded ? 1.25 : 1,
            py: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.5
          }}
        >
          {sidebarItems.map((item) => (
            <Tooltip key={item.key} title={expanded ? '' : item.label} placement="right">
              <ButtonBase
                onClick={() => goTo(item.to)}
                aria-current={item.active ? 'page' : undefined}
                sx={{
                  width: '100%',
                  minHeight: 40,
                  px: expanded ? 1.25 : 0,
                  py: 0.875,
                  borderRadius: 1.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: expanded ? 'flex-start' : 'center',
                  gap: 1.25,
                  position: 'relative',
                  color: item.active ? 'primary.main' : 'text.secondary',
                  bgcolor: item.active ? activeBg : 'transparent',
                  transition: 'background-color 0.15s ease, color 0.15s ease',
                  '&:hover': {
                    bgcolor: item.active ? activeHoverBg : 'action.hover',
                    color: item.active ? 'primary.main' : 'text.primary'
                  },
                  ...(item.active && {
                    '&::before': {
                      content: '""',
                      position: 'absolute',
                      left: 0,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 3,
                      height: 20,
                      borderRadius: '0 3px 3px 0',
                      bgcolor: 'primary.main'
                    }
                  })
                }}
              >
                {item.icon}
                {expanded && (
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{ fontWeight: item.active ? 600 : 500, color: 'inherit' }}
                  >
                    {item.label}
                  </Typography>
                )}
              </ButtonBase>
            </Tooltip>
          ))}
        </Box>

        {!isDrawer && (
          <>
            <Divider />
            <Box
              sx={{
                p: expanded ? 1.25 : 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: expanded ? 'stretch' : 'center',
                gap: 0.5,
                flexShrink: 0
              }}
            >
              <NotificationBell placement="left" expanded={expanded} />
              <UserProfileMenu placement="left" expanded={expanded} />
            </Box>
          </>
        )}
      </Box>
    );
  };

  const mainContainer = (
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
  );

  if (isLeftNav) {
    return (
      <Box
        sx={{
          '--pp3-sidebar-width': `${sidebarWidth}px`,
          minHeight: '100vh',
          bgcolor: 'background.default',
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          ...(compact && {
            height: '100vh',
            overflow: 'hidden'
          })
        }}
      >
        <Box
          component="nav"
          aria-label={t('profile.navigation')}
          sx={{
            display: { xs: 'none', md: 'flex' },
            flexDirection: 'column',
            width: sidebarWidth,
            flexShrink: 0,
            position: 'sticky',
            top: 0,
            height: '100vh',
            alignSelf: 'flex-start',
            bgcolor: 'background.paper',
            color: 'text.primary',
            borderRight: '1px solid',
            borderColor: 'divider',
            transition: 'width 0.18s ease',
            overflowX: 'hidden',
            zIndex: (muiTheme) => muiTheme.zIndex.appBar,
            '&:hover .sidebar-collapse-btn, &:focus-within .sidebar-collapse-btn': {
              opacity: 1,
              pointerEvents: 'auto'
            }
          }}
        >
          {renderSidebarContent(!collapsed)}
        </Box>

        <AppBar
          position="static"
          elevation={0}
          sx={{
            display: { xs: 'block', md: 'none' },
            bgcolor: 'background.paper',
            color: 'text.primary',
            borderBottom: '1px solid',
            borderColor: 'divider',
            flexShrink: 0
          }}
        >
          <Toolbar sx={{ gap: 1, minHeight: 56 }}>
            <IconButton
              edge="start"
              size="small"
              aria-label={t('nav.menu')}
              onClick={() => setMobileNavOpen(true)}
            >
              <MenuIcon fontSize="small" />
            </IconButton>

            <Box
              component="img"
              alt="TicketcITo"
              src={logoSrc}
              sx={{
                height: 28,
                width: 'auto',
                objectFit: 'contain',
                cursor: 'pointer',
                flexShrink: 0
              }}
              onClick={() => navigate(isAdmin() ? '/dashboard' : getHomePath())}
            />

            <Box sx={{ flexGrow: 1 }} />

            <NotificationBell />
            <UserProfileMenu />
          </Toolbar>
        </AppBar>

        <Drawer
          anchor="left"
          open={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          sx={{ display: { xs: 'block', md: 'none' } }}
          PaperProps={{
            sx: {
              width: SIDEBAR_EXPANDED_WIDTH,
              bgcolor: 'background.paper',
              color: 'text.primary'
            }
          }}
        >
          {renderSidebarContent(true, true)}
        </Drawer>

        <Box
          component="main"
          sx={{
            flex: 1,
            minWidth: 0,
            ...(compact && {
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            })
          }}
        >
          {mainContainer}
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        '--pp3-sidebar-width': '0px',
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

          {canAdmin && (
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

          {canSolutions && (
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

      {mainContainer}
    </Box>
  );
}
