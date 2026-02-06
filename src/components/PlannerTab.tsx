import React, { useRef, useEffect } from 'react';
import { Typography, Box, Card, Button, IconButton } from '@mui/material';
import { Edit as EditIcon, FormatBold as FormatBoldIcon, FormatItalic as FormatItalicIcon, FormatUnderlined as FormatUnderlinedIcon, FormatListBulleted as FormatListBulletedIcon, Link as LinkIcon, Highlight as HighlightIcon, Save as SaveIcon, Close as CloseIcon } from '@mui/icons-material';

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
        <Typography variant="h5" sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
          <EditIcon sx={{ mr: 2, color: 'primary.main' }} />
          Trip Planner
          <Box sx={{ flex: 1 }} />
          {!plannerEditMode ? (
            <Button size="small" startIcon={<EditIcon />} onClick={onEditModeToggle}>Edit</Button>
          ) : null}
        </Typography>

        <Card elevation={1} sx={{ p: 2, borderRadius: 2 }}>
          {!plannerEditMode ? (
            <Box sx={{ minHeight: 80, direction: 'ltr' }}>
              {plannerContent ? (
                <div
                  dangerouslySetInnerHTML={{ __html: plannerContent }}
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
                <Typography color="text.secondary">No planner notes yet. Click Edit to add a plan for this trip.</Typography>
              )}
            </Box>
          ) : (
            <Box>
              <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                <IconButton size="small" onClick={() => execFormat('bold')}><FormatBoldIcon /></IconButton>
                <IconButton size="small" onClick={() => execFormat('italic')}><FormatItalicIcon /></IconButton>
                <IconButton size="small" onClick={() => execFormat('underline')}><FormatUnderlinedIcon /></IconButton>
                <IconButton size="small" onClick={() => execFormat('insertUnorderedList')}><FormatListBulletedIcon /></IconButton>
                <IconButton size="small" onClick={() => {
                  const url = window.prompt('Enter URL');
                  if (url) execFormat('createLink', url);
                }}><LinkIcon /></IconButton>
                <IconButton size="small" onClick={() => execFormat('hiliteColor', 'yellow')}><HighlightIcon /></IconButton>
              </Box>
              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1, minHeight: 120, direction: 'ltr' }}>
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
                  dangerouslySetInnerHTML={{ __html: plannerContent }}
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
              <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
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
        </Card>
      </Box>
    </Box>
  );
};

export default PlannerTab;