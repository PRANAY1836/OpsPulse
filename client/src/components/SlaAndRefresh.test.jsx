import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutoRefresh } from '../hooks/useAutoRefresh.js';
import { SlaBadge } from './Badges.jsx';
import RefreshControls from './RefreshControls.jsx';

describe('<SlaBadge />', () => {
  it.each([
    ['breached', 'SLA Breached', 'sla-badge--danger'],
    ['at_risk', 'SLA At Risk', 'sla-badge--warn'],
    ['met', 'SLA Met', 'sla-badge--ok'],
    ['within_sla', 'Within SLA', 'sla-badge--ok'],
  ])('%s -> "%s"', (slaStatus, label, className) => {
    render(<SlaBadge incident={{ status: 'open', slaStatus, slaTargetMinutes: 60, elapsedMinutes: 30 }} />);
    const badge = screen.getByText(label);
    expect(badge).toHaveClass('sla-badge', className);
    expect(badge).toHaveAttribute('title');
  });

  it('renders nothing without SLA data', () => {
    const { container } = render(<SlaBadge incident={{ status: 'open' }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('<RefreshControls />', () => {
  it('shows the last update time and calls the handlers', async () => {
    const onRefresh = vi.fn();
    const onToggle = vi.fn();
    render(
      <RefreshControls
        updatedAt={Date.now()}
        loading={false}
        onRefresh={onRefresh}
        autoRefresh
        onToggleAutoRefresh={onToggle}
      />,
    );

    expect(screen.getByText('Updated just now')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Auto-refresh 30s' }));

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it('disables the button while refreshing', () => {
    render(<RefreshControls updatedAt={null} loading onRefresh={vi.fn()} autoRefresh={false} onToggleAutoRefresh={vi.fn()} />);
    expect(screen.getByText('Refreshing…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refresh/ })).toBeDisabled();
  });
});

describe('useAutoRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('refreshes every 30 seconds while enabled', () => {
    const refresh = vi.fn();
    renderHook(() => useAutoRefresh(refresh));

    act(() => vi.advanceTimersByTime(29_999));
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(60_000));
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it('stops when switched off and remembers the choice', () => {
    const refresh = vi.fn();
    const { result } = renderHook(() => useAutoRefresh(refresh));

    act(() => result.current.setEnabled(false));
    act(() => vi.advanceTimersByTime(90_000));

    expect(refresh).not.toHaveBeenCalled();
    expect(localStorage.getItem('opspulse_auto_refresh')).toBe('off');
    expect(renderHook(() => useAutoRefresh(refresh)).result.current.enabled).toBe(false);
  });
});
