import { useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';

export function QrCamera({ onCode, onClose }: { onCode: (value: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | undefined>(undefined);
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    let active = true;
    const start = async () => {
      try {
        const reader = new BrowserQRCodeReader();
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
          if (result && active) {
            onCode(result.getText());
            controlsRef.current?.stop();
          }
        });
        if (active) controlsRef.current = controls;
        else controls.stop();
      } catch {
        if (active) setCameraError('Camera unavailable. Enter the asset code manually instead.');
      }
    };
    void start();
    return () => { active = false; controlsRef.current?.stop(); };
  }, [onCode]);

  return <Stack spacing={1.5}>
    <Typography variant="subtitle1">Scan equipment QR code</Typography>
    {cameraError ? <Alert severity="warning">{cameraError}</Alert> : <Box component="video" ref={videoRef} sx={{ width: '100%', maxHeight: 340, bgcolor: '#111', borderRadius: 2 }} />}
    <Button variant="outlined" onClick={onClose}>Close camera</Button>
  </Stack>;
}
