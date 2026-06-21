import { useState, useEffect } from 'react';
import { CreditCard, CheckCircle2 } from 'lucide-react';
import { tumaBillingApi } from '../../services/tuma-api';
import type { BillingPlan, Payment } from '../../services/tuma-api';

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    price: 'KES 0/mo',
    features: ['100 messages/month', '1 session', 'Community support', 'Basic webhooks'],
  },
  {
    id: 'startup',
    name: 'Startup',
    price: 'KES 2,500/mo',
    features: ['5,000 messages/month', '2 sessions', 'Email support', 'All webhook events', 'Message templates'],
  },
  {
    id: 'business',
    name: 'Business',
    price: 'KES 10,000/mo',
    features: ['50,000 messages/month', '5 sessions', 'Priority support', 'Advanced analytics', 'Custom branding'],
  },
  {
    id: 'scale',
    name: 'Scale',
    price: 'KES 50,000/mo',
    features: ['Unlimited messages', '20 sessions', 'Dedicated support', 'SLA guarantee', 'Custom integrations'],
  },
];

export function TumaBilling() {
  const [plan, setPlan] = useState<BillingPlan | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const loadData = async () => {
      try {
        const [planData, paymentData] = await Promise.allSettled([
          tumaBillingApi.getSubscription(),
          tumaBillingApi.getPayments(),
        ]);
        if (planData.status === 'fulfilled') setPlan(planData.value);
        if (paymentData.status === 'fulfilled') setPayments(paymentData.value.payments);
      } catch {
        // Partial data is acceptable
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || !phoneNumber.trim()) {
      setError('Please select a plan and enter your M-Pesa phone number');
      return;
    }

    setSubscribing(true);
    setError('');
    setMessage('');
    try {
      const result = await tumaBillingApi.subscribe(selectedPlan, phoneNumber.trim());
      setMessage(result.message || 'Payment initiated. Check your phone for the M-Pesa prompt.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Subscription failed');
    } finally {
      setSubscribing(false);
    }
  };

  if (loading) {
    return <div className="tuma-loading">Loading billing information...</div>;
  }

  return (
    <div>
      <div className="tuma-page-header">
        <h1>Billing</h1>
        <p>Manage your subscription and payments</p>
      </div>

      {/* Current Plan */}
      {plan && (
        <div className="tuma-card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 13, color: 'var(--tuma-text-secondary)' }}>Current Plan</div>
              <div style={{ fontSize: 20, fontWeight: 700, textTransform: 'capitalize' }}>{plan.plan}</div>
            </div>
            <span className={`tuma-badge ${plan.status === 'active' ? 'tuma-badge-success' : 'tuma-badge-warning'}`}>
              {plan.status}
            </span>
          </div>
          <div style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
              <span>Messages Used</span>
              <span>{plan.messagesUsed} / {plan.messagesLimit}</span>
            </div>
            <div className="tuma-usage-bar">
              <div
                className="tuma-usage-bar-fill"
                style={{ width: `${Math.min(100, (plan.messagesUsed / plan.messagesLimit) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Plan Comparison */}
      <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Available Plans</h3>
      <div className="tuma-plan-grid">
        {PLANS.map(p => (
          <div key={p.id} className={`tuma-plan-card ${plan?.plan === p.id ? 'current' : ''}`}>
            <h3>{p.name}</h3>
            <div className="plan-price">{p.price}</div>
            <ul className="plan-features">
              {p.features.map((feat, i) => (
                <li key={i}>
                  <CheckCircle2 size={14} style={{ color: 'var(--tuma-success)', flexShrink: 0 }} />
                  {feat}
                </li>
              ))}
            </ul>
            {plan?.plan !== p.id && p.id !== 'free' && (
              <button
                className="tuma-btn-secondary"
                onClick={() => setSelectedPlan(p.id)}
                style={{ width: '100%' }}
              >
                {selectedPlan === p.id ? 'Selected' : 'Select Plan'}
              </button>
            )}
            {plan?.plan === p.id && (
              <span className="tuma-badge tuma-badge-success" style={{ justifyContent: 'center', width: '100%' }}>
                Current Plan
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Payment Form */}
      {selectedPlan && (
        <div className="tuma-card" style={{ marginTop: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>
            <CreditCard size={18} style={{ marginRight: 8, verticalAlign: 'middle' }} />
            Pay with M-Pesa
          </h3>
          <form onSubmit={handleSubscribe} className="tuma-form">
            <div className="tuma-form-group">
              <label htmlFor="mpesa-phone">M-Pesa Phone Number</label>
              <input
                id="mpesa-phone"
                type="tel"
                value={phoneNumber}
                onChange={e => setPhoneNumber(e.target.value)}
                placeholder="e.g. 254712345678"
              />
            </div>
            {error && <p className="tuma-error-msg">{error}</p>}
            {message && <p style={{ color: 'var(--tuma-success)', fontSize: 13 }}>{message}</p>}
            <button type="submit" className="tuma-btn-primary" disabled={subscribing}>
              {subscribing ? 'Processing...' : `Subscribe to ${PLANS.find(p => p.id === selectedPlan)?.name}`}
            </button>
          </form>
        </div>
      )}

      {/* Payment History */}
      {payments.length > 0 && (
        <div className="tuma-card" style={{ marginTop: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>Payment History</h3>
          <div className="tuma-table-wrapper">
            <table className="tuma-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map(payment => (
                  <tr key={payment.id}>
                    <td>{new Date(payment.createdAt).toLocaleDateString()}</td>
                    <td>{payment.currency} {payment.amount.toLocaleString()}</td>
                    <td>{payment.method}</td>
                    <td>
                      <span className={`tuma-badge ${payment.status === 'completed' ? 'tuma-badge-success' : 'tuma-badge-warning'}`}>
                        {payment.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
