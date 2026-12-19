import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import IncidentForm, { validateIncident } from './IncidentForm.jsx';

describe('validateIncident', () => {
  it('accepts valid values', () => {
    expect(
      validateIncident({ title: 'API down', service: 'payments-api', severity: 'SEV1', description: '' }),
    ).toEqual({});
  });

  it('flags short titles and invalid service names', () => {
    const errors = validateIncident({ title: 'x', service: 'bad service', severity: 'SEV1', description: '' });
    expect(errors.title).toMatch(/at least 3/);
    expect(errors.service).toMatch(/letters, numbers and hyphens/);
  });
});

describe('<IncidentForm />', () => {
  it('shows errors and does not submit invalid input', async () => {
    const onSubmit = vi.fn();
    render(<IncidentForm onSubmit={onSubmit} submitLabel="Report" />);

    await userEvent.click(screen.getByRole('button', { name: 'Report' }));

    expect(screen.getByText('Title must be at least 3 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits cleaned values', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    const users = [{ _id: 'u1', name: 'Alex' }];
    render(<IncidentForm onSubmit={onSubmit} users={users} submitLabel="Report" />);

    await userEvent.type(screen.getByLabelText('Title'), '  Checkout failing  ');
    await userEvent.type(screen.getByLabelText('Service'), 'Checkout-Web');
    await userEvent.selectOptions(screen.getByLabelText('Severity'), 'SEV1');
    await userEvent.selectOptions(screen.getByLabelText('Assignee'), 'u1');
    await userEvent.click(screen.getByRole('button', { name: 'Report' }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Checkout failing',
      description: '',
      service: 'checkout-web',
      severity: 'SEV1',
      assignee: 'u1',
    });
  });

  it('shows field errors returned by the API', async () => {
    const apiError = {
      response: {
        data: { error: { message: 'Validation failed', details: [{ field: 'title', message: 'Title taken' }] } },
      },
    };
    const onSubmit = vi.fn().mockRejectedValue(apiError);
    render(<IncidentForm onSubmit={onSubmit} submitLabel="Report" />);

    await userEvent.type(screen.getByLabelText('Title'), 'Valid title');
    await userEvent.type(screen.getByLabelText('Service'), 'api');
    await userEvent.click(screen.getByRole('button', { name: 'Report' }));

    expect(await screen.findByText('Title taken')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Validation failed');
  });
});
