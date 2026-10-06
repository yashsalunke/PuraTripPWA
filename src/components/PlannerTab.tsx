/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useRef, useEffect } from 'react';
import { Typography, Box, Card, CardContent, Button, IconButton, Stack, Divider, Tooltip } from '@mui/material';
import { Edit as EditIcon, FormatBold as FormatBoldIcon, FormatItalic as FormatItalicIcon, FormatUnderlined as FormatUnderlinedIcon, FormatListBulleted as FormatListBulletedIcon, Link as LinkIcon, Highlight as HighlightIcon, Save as SaveIcon, Close as CloseIcon } from '@mui/icons-material';
import { sanitizeHtml } from '../utils/sanitizeHtml';

interface PlannerTabProps {
  plannerContent: string;
  plannerEditMode: boolean;
  onEditModeToggle: () => void;
  onSavePlanner: (html?: string) => void;
  onCancelEdit: () => void;
}

const PlannerTab: React.FC<PlannerTabProps> = ({
  plannerContent,
  plannerEditMode,
  onEditModeToggle,
  onSavePlanner,
  onCancelEdit,
}) => {
  const plannerRef = useRef<HTMLDivElement | null>(null);

  const execFormat = (command: string, value?: string) => {
    try {
      document.execCommand(command, false, value);
      if (command === 'createLink') {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          let element: Node | null = range.commonAncestorContainer;
          if (element && element.nodeType === Node.TEXT_NODE) {
            element = element.parentNode;
          }
          if (element && (element as Element).tagName === 'A') {
            (element as HTMLAnchorElement).target = '_blank';
          }
        }
      }
    } catch (err) {
      // Formatting command failed
    }
  };

  useEffect(() => {
    if (plannerEditMode && plannerRef.current) {
      plannerRef.current.style.direction = 'ltr';
      plannerRef.current.style.textAlign = 'left';
      plannerRef.current.dir = 'ltr';
      plannerRef.current.focus();
    }
  }, [plannerEditMode]);

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} sx={{ mb: 2 }}>
          <Box>
            <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
              Plan
            </Typography>
            <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <EditIcon color="primary" />
              Trip Planner
            </Typography>
          </Box>
          {!plannerEditMode ? (
            <Button variant="contained" startIcon={<EditIcon />} onClick={onEditModeToggle}>Edit Plan</Button>
          ) : null}
        </Stack>

        <Card>
          <CardContent sx={{ p: { xs: 2.5, md: 3 }, '&:last-child': { pb: { xs: 2.5, md: 3 } } }}>
          {!plannerEditMode ? (
            <Box sx={{ minHeight: 80, direction: 'ltr' }}>
              {plannerContent ? (
                <div
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(plannerContent) }}
                  dir="ltr"
                  style={{
                    direction: 'ltr',
                    textAlign: 'left',
                    unicodeBidi: 'normal',
                    fontFamily: 'inherit',
                    fontSize: 'inherit',
                    lineHeight: 'inherit'
                  }}
                />
              ) : (
                <Typography color="text.secondary">No planner notes yet. Add timings, places, links, or group decisions here.</Typography>
              )}
            </Box>
          ) : (
            <Box>
              <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mb: 1 }}>
                <Tooltip title="Bold"><IconButton size="small" onClick={() => execFormat('bold')}><FormatBoldIcon /></IconButton></Tooltip>
                <Tooltip title="Italic"><IconButton size="small" onClick={() => execFormat('italic')}><FormatItalicIcon /></IconButton></Tooltip>
                <Tooltip title="Underline"><IconButton size="small" onClick={() => execFormat('underline')}><FormatUnderlinedIcon /></IconButton></Tooltip>
                <Tooltip title="Bulleted list"><IconButton size="small" onClick={() => execFormat('insertUnorderedList')}><FormatListBulletedIcon /></IconButton></Tooltip>
                <Tooltip title="Link"><IconButton size="small" onClick={() => {
                  const url = window.prompt('Enter URL');
                  if (url) execFormat('createLink', url);
                }}><LinkIcon /></IconButton></Tooltip>
                <Tooltip title="Highlight"><IconButton size="small" onClick={() => execFormat('hiliteColor', 'yellow')}><HighlightIcon /></IconButton></Tooltip>
              </Stack>
              <Divider sx={{ mb: 2 }} />
              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2, minHeight: 180, direction: 'ltr', bgcolor: 'background.default' }}>
                <div
                  ref={plannerRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={() => {
                    // State will be updated on save
                  }}
                  onKeyDown={() => {
                    if (plannerRef.current) {
                      plannerRef.current.style.direction = 'ltr';
                      plannerRef.current.dir = 'ltr';
                    }
                  }}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(plannerContent) }}
                  dir="ltr"
                  style={{
                    outline: 'none',
                    direction: 'ltr',
                    textAlign: 'left',
                    unicodeBidi: 'normal',
                    fontFamily: 'inherit',
                    fontSize: 'inherit',
                    lineHeight: 'inherit'
                  }}
                />
              </Box>
              <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<SaveIcon />}
                  onClick={() => onSavePlanner(plannerRef.current ? plannerRef.current.innerHTML : plannerContent)}
                >
                  Save
                </Button>
                <Button size="small" variant="outlined" startIcon={<CloseIcon />} onClick={onCancelEdit}>Cancel</Button>
              </Box>
            </Box>
          )}
          </CardContent>
        </Card>
      </Box>
    </Box>
  );
};

export default PlannerTab;
/* eslint-disable @typescript-eslint/no-unused-vars */
