import { useState, useEffect } from 'react';
import { MessageSquare, Search } from 'lucide-react';
import { tumaMessageApi } from '../../services/tuma-api';
import type { TumaMessage } from '../../services/tuma-api';

export function TumaMessages() {
  const [messages, setMessages] = useState<TumaMessage[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(0);
  const limit = 20;

  const loadMessages = async () => {
    setLoading(true);
    setError('');
    try {
      const params: { limit: number; offset: number; from?: string; to?: string } = {
        limit,
        offset: page * limit,
      };
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;
      const data = await tumaMessageApi.list(params);
      setMessages(data.messages);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadMessages(); }, [page]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    loadMessages();
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'sent':
      case 'delivered':
      case 'read':
        return 'tuma-badge-success';
      case 'pending':
        return 'tuma-badge-warning';
      case 'failed':
        return 'tuma-badge-error';
      default:
        return 'tuma-badge-neutral';
    }
  };

  return (
    <div>
      <div className="tuma-page-header">
        <h1>Messages</h1>
        <p>View your message history and delivery status</p>
      </div>

      {/* Filters */}
      <div className="tuma-card" style={{ marginBottom: 24 }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="tuma-form-group">
            <label htmlFor="from-date">From</label>
            <input
              id="from-date"
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="tuma-search-input"
              style={{ width: 'auto' }}
            />
          </div>
          <div className="tuma-form-group">
            <label htmlFor="to-date">To</label>
            <input
              id="to-date"
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="tuma-search-input"
              style={{ width: 'auto' }}
            />
          </div>
          <button type="submit" className="tuma-btn-secondary">
            <Search size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Filter
          </button>
        </form>
      </div>

      {error && <p className="tuma-error-msg" style={{ marginBottom: 16 }}>{error}</p>}

      <div className="tuma-card">
        {loading ? (
          <div className="tuma-loading">Loading messages...</div>
        ) : messages.length === 0 ? (
          <div className="tuma-empty">
            <MessageSquare size={32} />
            <h3>No Messages</h3>
            <p>Messages you send or receive will appear here.</p>
          </div>
        ) : (
          <>
            <div className="tuma-table-wrapper">
              <table className="tuma-table">
                <thead>
                  <tr>
                    <th>Direction</th>
                    <th>Recipient</th>
                    <th>Text</th>
                    <th>Status</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {messages.map(msg => (
                    <tr key={msg.id}>
                      <td>
                        <span className={`tuma-badge ${msg.direction === 'outgoing' ? 'tuma-badge-neutral' : 'tuma-badge-success'}`}>
                          {msg.direction}
                        </span>
                      </td>
                      <td>{msg.to}</td>
                      <td style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {msg.text}
                      </td>
                      <td>
                        <span className={`tuma-badge ${statusBadge(msg.status)}`}>
                          {msg.status}
                        </span>
                      </td>
                      <td>{new Date(msg.timestamp || msg.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
              <span style={{ fontSize: 13, color: 'var(--tuma-text-secondary)' }}>
                Showing {page * limit + 1} - {Math.min((page + 1) * limit, total)} of {total}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="tuma-btn-secondary"
                  onClick={() => setPage(p => Math.max(0, p - 1))}
                  disabled={page === 0}
                >
                  Previous
                </button>
                <button
                  className="tuma-btn-secondary"
                  onClick={() => setPage(p => p + 1)}
                  disabled={(page + 1) * limit >= total}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
