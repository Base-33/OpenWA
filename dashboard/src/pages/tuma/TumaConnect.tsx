import { useState, useEffect, useRef } from 'react';
import { Smartphone, RefreshCw, CheckCircle2 } from 'lucide-react';
import { tumaSessionApi } from '../../services/tuma-api';

type ConnectionState = 'idle' | 'connecting' | 'qr_ready' | 'ready' | 'error';

export function TumaConnect() {
  const [state, setState] = useState<ConnectionState>('idle');
  const [qrCode, setQrCode] = useState('');
  const [error, setError] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    // Check current status on mount
    const checkStatus = async () => {
      try {
        const data = await tumaSessionApi.getStatus();
        const activeSession = data.sessions.find(s => s.status === 'ready');
        if (activeSession) {
          setState('ready');
        }
      } catch {
        // No session yet, that is fine
      }
    };
    checkStatus();
    return () => stopPolling();
  }, []);

  const handleConnect = async () => {
    setError('');
    setState('connecting');

    try {
      await tumaSessionApi.connect('default');
      // Start polling for QR code
      pollRef.current = setInterval(async () => {
        try {
          const qrData = await tumaSessionApi.getQr();
          if (qrData.qrCode) {
            setQrCode(qrData.qrCode);
            setState('qr_ready');
          }
          if (qrData.status === 'ready') {
            setState('ready');
            stopPolling();
          }
        } catch {
          // Keep polling
        }
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect');
      setState('error');
    }
  };

  const handleRetry = () => {
    stopPolling();
    setState('idle');
    setQrCode('');
    setError('');
  };

  return (
    <div>
      <div className="tuma-page-header">
        <h1>Connect WhatsApp</h1>
        <p>Link your WhatsApp number to start sending messages</p>
      </div>

      <div className="tuma-card">
        {state === 'idle' && (
          <div className="tuma-qr-container">
            <div className="tuma-qr-instructions">
              <Smartphone size={48} style={{ color: 'var(--tuma-primary)', marginBottom: 16 }} />
              <h3>Connect Your WhatsApp</h3>
              <p>
                Click the button below to generate a QR code. Open WhatsApp on your phone,
                go to Settings &gt; Linked Devices &gt; Link a Device, then scan the QR code.
              </p>
            </div>
            <button className="tuma-btn-primary" onClick={handleConnect}>
              Start Connection
            </button>
          </div>
        )}

        {state === 'connecting' && (
          <div className="tuma-qr-container">
            <RefreshCw size={32} style={{ color: 'var(--tuma-primary)', animation: 'spin 1s linear infinite' }} />
            <p>Initializing session...</p>
          </div>
        )}

        {state === 'qr_ready' && qrCode && (
          <div className="tuma-qr-container">
            <div className="tuma-qr-code">
              <img src={qrCode} alt="WhatsApp QR Code" />
            </div>
            <div className="tuma-qr-instructions">
              <h3>Scan this QR Code</h3>
              <p>
                Open WhatsApp on your phone, go to Settings &gt; Linked Devices &gt; Link a Device,
                and point your camera at this QR code.
              </p>
            </div>
          </div>
        )}

        {state === 'ready' && (
          <div className="tuma-qr-container">
            <CheckCircle2 size={48} style={{ color: 'var(--tuma-success)' }} />
            <div className="tuma-qr-instructions">
              <h3>Connected Successfully</h3>
              <p>Your WhatsApp number is linked. You can now send and receive messages via the API.</p>
            </div>
          </div>
        )}

        {state === 'error' && (
          <div className="tuma-qr-container">
            <div className="tuma-qr-instructions">
              <h3>Connection Failed</h3>
              <p className="tuma-error-msg">{error}</p>
            </div>
            <button className="tuma-btn-secondary" onClick={handleRetry}>
              <RefreshCw size={16} style={{ marginRight: 6 }} />
              Try Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
