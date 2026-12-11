import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  Divider,
  IconButton,
  Paper,
  TextField,
  Tooltip,
  Typography
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import AssignmentLateOutlinedIcon from '@mui/icons-material/AssignmentLateOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import FolderZipOutlinedIcon from '@mui/icons-material/FolderZipOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { toast } from 'sonner';
import SupportShell from './SupportShell';
import { can, getRole, isAdmin } from '../../lib/auth';
import { apiFetch } from '../../lib/api';
import { getTicketsPath } from '../../lib/ticketViews';
import { TICKET_TYPE_OPTIONS, type TicketType } from '../../lib/ticketTypes';
import {
  ACCEPTED_FILE_LABEL,
  ACCEPTED_FILE_TYPES,
  MAX_ATTACHMENT_BYTES,
  formatFileSize,
  uploadTicketAttachments
} from '../../lib/attachments';
import { descriptionWithoutPending, isDescriptionEmpty } from '../../lib/richText';
import RichTextEditor, { type RichTextEditorHandle } from './richtext/RichTextEditor';

type PriorityValue = 'low' | 'medium' | 'high';

interface AccentPair {
  light: string;
  dark: string;
}

interface TypeOption {
  value: TicketType;
  label: string;
  hint: string;
  icon: ReactNode;
  accent: AccentPair;
}

interface PriorityOption {
  value: PriorityValue;
  label: string;
  hint: string;
  level: 1 | 2 | 3;
  accent: AccentPair;
}

const MAX_PENDING_FILES = 5;

const TYPE_OPTIONS: TypeOption[] = TICKET_TYPE_OPTIONS.map((option) =>
  option.value === 'incident'
    ? {
        ...option,
        icon: <AssignmentLateOutlinedIcon sx={{ fontSize: 20 }} />,
        accent: { light: '#DC2626', dark: '#F87171' }
      }
    : {
        ...option,
        icon: <DescriptionOutlinedIcon sx={{ fontSize: 20 }} />,
        accent: { light: '#2563EB', dark: '#60A5FA' }
      }
);

const PRIORITY_OPTIONS: PriorityOption[] = [
  {
    value: 'low',
    label: 'Baja',
    hint: 'Consulta general',
    level: 1,
    accent: { light: '#0284C7', dark: '#38BDF8' }
  },
  {
    value: 'medium',
    label: 'Media',
    hint: 'Afecta tu trabajo',
    level: 2,
    accent: { light: '#D97706', dark: '#FBBF24' }
  },
  {
    value: 'high',
    label: 'Alta',
    hint: 'Bloqueo crítico',
    level: 3,
    accent: { light: '#DC2626', dark: '#F87171' }
  }
];

function PrioritySignal({
  level,
  color,
  mutedColor
}: {
  level: 1 | 2 | 3;
  color: string;
  mutedColor: string;
}) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        display: 'inline-flex',
        alignItems: 'flex-end',
        gap: '3px',
        height: 14,
        flexShrink: 0
      }}
    >
      {[1, 2, 3].map((bar) => (
        <Box
          key={bar}
          sx={{
            width: 3.5,
            height: bar === 1 ? 6 : bar === 2 ? 10 : 14,
            borderRadius: '2px',
            bgcolor: bar <= level ? color : mutedColor,
            transition: 'background-color 0.16s ease'
          }}
        />
      ))}
    </Box>
  );
}

function FileTypeIcon({ name }: { name: string }) {
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) {
    return <ImageOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />;
  }
  if (ext === 'pdf') {
    return <PictureAsPdfOutlinedIcon sx={{ fontSize: 18, color: 'error.main' }} />;
  }
  if (['zip', 'rar', '7z'].includes(ext)) {
    return <FolderZipOutlinedIcon sx={{ fontSize: 18, color: 'warning.main' }} />;
  }
  return <InsertDriveFileOutlinedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />;
}

