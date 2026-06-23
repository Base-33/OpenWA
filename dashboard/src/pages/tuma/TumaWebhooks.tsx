import { useState, useEffect } from 'react';
import { Webhook, Plus, Trash2 } from 'lucide-react';
import { tumaWebhookApi } from '../../services/tuma-api';
import type { TumaWebhook } from '../../services/tuma-api';

const AVAILABLE_EVENTS = [
  'message.received',
  'message.sent',
  'message.delivered',
  'message.read',
  'message.failed',
  'session.connected',
  'session.disconnected',
];

export function TumaWebhooks() {
  const [webhooks, setWebhooks] = useState<TumaWebhook[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [url, setUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const loadWebhooks = async () => {
    try {
      const data = await tumaWebhookApi.list();
      setWebhooks(data.webhooks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load webhooks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadWebhooks(); }, []);

  const toggleEvent = (event: string) => {
    setSelectedEvents(prev =>
      prev.includes(event) ? prev.filter(e => e !== event) : [...prev, event],
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || selectedEvents.length === 0) {
      setError('URL and at least one event are required');
      return;
    }

    setCreating(true);
    setError('');
    try {
      await tumaWebhookApi.create({ url: url.trim(), events: selectedEvents });
      setUrl('');
      setSelectedEvents([]);
      setShowForm(false);
      await loadWebhooks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create webhook');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this webhook?')) return;
    try {
      await tumaWebhookApi.delete(id);
      setWebhooks(webhooks.filter(w => w.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete webhook');
    }
  };

  if (loading) {
    return <div className="tuma-loading">Loading webhooks...</div>;
  }

  return (
    <div>
      <div className="tuma-page-header">
        <h1>Webhooks</h1>
        <p>Configure webhooks to receive real-time event notifications</p>
      </div>

      <div className="tuma-action-bar">
        <div />
        <button className="tuma-btn-primary" onClick={() => setShowForm(!showForm)}>
          <Plus size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Add Webhook
        </button>
      </div>

      {showForm && (
        <div className="tuma-card" style={{ marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>New Webhook</h3>
          <form onSubmit={handleCreate} className="tuma-form">
            <div className="tuma-form-group">
              <label htmlFor="webhook-url">Webhook URL</label>
              <input
                id="webhook-url"
                type="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder="https://your-server.com/webhook"
              />
            </div>
            <div className="tuma-form-group">
              <label>Events</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                {AVAILABLE_EVENTS.map(event => (
                  <label
                    key={event}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 10px',
                      borderRadius: 6,
                      border: `1px solid ${selectedEvents.includes(event) ? 'var(--tuma-primary)' : 'var(--tuma-border)'}`,
                      background: selectedEvents.includes(event) ? 'var(--tuma-primary-bg)' : 'transparent',
                      cursor: 'pointer',
                      fontSize: 13,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedEvents.includes(event)}
                      onChange={() => toggleEvent(event)}
                      style={{ display: 'none' }}
                    />
                    {event}
                  </label>
                ))}
              </div>
            </div>
            {error && <p className="tuma-error-msg">{error}</p>}
            <div style={{ display: 'flex', gap: 12 }}>
              <button type="submit" className="tuma-btn-primary" disabled={creating}>
                {creating ? 'Creating...' : 'Create Webhook'}
              </button>
              <button type="button" className="tuma-btn-secondary" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="tuma-card">
        {webhooks.length === 0 ? (
          <div className="tuma-empty">
            <Webhook size={32} />
            <h3>No Webhooks</h3>
            <p>Add a webhook to receive real-time notifications when events occur.</p>
          </div>
        ) : (
          <div className="tuma-table-wrapper">
            <table className="tuma-table">
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Events</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {webhooks.map(wh => (
                  <tr key={wh.id}>
                    <td style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {wh.url}
                    </td>
                    <td>
                      <span style={{ fontSize: 12 }}>{wh.events.join(', ')}</span>
                    </td>
                    <td>
                      <span className={`tuma-badge ${wh.active ? 'tuma-badge-success' : 'tuma-badge-neutral'}`}>
                        {wh.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>{new Date(wh.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button className="tuma-btn-danger" onClick={() => handleDelete(wh.id)}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
