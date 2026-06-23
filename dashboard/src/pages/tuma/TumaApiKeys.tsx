import { useState, useEffect } from 'react';
import { Key, Plus, Trash2, Copy, CheckCircle2 } from 'lucide-react';
import { tenantApiKeysApi, setTumaApiKey } from '../../services/tuma-api';
import type { TenantApiKey } from '../../services/tuma-api';

export function TumaApiKeys() {
  const [keys, setKeys] = useState<TenantApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const loadKeys = async () => {
    try {
      const data = await tenantApiKeysApi.list();
      setKeys(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load API keys');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadKeys(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;

    setCreating(true);
    setError('');
    try {
      const created = await tenantApiKeysApi.create(newKeyName.trim());
      if (created.key) {
        setNewKeyValue(created.key);
        // Store as the active API key for v1 endpoints
        setTumaApiKey(created.key);
      }
      setNewKeyName('');
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create key');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this API key?')) return;
    try {
      await tenantApiKeysApi.delete(id);
      setKeys(keys.filter(k => k.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete key');
    }
  };

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return <div className="tuma-loading">Loading API keys...</div>;
  }

  return (
    <div>
      <div className="tuma-page-header">
        <h1>API Keys</h1>
        <p>Manage your API keys for accessing the Tuma WhatsApp API</p>
      </div>

      {/* Create new key form */}
      <div className="tuma-card" style={{ marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>Create New Key</h3>
        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <div className="tuma-form-group" style={{ flex: 1 }}>
            <label htmlFor="key-name">Key Name</label>
            <input
              id="key-name"
              type="text"
              value={newKeyName}
              onChange={e => setNewKeyName(e.target.value)}
              placeholder="e.g. Production Key"
            />
          </div>
          <button type="submit" className="tuma-btn-primary" disabled={creating || !newKeyName.trim()}>
            <Plus size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Create
          </button>
        </form>
      </div>

      {/* Show newly created key */}
      {newKeyValue && (
        <div className="tuma-card" style={{ marginBottom: 24, borderColor: 'var(--tuma-success)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <CheckCircle2 size={16} style={{ color: 'var(--tuma-success)' }} />
            <strong>Key Created - Copy it now!</strong>
          </div>
          <p style={{ fontSize: 13, color: 'var(--tuma-text-secondary)', margin: '0 0 12px' }}>
            This key will only be shown once. Store it securely.
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <code style={{ flex: 1, padding: '8px 12px', background: '#F3F4F6', borderRadius: 6, fontSize: 13, wordBreak: 'break-all' }}>
              {newKeyValue}
            </code>
            <button
              className="tuma-btn-secondary"
              onClick={() => handleCopy(newKeyValue)}
              style={{ whiteSpace: 'nowrap' }}
            >
              {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
            </button>
          </div>
        </div>
      )}

      {error && <p className="tuma-error-msg" style={{ marginBottom: 16 }}>{error}</p>}

      {/* Keys list */}
      <div className="tuma-card">
        {keys.length === 0 ? (
          <div className="tuma-empty">
            <Key size={32} />
            <h3>No API Keys</h3>
            <p>Create your first API key to start using the WhatsApp API.</p>
          </div>
        ) : (
          <div className="tuma-table-wrapper">
            <table className="tuma-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Prefix</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {keys.map(key => (
                  <tr key={key.id}>
                    <td><strong>{key.name}</strong></td>
                    <td><code>{key.keyPrefix}...</code></td>
                    <td>{new Date(key.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button className="tuma-btn-danger" onClick={() => handleDelete(key.id)}>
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