export default function CreateTicket() {
  const navigate = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const admin = isAdmin();
  const allowAttach = can('tickets.attach');

  const [loading, setLoading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const editorRef = useRef<RichTextEditorHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [formData, setFormData] = useState<{
    title: string;
    description: string;
    type: TicketType;
    priority: PriorityValue;
    status: string;
  }>({
    title: '',
    description: '',
    type: 'incident',
    priority: 'medium',
    status: 'open'
  });

  useEffect(() => {
    if (!localStorage.getItem('token')) navigate('/');
  }, [navigate]);

  const showPriority = admin && formData.type === 'incident';
  const activeTypeOption = TYPE_OPTIONS.find((opt) => opt.value === formData.type) ?? TYPE_OPTIONS[0];
  const activePriorityOption =
    PRIORITY_OPTIONS.find((opt) => opt.value === formData.priority) ?? PRIORITY_OPTIONS[1];

  const getAccent = (pair: AccentPair) => (isDark ? pair.dark : pair.light);

  const addFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;

    const validSize = incoming.filter((file) => file.size <= MAX_ATTACHMENT_BYTES);
    if (validSize.length < incoming.length) {
      toast.error('Cada archivo puede pesar hasta 4 MB');
    }
    if (validSize.length === 0) return;

    const merged = [...pendingFiles, ...validSize].slice(0, MAX_PENDING_FILES);
    if (merged.length < pendingFiles.length + validSize.length) {
      toast.error(`Máximo ${MAX_PENDING_FILES} archivos por solicitud`);
    }
    setPendingFiles(merged);
  };

  const handleFilePick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    addFiles(selected);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!allowAttach || pendingFiles.length >= MAX_PENDING_FILES) return;
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (!allowAttach || pendingFiles.length >= MAX_PENDING_FILES) return;
    const dropped = Array.from(event.dataTransfer.files || []);
    addFiles(dropped);
  };

  const handleRemovePending = (index: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !loading) {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.title.trim() || isDescriptionEmpty(formData.description)) {
      toast.error('Completá el asunto y la descripción');
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/');
      return;
    }

    const hasPendingImages = editorRef.current?.hasPendingImages() ?? false;
    const description = hasPendingImages
      ? (() => {
          const withoutImages = descriptionWithoutPending(formData.description);
          return isDescriptionEmpty(withoutImages) ? '<p>Imagen adjunta</p>' : withoutImages;
        })()
      : formData.description;

    setLoading(true);

    try {
      const response = await apiFetch('/tickets', {
        method: 'POST',
        body: JSON.stringify(
          admin
            ? formData.type === 'incident'
              ? { ...formData, description }
              : {
                  title: formData.title,
                  description,
                  type: formData.type,
                  status: formData.status
                }
            : {
                title: formData.title,
                description,
                type: formData.type,
                status: 'open'
              }
        )
      });

      if (response.status === 401) return;

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.message || 'No se pudo crear el ticket');
        return;
      }

      if (pendingFiles.length > 0 && data.id) {
        const uploadResult = await uploadTicketAttachments(data.id, pendingFiles);
        if (!uploadResult.ok) {
          toast.error(uploadResult.message || 'La solicitud se creó pero falló la subida de archivos');
          navigate(getTicketsPath(getRole()));
          return;
        }
      }

      if (hasPendingImages && data.id && editorRef.current) {
        const flushed = await editorRef.current.flushPendingImages(data.id);
        if (!flushed.ok) {
          toast.error('La solicitud se creó, pero no se pudieron guardar las imágenes pegadas');
          navigate(`/tickets/${data.id}`);
          return;
        }
        const patch = await apiFetch(`/tickets/${data.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ description: flushed.html })
        });
        if (patch.status === 401) return;
        if (!patch.ok) {
          toast.error('La solicitud se creó, pero no se pudo guardar la descripción con imágenes');
          navigate(`/tickets/${data.id}`);
          return;
        }
      }

      toast.success('Solicitud enviada correctamente');
      navigate(getTicketsPath(getRole()));
    } catch {
      toast.error('Error conectando con el backend');
    } finally {
      setLoading(false);
    }
  };

  const focusHalo = `0 0 0 3px ${alpha(theme.palette.primary.main, isDark ? 0.24 : 0.14)}`;
  const atFileLimit = pendingFiles.length >= MAX_PENDING_FILES;

  return (
    <SupportShell
      maxWidth="md"
      backTo={getTicketsPath(getRole())}
      title="Nueva solicitud"
      subtitle="Completá los detalles para que el equipo de soporte pueda ayudarte lo antes posible."
    >
      <Box
        component="form"
        ref={formRef}
        id="create-ticket-form"
        onSubmit={handleSubmit}
        onKeyDown={handleFormKeyDown}
        noValidate
      >
        <Paper
          elevation={0}
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 3,
            overflow: 'hidden',
            bgcolor: 'background.paper',
            boxShadow: isDark
              ? '0 10px 30px -16px rgba(0, 0, 0, 0.55)'
              : '0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px -18px rgba(15, 23, 42, 0.1)'
          }}
        >
          {/* Sección 1: Clasificación (Tipo y Prioridad) */}
          <Box sx={{ px: { xs: 2.25, sm: 3.5 }, py: { xs: 2.25, sm: 3 } }}>
            <Box sx={{ mb: 1.25, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
              <Typography
                variant="body2"
                sx={{ fontWeight: 600, fontSize: '0.8125rem', color: 'text.primary', letterSpacing: '-0.01em' }}
              >
                Tipo de solicitud
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                Elegí la opción que mejor describa tu caso
              </Typography>
            </Box>

            <Box
              role="radiogroup"
              aria-label="Tipo de solicitud"
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 1.5
              }}
            >
              {TYPE_OPTIONS.map((option) => {
                const selected = formData.type === option.value;
                const accent = getAccent(option.accent);

                return (
                  <ButtonBase
                    key={option.value}
                    role="radio"
                    aria-checked={selected}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        type: option.value,
                        priority: option.value === 'incident' ? prev.priority : 'medium'
                      }))
                    }
                    sx={{
                      width: '100%',
                      p: 1.75,
                      borderRadius: 2.5,
                      border: '1px solid',
                      borderColor: selected ? accent : 'divider',
                      boxShadow: selected ? `inset 0 0 0 1px ${accent}` : 'none',
                      bgcolor: selected
                        ? alpha(accent, isDark ? 0.14 : 0.055)
                        : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-start',
                      textAlign: 'left',
                      gap: 1.5,
                      transition: 'border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease',
                      '&:hover': {
                        borderColor: selected ? accent : alpha(accent, 0.55),
                        bgcolor: selected
                          ? alpha(accent, isDark ? 0.18 : 0.075)
                          : alpha(accent, isDark ? 0.06 : 0.03)
                      },
                      '&.Mui-focusVisible': {
                        outline: 'none',
                        boxShadow: `${selected ? `inset 0 0 0 1px ${accent}, ` : ''}${focusHalo}`
                      }
                    }}
                  >
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: 2,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: selected
                          ? alpha(accent, isDark ? 0.22 : 0.12)
                          : isDark
                            ? 'rgba(255, 255, 255, 0.05)'
                            : '#F1F5F9',
                        color: selected ? accent : 'text.secondary',
                        transition: 'background-color 0.16s ease, color 0.16s ease'
                      }}
                    >
                      {option.icon}
                    </Box>

                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          fontSize: '0.9375rem',
                          lineHeight: 1.3,
                          color: 'text.primary'
                        }}
                      >
                        {option.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          display: 'block',
                          mt: 0.25,
                          fontSize: '0.78rem',
                          lineHeight: 1.35,
                          color: 'text.secondary'
                        }}
                      >
                        {option.hint}
                      </Typography>
                    </Box>

                    <Box
                      sx={{
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {selected ? (
                        <CheckCircleRoundedIcon sx={{ fontSize: 20, color: accent }} />
                      ) : (
                        <Box
                          sx={{
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            border: '1.5px solid',
                            borderColor: 'divider'
                          }}
                        />
                      )}
                    </Box>
                  </ButtonBase>
                );
              })}
            </Box>

            <Collapse in={showPriority} timeout={220} unmountOnExit>
              <Box sx={{ mt: 2.75 }}>
                <Box
                  sx={{
                    mb: 1.25,
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 1
                  }}
                >
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: 600, fontSize: '0.8125rem', color: 'text.primary', letterSpacing: '-0.01em' }}
                  >
                    Prioridad
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Define los tiempos de atención SLA
                  </Typography>
                </Box>

                <Box
                  role="radiogroup"
                  aria-label="Prioridad"
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                    gap: 1.25
                  }}
                >
                  {PRIORITY_OPTIONS.map((option) => {
                    const selected = formData.priority === option.value;
                    const accent = getAccent(option.accent);
                    const mutedBar = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.12)';

                    return (
                      <ButtonBase
                        key={option.value}
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setFormData((prev) => ({ ...prev, priority: option.value }))}
                        sx={{
                          width: '100%',
                          px: 1.75,
                          py: 1.35,
                          borderRadius: 2.5,
                          border: '1px solid',
                          borderColor: selected ? accent : 'divider',
                          boxShadow: selected ? `inset 0 0 0 1px ${accent}` : 'none',
                          bgcolor: selected
                            ? alpha(accent, isDark ? 0.15 : 0.06)
                            : 'transparent',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          textAlign: 'left',
                          gap: 0.4,
                          transition: 'border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease',
                          '&:hover': {
                            borderColor: selected ? accent : alpha(accent, 0.55),
                            bgcolor: selected
                              ? alpha(accent, isDark ? 0.19 : 0.08)
                              : alpha(accent, isDark ? 0.06 : 0.03)
                          },
                          '&.Mui-focusVisible': {
                            outline: 'none',
                            boxShadow: `${selected ? `inset 0 0 0 1px ${accent}, ` : ''}${focusHalo}`
                          }
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                            <PrioritySignal
                              level={option.level}
                              color={selected ? accent : alpha(accent, isDark ? 0.75 : 0.65)}
                              mutedColor={mutedBar}
                            />
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 600,
                                fontSize: '0.875rem',
                                color: selected ? accent : 'text.primary',
                                transition: 'color 0.16s ease'
                              }}
                            >
                              {option.label}
                            </Typography>
                          </Box>

                          {selected && <CheckCircleRoundedIcon sx={{ fontSize: 17, color: accent }} />}
                        </Box>

                        <Typography
                          variant="caption"
                          sx={{
                            fontSize: '0.75rem',
                            lineHeight: 1.3,
                            color: 'text.secondary'
                          }}
                        >
                          {option.hint}
                        </Typography>
                      </ButtonBase>
                    );
                  })}
                </Box>
              </Box>
            </Collapse>
          </Box>

          <Divider />

          {/* Sección 2: Contenido principal (Asunto, Descripción y Adjuntos) */}
          <Box sx={{ px: { xs: 2.25, sm: 3.5 }, py: { xs: 2.25, sm: 3 } }}>
            {/* Asunto */}
            <Box sx={{ mb: 2.75 }}>
              <Typography
                component="label"
                htmlFor="ticket-subject"
                variant="body2"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                  mb: 0.85,
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  color: 'text.primary',
                  letterSpacing: '-0.01em'
                }}
              >
                Asunto
                <Box component="span" sx={{ color: 'error.main' }}>
                  *
                </Box>
              </Typography>

              <TextField
                id="ticket-subject"
                fullWidth
                required
                value={formData.title}
                onChange={(event) => setFormData((prev) => ({ ...prev, title: event.target.value }))}
                placeholder={
                  formData.type === 'incident'
                    ? 'Ej: No puedo acceder al campus virtual'
                    : 'Ej: Solicito acceso a la carpeta compartida del área'
                }
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2.5,
                    fontSize: '0.9375rem',
                    bgcolor: 'background.paper',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                    '& .MuiOutlinedInput-input': {
                      py: 1.35,
                      px: 1.75
                    },
                    '& fieldset': {
                      borderColor: 'divider'
                    },
                    '&:hover fieldset': {
                      borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.28)'
                    },
                    '&.Mui-focused': {
                      boxShadow: focusHalo,
                      '& fieldset': {
                        borderWidth: '1px',
                        borderColor: 'primary.main'
                      }
                    }
                  }
                }}
              />
            </Box>

            {/* Descripción */}
            <Box>
              <Box
                sx={{
                  mb: 0.85,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1
                }}
              >
                <Typography
                  variant="body2"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                    color: 'text.primary',
                    letterSpacing: '-0.01em'
                  }}
                >
                  Descripción
                  <Box component="span" sx={{ color: 'error.main' }}>
                    *
                  </Box>
                </Typography>

                <Box
                  sx={{
                    display: { xs: 'none', sm: 'inline-flex' },
                    alignItems: 'center',
                    gap: 0.65,
                    color: 'text.secondary'
                  }}
                >
                  <Typography variant="caption" color="inherit">
                    Pegá capturas con
                  </Typography>
                  <Box
                    component="kbd"
                    sx={{
                      px: 0.75,
                      py: 0.15,
                      borderRadius: 1,
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      fontFamily: 'inherit',
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'background.tableHeader',
                      color: 'text.primary',
                      lineHeight: 1.4
                    }}
                  >
                    Ctrl + V
                  </Box>
                </Box>
              </Box>

              <Box
                sx={{
                  '& .rich-text-shell': {
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                    '&:hover': {
                      borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.28)'
                    },
                    '&:focus-within': {
                      borderColor: 'primary.main',
                      boxShadow: focusHalo
                    }
                  },
                  '& .rich-text-toolbar': {
                    px: 1,
                    py: 0.75,
                    gap: 0.35,
                    borderBottomColor: 'divider',
                    bgcolor: 'background.tableHeader'
                  },
                  '& .rich-text-scroll': {
                    minHeight: 220,
                    maxHeight: 420,
                    overflowY: 'auto'
                  },
                  '& .ProseMirror': {
                    minHeight: 220,
                    px: 2,
                    py: 1.75,
                    fontSize: '0.9375rem',
                    lineHeight: 1.6
                  }
                }}
              >
                <RichTextEditor
                  ref={editorRef}
                  value={formData.description}
                  onChange={(html) => setFormData((prev) => ({ ...prev, description: html }))}
                  placeholder={
                    formData.type === 'incident'
                      ? '¿Qué ocurrió? ¿Cuándo empezó y qué intentaste hacer? Podés pegar capturas con Ctrl + V.'
                      : 'Detallá qué necesitás, para quién es y cualquier información útil para resolver el pedido.'
                  }
                />
              </Box>
            </Box>

            {/* Archivos adjuntos */}
            {allowAttach && (
              <Box sx={{ mt: 2.75 }}>
                <Box
                  sx={{
                    mb: 0.85,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1
                  }}
                >
                  <Typography
                    variant="body2"
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.65,
                      fontWeight: 600,
                      fontSize: '0.8125rem',
                      color: 'text.primary',
                      letterSpacing: '-0.01em'
                    }}
                  >
                    Archivos adjuntos
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ fontWeight: 400 }}>
                      (opcional)
                    </Typography>
                  </Typography>

                  {pendingFiles.length > 0 && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                      {pendingFiles.length} / {MAX_PENDING_FILES} archivos
                    </Typography>
                  )}
                </Box>

                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  multiple
                  accept={ACCEPTED_FILE_TYPES}
                  onChange={handleFilePick}
                />

                <Box
                  role="button"
                  tabIndex={atFileLimit ? -1 : 0}
                  aria-disabled={atFileLimit}
                  onClick={() => !atFileLimit && fileInputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (!atFileLimit && (event.key === 'Enter' || event.key === ' ')) {
                      event.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  sx={{
                    px: 2,
                    py: 1.75,
                    borderRadius: 2.5,
                    border: '1.5px dashed',
                    borderColor: isDragging
                      ? 'primary.main'
                      : atFileLimit
                        ? 'divider'
                        : isDark
                          ? 'rgba(255,255,255,0.16)'
                          : '#CBD5E1',
                    bgcolor: isDragging
                      ? alpha(theme.palette.primary.main, isDark ? 0.12 : 0.05)
                      : 'background.tableHeader',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    cursor: atFileLimit ? 'not-allowed' : 'pointer',
                    opacity: atFileLimit ? 0.6 : 1,
                    transition: 'border-color 0.16s ease, background-color 0.16s ease',
                    '&:hover': !atFileLimit
                      ? {
                          borderColor: 'primary.main',
                          bgcolor: alpha(theme.palette.primary.main, isDark ? 0.08 : 0.03)
                        }
                      : undefined,
                    '&:focus-visible': {
                      outline: 'none',
                      borderColor: 'primary.main',
                      boxShadow: focusHalo
                    }
                  }}
                >
                  <Box
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: 2,
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      bgcolor: alpha(theme.palette.primary.main, isDark ? 0.16 : 0.08),
                      color: 'primary.main'
                    }}
                  >
                    <CloudUploadOutlinedIcon sx={{ fontSize: 20 }} />
                  </Box>

                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="body2" sx={{ fontSize: '0.84rem', color: 'text.primary', lineHeight: 1.35 }}>
                      {atFileLimit ? (
                        `Alcanzaste el límite de ${MAX_PENDING_FILES} archivos adjuntos`
                      ) : (
                        <>
                          Arrastrá archivos acá o{' '}
                          <Box component="span" sx={{ color: 'primary.main', fontWeight: 600 }}>
                            hacé clic para seleccionar
                          </Box>
                        </>
                      )}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block', mt: 0.2, fontSize: '0.74rem' }}
                    >
                      {ACCEPTED_FILE_LABEL}
                    </Typography>
                  </Box>
                </Box>

                {pendingFiles.length > 0 && (
                  <Box
                    sx={{
                      mt: 1.5,
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                      gap: 1
                    }}
                  >
                    {pendingFiles.map((file, index) => (
                      <Box
                        key={`${file.name}-${file.size}-${index}`}
                        sx={{
                          px: 1.25,
                          py: 0.9,
                          borderRadius: 2,
                          border: '1px solid',
                          borderColor: 'divider',
                          bgcolor: 'background.paper',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1.15,
                          minWidth: 0
                        }}
                      >
                        <Box
                          sx={{
                            width: 32,
                            height: 32,
                            borderRadius: 1.5,
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: 'background.tableHeader',
                            border: '1px solid',
                            borderColor: 'divider'
                          }}
                        >
                          <FileTypeIcon name={file.name} />
                        </Box>

                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Tooltip title={file.name}>
                            <Typography
                              variant="body2"
                              noWrap
                              sx={{ fontSize: '0.8125rem', fontWeight: 500, color: 'text.primary', lineHeight: 1.3 }}
                            >
                              {file.name}
                            </Typography>
                          </Tooltip>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.72rem' }}>
                            {formatFileSize(file.size)}
                          </Typography>
                        </Box>

                        <Tooltip title="Quitar">
                          <IconButton
                            size="small"
                            aria-label={`Quitar ${file.name}`}
                            onClick={() => handleRemovePending(index)}
                            sx={{
                              color: 'text.secondary',
                              flexShrink: 0,
                              '&:hover': { color: 'error.main', bgcolor: alpha(theme.palette.error.main, 0.08) }
                            }}
                          >
                            <CloseRoundedIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    ))}
                  </Box>
                )}
              </Box>
            )}
          </Box>

          {/* Barra inferior integrada de acciones */}
          <Box
            sx={{
              px: { xs: 2.25, sm: 3.5 },
              py: 2,
              borderTop: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.tableHeader',
              display: 'flex',
              flexDirection: { xs: 'column-reverse', sm: 'row' },
              alignItems: { xs: 'stretch', sm: 'center' },
              justifyContent: 'space-between',
              gap: 1.5
            }}
          >
            <Box
              sx={{
                display: { xs: 'none', sm: 'flex' },
                alignItems: 'center',
                gap: 1,
                minWidth: 0,
                color: 'text.secondary'
              }}
            >
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  flexShrink: 0,
                  bgcolor: getAccent(showPriority ? activePriorityOption.accent : activeTypeOption.accent)
                }}
              />
              <Typography variant="caption" noWrap sx={{ fontSize: '0.78rem', color: 'text.secondary' }}>
                <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
                  {activeTypeOption.label}
                </Box>
                {showPriority && (
                  <>
                    {' · Prioridad '}
                    <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {activePriorityOption.label}
                    </Box>
                  </>
                )}
              </Typography>
            </Box>

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: { xs: 'stretch', sm: 'flex-end' },
                gap: 1.25
              }}
            >
              <Button
                variant="outlined"
                color="inherit"
                disabled={loading}
                onClick={() => navigate('/dashboard')}
                sx={{
                  flex: { xs: 1, sm: 'none' },
                  height: 40,
                  px: 2.25,
                  borderRadius: 2,
                  borderColor: 'divider',
                  color: 'text.secondary',
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  '&:hover': {
                    borderColor: isDark ? 'rgba(255,255,255,0.26)' : 'rgba(15,23,42,0.26)',
                    bgcolor: 'action.hover',
                    color: 'text.primary'
                  }
                }}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="contained"
                disableElevation
                disabled={loading}
                endIcon={
                  loading ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : (
                    <SendRoundedIcon sx={{ fontSize: '17px !important' }} />
                  )
                }
                sx={{
                  flex: { xs: 1, sm: 'none' },
                  height: 40,
                  px: 2.75,
                  borderRadius: 2,
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  boxShadow: isDark
                    ? 'none'
                    : `0 1px 2px ${alpha(theme.palette.primary.main, 0.25)}`,
                  '&:hover': {
                    boxShadow: isDark
                      ? 'none'
                      : `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`
                  }
                }}
              >
                {loading ? 'Enviando...' : 'Enviar solicitud'}
              </Button>
            </Box>
          </Box>
        </Paper>
      </Box>
    </SupportShell>
  );
}
