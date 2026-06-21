import { useState, useEffect } from 'react';
import { BarChart3 } from 'lucide-react';
import { tumaUsageApi } from '../../services/tuma-api';
import type { UsageStats } from '../../services/tuma-api';

export function TumaUsage() {
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadUsage = async () => {
      try {
        const data = await tumaUsageApi.getStats();
        setUsage(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load usage data');
      } finally {
        setLoading(false);
      }
    };
    loadUsage();
  }, []);

  if (loading) {
    return <div className="tuma-loading">Loading usage data...</div>;
  }

  if (error) {
    return (
      <div>
        <div className="tuma-page-header">
          <h1>Usage Analytics</h1>
        </div>
        <div className="tuma-card">
          <p className="tuma-error-msg">{error}</p>
        </div>
      </div>
    );
  }

  const daily = usage?.dailyBreakdown ?? [];
  const maxMessages = Math.max(1, ...daily.map(d => d.sent + d.received + d.failed));

  return (
    <div>
      <div className="tuma-page-header">
        <h1>Usage Analytics</h1>
        <p>Message volume and breakdown over the last 30 days</p>
      </div>

      <div className="tuma-card-grid">
        <div className="tuma-stat-card">
          <div className="stat-icon"><BarChart3 size={20} /></div>
          <div className="stat-label">Total Messages</div>
          <div className="stat-value">{usage?.messagesTotal ?? 0}</div>
        </div>
        <div className="tuma-stat-card">
          <div className="stat-label">Today</div>
          <div className="stat-value">{usage?.messagesToday ?? 0}</div>
        </div>
        <div className="tuma-stat-card">
          <div className="stat-label">This Week</div>
          <div className="stat-value">{usage?.messagesThisWeek ?? 0}</div>
        </div>
        <div className="tuma-stat-card">
          <div className="stat-label">This Month</div>
          <div className="stat-value">{usage?.messagesThisMonth ?? 0}</div>
        </div>
      </div>

      {/* Daily bar chart */}
      <div className="tuma-card" style={{ marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>Daily Messages (Last 30 Days)</h3>
        {daily.length === 0 ? (
          <div className="tuma-empty">
            <p>No usage data available yet.</p>
          </div>
        ) : (
          <div className="tuma-bar-chart">
            {daily.map((day, i) => {
              const total = day.sent + day.received + day.failed;
              const height = Math.max(4, (total / maxMessages) * 100);
              return (
                <div
                  key={i}
                  className="tuma-bar"
                  style={{ height: `${height}%` }}
                  title={`${day.date}: ${total} messages (${day.sent} sent, ${day.received} received, ${day.failed} failed)`}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Breakdown table */}
      {daily.length > 0 && (
        <div className="tuma-card">
          <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>Breakdown by Type</h3>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <div>
              <span style={{ fontSize: 13, color: 'var(--tuma-text-secondary)' }}>Sent</span>
              <div style={{ fontSize: 24, fontWeight: 700 }}>
                {daily.reduce((sum, d) => sum + d.sent, 0)}
              </div>
            </div>
            <div>
              <span style={{ fontSize: 13, color: 'var(--tuma-text-secondary)' }}>Received</span>
              <div style={{ fontSize: 24, fontWeight: 700 }}>
                {daily.reduce((sum, d) => sum + d.received, 0)}
              </div>
            </div>
            <div>
              <span style={{ fontSize: 13, color: 'var(--tuma-text-secondary)' }}>Failed</span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--tuma-error)' }}>
                {daily.reduce((sum, d) => sum + d.failed, 0)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
