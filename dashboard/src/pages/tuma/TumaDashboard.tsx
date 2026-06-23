import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Zap, Smartphone, Send } from 'lucide-react';
import { tumaUsageApi, tumaSessionApi, tumaBillingApi } from '../../services/tuma-api';
import type { UsageStats, BillingPlan, TumaSession } from '../../services/tuma-api';

export function TumaDashboard() {
  const navigate = useNavigate();
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [plan, setPlan] = useState<BillingPlan | null>(null);
  const [session, setSession] = useState<TumaSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [usageData, planData, sessionData] = await Promise.allSettled([
          tumaUsageApi.getStats(),
          tumaBillingApi.getSubscription(),
          tumaSessionApi.getStatus(),
        ]);
        if (usageData.status === 'fulfilled') setUsage(usageData.value);
        if (planData.status === 'fulfilled') setPlan(planData.value);
        if (sessionData.status === 'fulfilled') {
          const firstSession = sessionData.value.sessions.find(s => s.status === 'ready') || sessionData.value.sessions[0] || null;
          setSession(firstSession);
        }
      } catch {
        // Ignore - partial data is fine
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  if (loading) {
    return <div className="tuma-loading">Loading dashboard...</div>;
  }

  const usagePercent = plan && plan.messagesLimit > 0
    ? Math.min(100, Math.round((plan.messagesUsed / plan.messagesLimit) * 100))
    : 0;

  return (
    <div>
      <div className="tuma-page-header">
        <h1>Dashboard</h1>
        <p>Overview of your WhatsApp API usage</p>
      </div>

      <div className="tuma-card-grid">
        <div className="tuma-stat-card">
          <div className="stat-icon"><MessageSquare size={20} /></div>
          <div className="stat-label">Messages Today</div>
          <div className="stat-value">{usage?.messagesToday ?? 0}</div>
        </div>
        <div className="tuma-stat-card">
          <div className="stat-icon"><Zap size={20} /></div>
          <div className="stat-label">This Week</div>
          <div className="stat-value">{usage?.messagesThisWeek ?? 0}</div>
        </div>
        <div className="tuma-stat-card">
          <div className="stat-icon"><Send size={20} /></div>
          <div className="stat-label">This Month</div>
          <div className="stat-value">{usage?.messagesThisMonth ?? 0}</div>
        </div>
        <div className="tuma-stat-card">
          <div className="stat-icon"><Smartphone size={20} /></div>
          <div className="stat-label">Session Status</div>
          <div className="stat-value" style={{ fontSize: 16 }}>
            <span className={`tuma-badge ${session?.status === 'ready' ? 'tuma-badge-success' : 'tuma-badge-warning'}`}>
              {session?.status ?? 'Not connected'}
            </span>
          </div>
        </div>
      </div>

      {plan && (
        <div className="tuma-card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <strong>Current Plan: </strong>
              <span style={{ textTransform: 'capitalize' }}>{plan.plan}</span>
            </div>
            <span style={{ fontSize: 13, color: 'var(--tuma-text-secondary)' }}>
              {plan.messagesUsed} / {plan.messagesLimit} messages
            </span>
          </div>
          <div className="tuma-usage-bar">
            <div className="tuma-usage-bar-fill" style={{ width: `${usagePercent}%` }} />
          </div>
        </div>
      )}

      <div className="tuma-card">
        <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>Quick Actions</h3>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="tuma-btn-secondary" onClick={() => navigate('/tuma/connect')}>
            <Smartphone size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Connect Number
          </button>
          <button className="tuma-btn-secondary" onClick={() => navigate('/tuma/messages')}>
            <Send size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Send Test Message
          </button>
        </div>
      </div>
    </div>
  );
}
